"""Lightmap UVs, the Cycles bake and the cleanup of the baked atlas (runs inside Blender 5.2).

The atlas stores *diffuse lighting without surface colour* — irradiance / pi, scene linear —
so the runtime multiplies it by each material's own albedo. It is written as half-float EXR
(DWAA): a night scene is mostly dark gradients, and 8 bits would band.
"""

import time
import warnings

import bpy
import numpy as np
from mathutils import Vector

from kit import LM_WEIGHT

UV_NAME = "lightmap"


def project_uvs(obj):
    """Planar-projects every face onto its own plane, in metres times its density weight.

    An axis-aligned face is projected along its axis; an inclined one onto two axes lying in
    its plane. Either way an island is an undistorted copy of the face, and its size in UV
    space is proportional to its size in the world.
    """
    mesh = obj.data
    uv_layer = mesh.uv_layers.new(name=UV_NAME)
    weights = np.empty(len(mesh.polygons), dtype=np.float32)
    mesh.attributes[LM_WEIGHT].data.foreach_get("value", weights)

    for polygon in mesh.polygons:
        normal = polygon.normal
        axis = max(range(3), key=lambda i: abs(normal[i]))
        weight = float(weights[polygon.index])
        inclined = abs(normal[axis]) < 0.9999
        if inclined:
            # Two unit vectors in the face's plane. They depend on the (rounded) normal alone, so
            # every face of one plane gets the same pair and shared vertices get one UV.
            n = Vector((round(normal[0], 4), round(normal[1], 4), round(normal[2], 4))).normalized()
            helper = Vector((0.0, 0.0, 1.0)) if abs(n.z) < 0.9 else Vector((1.0, 0.0, 0.0))
            across = helper.cross(n).normalized()
            up = n.cross(across).normalized()
        for loop_index in polygon.loop_indices:
            co = mesh.vertices[mesh.loops[loop_index].vertex_index].co
            if inclined:
                uv = (co.dot(across), co.dot(up))
            elif axis == 0:
                uv = (co.y, co.z)
            elif axis == 1:
                uv = (co.x, co.z)
            else:
                uv = (co.x, co.y)
            uv_layer.data[loop_index].uv = (uv[0] * weight, uv[1] * weight)
    mesh.uv_layers.active = mesh.uv_layers[UV_NAME]
    return UV_NAME


def pack_uvs(obj, resolution, gap_px):
    """Packs all islands into 0-1 keeping their relative sizes. Returns texels per metre at weight 1."""
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    result = bpy.ops.uv.pack_islands(
        udim_source="CLOSEST_UDIM",
        rotate=True,
        rotate_method="CARDINAL",
        scale=True,
        merge_overlap=False,
        margin_method="FRACTION",
        margin=gap_px / (2.0 * resolution),
        shape_method="AABB",
    )
    bpy.ops.object.mode_set(mode="OBJECT")
    assert result == {"FINISHED"}, f"uv.pack_islands returned {result}"

    mesh = obj.data
    uv_data = mesh.uv_layers[UV_NAME].data
    weights = np.empty(len(mesh.polygons), dtype=np.float32)
    mesh.attributes[LM_WEIGHT].data.foreach_get("value", weights)

    # Density check on every face: UV edge length over world edge length must be one constant.
    densities = []
    uv_min, uv_max = [1e9, 1e9], [-1e9, -1e9]
    for polygon in mesh.polygons:
        loops = list(polygon.loop_indices)
        a, b = loops[0], loops[1]
        world = (
            mesh.vertices[mesh.loops[a].vertex_index].co - mesh.vertices[mesh.loops[b].vertex_index].co
        ).length
        uv = (uv_data[a].uv - uv_data[b].uv).length
        if world > 1e-6:
            densities.append(uv * resolution / world / float(weights[polygon.index]))
        for loop_index in loops:
            for k in range(2):
                uv_min[k] = min(uv_min[k], uv_data[loop_index].uv[k])
                uv_max[k] = max(uv_max[k], uv_data[loop_index].uv[k])
    densities = np.array(densities)
    spread = float(densities.max() / densities.min())
    assert spread < 1.01, f"lightmap density is not uniform (spread {spread:.3f})"
    assert uv_min[0] >= 0 and uv_min[1] >= 0 and uv_max[0] <= 1 and uv_max[1] <= 1, "UVs left 0-1"
    return float(np.median(densities))


