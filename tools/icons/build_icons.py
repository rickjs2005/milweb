"""Turns flat logos into tokens of metal: one GLB, one mesh for each logo.

    blender -b --factory-startup -P build_icons.py -- --source DIR --out FILE.glb         --scratch DIR --icons file:name,file:name

Run by tools/icons/build.mjs (`npm run icons:build`), which says which logos and packs the result.
`file` is a source's name without its ending; `name` is what its token is called in the game.

Every source is one of Simple Icons' files: a single path in a square of 24 units. The path is
filled, given a thickness and a narrow chamfer on both faces (what catches the light as the
token turns), and brought to the game's own frame: the square is 1 by 1 in X and Y, centred on
the origin, the logo reads from +Z, and its thickness is `DEPTH` about z = 0. How big a token
is in a room is the room's business (floors.json), not this file's.

Nothing here is lit or coloured: the runtime gives every token its metal.
"""
import argparse
import os
import re
import sys

import bpy

# The side of the square every source is drawn in.
UNIT = 24.0
# Thickness of a token, as a fraction of the square's side.
DEPTH = 0.2
# Width of the chamfer on the edges of both faces, same measure.
BEVEL = 0.012
# How finely a curve is first cut into straight pieces (Blender's `resolution_u`): finely, and
# then every run of pieces that turns less than `DISSOLVE` is made one. A circle keeps its
# roundness, a straight side costs two points, and a logo drawn with hundreds of little curves
# does not cost hundreds of times more than one drawn with four.
RESOLUTION = 10
DISSOLVE = 0.15
# Faces closer than this (radians) to their neighbours shade as one curved surface.
SMOOTH_ANGLE = 0.61

PATH = re.compile(r'<path[^>]*\sd="([^"]+)"')


def parse_args():
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    parser = argparse.ArgumentParser()
    parser.add_argument("--source", required=True)
    parser.add_argument("--out", required=True)
    parser.add_argument("--icons", required=True)
    parser.add_argument("--scratch", required=True)
    return parser.parse_args(argv)


def framed(source, scratch, slug):
    """Writes the logo again with the square it is drawn in as a path of its own, first: the
    importer keeps no record of the view box, and the square is what the token is measured by."""
    with open(source, encoding="utf-8") as handle:
        found = PATH.search(handle.read())
    if not found:
        raise SystemExit(f"{slug}: no path in {source}")
    path = os.path.join(scratch, f"{slug}.svg")
    with open(path, "w", encoding="utf-8") as handle:
        handle.write(
            f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {UNIT:g} {UNIT:g}">'
            f'<path d="M0 0h{UNIT:g}v{UNIT:g}H0z"/><path d="{found.group(1)}"/></svg>'
        )
    return path


def token(source, scratch, slug):
    before = set(bpy.data.objects)
    bpy.ops.import_curve.svg(filepath=framed(source, scratch, slug))
    made = sorted((item for item in bpy.data.objects if item not in before), key=lambda item: item.name)
    if len(made) != 2:
        raise SystemExit(f"{slug}: expected the square and the logo, got {len(made)} curves")
    square, logo = made

    # The square, as the importer placed it: where the logo's own frame is, and how big.
    corners = [square.matrix_world @ point.co for spline in square.data.splines for point in spline.bezier_points]
    x0, x1 = min(c.x for c in corners), max(c.x for c in corners)
    y0, y1 = min(c.y for c in corners), max(c.y for c in corners)
    side = x1 - x0
    # Single-precision sums: the square comes back square to a few parts in ten thousand.
    if side <= 0 or abs((y1 - y0) - side) > side * 1e-3:
        raise SystemExit(f"{slug}: the frame came in as {side} by {y1 - y0}")
    bpy.data.objects.remove(square, do_unlink=True)

    curve = logo.data
    curve.dimensions = "2D"
    curve.fill_mode = "BOTH"
    curve.resolution_u = RESOLUTION
    # Sizes a curve is given are in its own units: the importer scales the object, not the data.
    own = side / logo.matrix_world.to_scale().x
    curve.extrude = (DEPTH / 2 - BEVEL) * own
    curve.bevel_depth = BEVEL * own
    curve.bevel_resolution = 0
    # A chamfer grows the outline by its own width: taken back, so the logo keeps its drawing.
    curve.offset = -BEVEL * own

    bpy.ops.object.select_all(action="DESELECT")
    logo.select_set(True)
    bpy.context.view_layer.objects.active = logo
    bpy.ops.object.convert(target="MESH")
    mesh = logo.data
    world = logo.matrix_world.copy()
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    for vertex in mesh.vertices:
        at = world @ vertex.co
        # Blender's Y is the game's -Z: the logo stands up in XZ and is read from -Y.
        vertex.co = ((at.x - cx) / side, -at.z / side, (at.y - cy) / side)
    logo.matrix_world.identity()

    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.remove_doubles(threshold=1e-5)
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.object.mode_set(mode="OBJECT")
    thin = logo.modifiers.new("thin", "DECIMATE")
    thin.decimate_type = "DISSOLVE"
    thin.angle_limit = DISSOLVE
    bpy.ops.object.modifier_apply(modifier=thin.name)
    cut = logo.modifiers.new("cut", "TRIANGULATE")
    cut.quad_method = "BEAUTY"
    cut.ngon_method = "BEAUTY"
    bpy.ops.object.modifier_apply(modifier=cut.name)
    # Cutting a face with holes into triangles leaves slivers of no area, whose normals are
    # anybody's guess: they go, and the two faces of the token are flat, shaded by nothing but
    # themselves. The wall round the logo and the chamfers are smooth where they turn gently,
    # and sharp against each other and at a corner.
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.dissolve_degenerate(threshold=1e-6)
    bpy.ops.object.mode_set(mode="OBJECT")
    bpy.ops.object.shade_smooth_by_angle(angle=SMOOTH_ANGLE)
    for polygon in mesh.polygons:
        polygon.use_smooth = abs(polygon.normal.y) < 0.9
    for material in list(mesh.materials):
        mesh.materials.clear()
        break
    logo.name = slug
    mesh.name = slug
    mesh.update()
    triangles = sum(len(polygon.vertices) - 2 for polygon in mesh.polygons)
    xs = [vertex.co.x for vertex in mesh.vertices]
    zs = [vertex.co.z for vertex in mesh.vertices]
    ys = [vertex.co.y for vertex in mesh.vertices]
    print(
        f"[icons] {slug}: {len(mesh.vertices)} vertices, {triangles} triangles, "
        f"{max(xs) - min(xs):.3f} wide, {max(zs) - min(zs):.3f} tall, {max(ys) - min(ys):.3f} thick"
    )
    return logo


def main():
    args = parse_args()
    os.makedirs(args.scratch, exist_ok=True)
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete()
    tokens = []
    for pair in args.icons.split(","):
        source, _, name = pair.partition(":")
        tokens.append(token(os.path.join(args.source, f"{source}.svg"), args.scratch, name or source))
    bpy.ops.object.select_all(action="DESELECT")
    for item in tokens:
        item.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=args.out,
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_yup=True,
        export_normals=True,
        export_texcoords=False,
        export_materials="NONE",
        export_animations=False,
    )
    print(f"[icons] wrote {args.out}")


main()