def bake(obj, resolution, samples):
    """Bakes diffuse direct + indirect light, colourless, into a float image. Returns HxWx4."""
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    cycles = scene.cycles
    cycles.device = "CPU"
    cycles.samples = samples
    cycles.use_adaptive_sampling = False
    cycles.use_denoising = False
    cycles.use_light_tree = True
    cycles.max_bounces = 6
    cycles.diffuse_bounces = 5
    cycles.glossy_bounces = 0
    cycles.transmission_bounces = 0
    cycles.caustics_reflective = False
    cycles.caustics_refractive = False
    cycles.sample_clamp_indirect = 8.0
    cycles.sample_clamp_direct = 60.0

    image = bpy.data.images.new("hq_lightmap_bake", resolution, resolution, alpha=True, float_buffer=True)
    image.generated_color = (0.0, 0.0, 0.0, 0.0)

    for slot in obj.material_slots:
        tree = slot.material.node_tree
        node = tree.nodes.new("ShaderNodeTexImage")
        node.name = "hq_bake_target"
        node.image = image
        for other in tree.nodes:
            other.select = False
        node.select = True
        tree.nodes.active = node

    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj

    started = time.time()
    result = bpy.ops.object.bake(
        type="DIFFUSE",
        pass_filter={"DIRECT", "INDIRECT"},
        margin=0,
        margin_type="EXTEND",
        use_selected_to_active=False,
        use_clear=True,
        target="IMAGE_TEXTURES",
        save_mode="INTERNAL",
        uv_layer=UV_NAME,
    )
    assert result == {"FINISHED"}, f"object.bake returned {result}"
    print(f"[bake] {resolution}px, {samples} spp: {time.time() - started:.1f}s")

    for slot in obj.material_slots:
        tree = slot.material.node_tree
        tree.nodes.remove(tree.nodes["hq_bake_target"])

    pixels = np.empty(resolution * resolution * 4, dtype=np.float32)
    image.pixels.foreach_get(pixels)
    bpy.data.images.remove(image)
    return pixels.reshape(resolution, resolution, 4)


def despeckle(baked, threshold=2.5, passes=2):
    """Removes fireflies: texels far brighter than their surroundings in *every* direction.

    The reference is the largest of four directional medians (two texels either side along
    the row, the column and both diagonals). A thin band of real light — the floor right
    under an LED line — is as bright as its neighbours along its own direction and is left
    alone; an isolated hot texel, or a pair of them, is pulled down to the reference.
    """
    out = baked.copy()
    mask = out[..., 3] > 0.5
    weights = np.array([0.2126, 0.7152, 0.0722], dtype=np.float32)
    removed = 0
    for _ in range(passes):
        luminance = np.where(mask, (out[..., :3] * weights).sum(axis=2), np.nan).astype(np.float32)
        reference = np.full(luminance.shape, -np.inf, dtype=np.float32)
        for dy, dx in ((0, 1), (1, 0), (1, 1), (1, -1)):
            line = np.stack(
                [np.roll(np.roll(luminance, dy * k, axis=0), dx * k, axis=1) for k in (-2, -1, 1, 2)]
            )
            with warnings.catch_warnings():
                warnings.simplefilter("ignore", RuntimeWarning)  # all-NaN lines in the gaps
                median = np.nanmedian(line, axis=0)
            reference = np.fmax(reference, np.where(np.isfinite(median), median, -np.inf))
        hot = mask & np.isfinite(reference) & (luminance > threshold * reference + 1e-4)
        scale = np.where(hot, np.maximum(reference, 0.0) / np.maximum(luminance, 1e-9), 1.0)
        out[..., :3] *= scale[..., None].astype(np.float32)
        removed += int(hot.sum())
    return out, removed


def _gaussian_kernel(sigma):
    radius = max(1, int(round(sigma * 2.5)))
    x = np.arange(-radius, radius + 1, dtype=np.float32)
    kernel = np.exp(-(x * x) / (2.0 * sigma * sigma))
    return kernel / kernel.sum()


def _convolve(array, kernel, axis):
    radius = len(kernel) // 2
    out = np.zeros_like(array)
    for offset, weight in zip(range(-radius, radius + 1), kernel):
        shifted = np.roll(array, offset, axis=axis)
        # np.roll wraps around; clear what came from the opposite border.
        index = [slice(None)] * array.ndim
        if offset > 0:
            index[axis] = slice(0, offset)
            shifted[tuple(index)] = 0
        elif offset < 0:
            index[axis] = slice(offset, None)
            shifted[tuple(index)] = 0
        out += shifted * weight
    return out


def clean(baked, sigma, dilate_px):
    """Denoises inside islands only, then extends island colours into the padding.

    `baked` is HxWx4 with alpha = 1 on texels the bake touched. A normalised convolution keeps
    the blur from pulling black in from the gaps; islands are further apart than the kernel.
    """
    mask = (baked[..., 3] > 0.5).astype(np.float32)
    rgb = baked[..., :3] * mask[..., None]

    if sigma > 0:
        kernel = _gaussian_kernel(sigma)
        blurred = _convolve(_convolve(rgb, kernel, 0), kernel, 1)
        coverage = _convolve(_convolve(mask, kernel, 0), kernel, 1)
        rgb = np.where(mask[..., None] > 0, blurred / np.maximum(coverage, 1e-6)[..., None], 0.0)

    valid = mask.copy()
    for _ in range(dilate_px):
        total = np.zeros_like(rgb)
        count = np.zeros_like(valid)
        for axis, offset in ((0, 1), (0, -1), (1, 1), (1, -1)):
            total += np.roll(rgb * valid[..., None], offset, axis=axis)
            count += np.roll(valid, offset, axis=axis)
        grow = (valid == 0) & (count > 0)
        rgb[grow] = total[grow] / count[grow][..., None]
        valid[grow] = 1.0

    return rgb.astype(np.float32), mask


def halve(rgb, mask):
    """Mask-aware 2x downsample, for the low-quality tier's smaller atlas."""
    h, w = mask.shape
    weighted = (rgb * mask[..., None]).reshape(h // 2, 2, w // 2, 2, 3).sum(axis=(1, 3))
    count = mask.reshape(h // 2, 2, w // 2, 2).sum(axis=(1, 3))
    out = np.where(count[..., None] > 0, weighted / np.maximum(count, 1e-6)[..., None], 0.0)
    return out.astype(np.float32), (count > 0).astype(np.float32)


def save_exr(rgb, path):
    """Writes HxWx3 scene-linear data as half-float DWAA EXR, flipped to glTF's top-left UV origin."""
    height, width, _ = rgb.shape
    scene = bpy.context.scene

    # The GLB's UVs are in glTF convention (v down). Storing the atlas flipped means the
    # runtime samples it with those UVs directly, exactly like a texture embedded in a GLB.
    flipped = np.flipud(rgb)
    rgba = np.concatenate([flipped, np.ones((height, width, 1), dtype=np.float32)], axis=2)

    image = bpy.data.images.new("hq_lightmap_out", width, height, alpha=False, float_buffer=True)
    image.pixels.foreach_set(rgba.reshape(-1))

    scene.view_settings.view_transform = "Raw"
    scene.view_settings.look = "None"
    scene.view_settings.exposure = 0.0
    scene.view_settings.gamma = 1.0
    settings = scene.render.image_settings
    settings.media_type = "IMAGE"
    settings.file_format = "OPEN_EXR"
    settings.color_mode = "RGB"
    settings.color_depth = "16"
    settings.exr_codec = "DWAA"
    settings.quality = 96
    image.save_render(path, scene=scene)
    bpy.data.images.remove(image)

    # Read it back: the codec is lossy and the colour pipeline must not have touched the data.
    check = bpy.data.images.load(path)
    stored = np.empty(width * height * 4, dtype=np.float32)
    check.pixels.foreach_get(stored)
    bpy.data.images.remove(check)
    stored = stored.reshape(height, width, 4)[..., :3]
    error = np.abs(stored - flipped)
    reference = float(np.percentile(flipped, 99.0)) or 1.0
    return {
        "maxAbsError": float(error.max()),
        "meanAbsError": float(error.mean()),
        "meanErrorRelativeToP99": float(error.mean() / reference),
    }


def stats(rgb, mask):
    """Numbers the pack step and the runtime exposure are tuned from."""
    luminance = (rgb * np.array([0.2126, 0.7152, 0.0722], dtype=np.float32)).sum(axis=2)
    lit = luminance[mask > 0]
    return {
        "coverage": float(mask.mean()),
        "p50": float(np.percentile(lit, 50)),
        "p90": float(np.percentile(lit, 90)),
        "p99": float(np.percentile(lit, 99)),
        "p999": float(np.percentile(lit, 99.9)),
        "max": float(lit.max()),
        "mean": float(lit.mean()),
    }
