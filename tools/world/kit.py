"""Geometry and material helpers for the headquarters build (runs inside Blender 5.2).

Everything is authored in the web scene's coordinates — x right, y up, z towards the plaza,
metres — and converted to Blender's Z-up space here, so the numbers in the build script are
the numbers the runtime reads from hq-layout.json.
"""

import bpy
from mathutils import Vector

LM_WEIGHT = "lm_weight"  # per-face lightmap density multiplier


def to_blender(p):
    """Web (x, y, z) to Blender (x, -z, y): a pure rotation, so winding is preserved."""
    return Vector((p[0], -p[2], p[1]))


class Piece:
    """Quads of one material. Pure data; `assemble` turns pieces into Blender meshes.

    Only faces that can be seen are ever added: hidden faces would waste lightmap texels.
    """

    def __init__(self, material, weight=1.0, emit=None, origin=(0.0, 0.0, 0.0)):
        self.material = material
        self.weight = weight
        self.emit = emit  # emission strength for the bake; None for ordinary surfaces
        self.origin = origin
        self.verts = []
        self.faces = []
        self.face_weights = []
        self._index = {}

    def _vertex(self, point, plane):
        # Coplanar neighbours share vertices (one lightmap island); faces on different
        # planes never do, so islands can only ever be flat.
        key = (plane, round(point[0], 5), round(point[1], 5), round(point[2], 5))
        index = self._index.get(key)
        if index is None:
            index = len(self.verts)
            self.verts.append(point)
            self._index[key] = index
        return index

    def rect(self, face, at, a0, a1, b0, b1, weight=None, holes=()):
        """A rectangle on an axis-aligned plane, optionally with rectangular holes.

        face: '+x' '-x' '+y' '-y' '+z' '-z' (the side it is seen from).
        (a, b) are (z, y) on x planes, (x, z) on y planes and (x, y) on z planes.
        """
        sign, axis = face[0], face[1]
        weight = self.weight if weight is None else weight
        plane = (face, round(at, 5), weight)

        def point(a, b):
            if axis == "x":
                return (at, b, a)
            if axis == "y":
                return (a, at, b)
            return (a, b, at)

        a_cuts = sorted({a0, a1, *[c for h in holes for c in h[:2] if a0 < c < a1]})
        b_cuts = sorted({b0, b1, *[c for h in holes for c in h[2:] if b0 < c < b1]})

        for i in range(len(a_cuts) - 1):
            for j in range(len(b_cuts) - 1):
                ca0, ca1, cb0, cb1 = a_cuts[i], a_cuts[i + 1], b_cuts[j], b_cuts[j + 1]
                mid_a, mid_b = (ca0 + ca1) / 2, (cb0 + cb1) / 2
                if any(h[0] < mid_a < h[1] and h[2] < mid_b < h[3] for h in holes):
                    continue
                if axis == "z":
                    corners = [(ca0, cb0), (ca1, cb0), (ca1, cb1), (ca0, cb1)]
                elif axis == "y":
                    corners = [(ca0, cb1), (ca1, cb1), (ca1, cb0), (ca0, cb0)]
                else:
                    corners = [(ca1, cb0), (ca0, cb0), (ca0, cb1), (ca1, cb1)]
                if sign == "-":
                    corners.reverse()
                self.faces.append([self._vertex(point(a, b), plane) for a, b in corners])
                self.face_weights.append(weight)
        return self

    def poly(self, points, weight=None):
        """A flat convex polygon anywhere in space: the faces the axis-aligned helpers cannot make.

        points: three or more (x, y, z) in web coordinates, counter-clockwise as seen from the
        side the face is looked at from. Coplanar polygons of the same weight share vertices,
        and so one lightmap island, exactly as rectangles on the same plane do.
        """
        weight = self.weight if weight is None else weight
        a, b, c = points[0], points[1], points[2]
        u = (b[0] - a[0], b[1] - a[1], b[2] - a[2])
        v = (c[0] - a[0], c[1] - a[1], c[2] - a[2])
        n = (u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0])
        length = (n[0] ** 2 + n[1] ** 2 + n[2] ** 2) ** 0.5
        assert length > 1e-9, "poly: the first three points are in a line"
        n = tuple(k / length for k in n)
        offset = n[0] * a[0] + n[1] * a[1] + n[2] * a[2]
        for p in points:
            assert abs(n[0] * p[0] + n[1] * p[1] + n[2] * p[2] - offset) < 1e-4, "poly: not flat"
        plane = ("poly", round(n[0], 4), round(n[1], 4), round(n[2], 4), round(offset, 4), weight)
        self.faces.append([self._vertex(tuple(p), plane) for p in points])
        self.face_weights.append(weight)
        return self

    def prism(self, outline, z0, z1, front=True, back=False, edges=None, weight=None):
        """An outline drawn in elevation (x, y), counter-clockwise as seen from the plaza, made solid.

        The solid stands between z0 and z1 (z0 < z1); its front is the face at z1, towards the plaza.
        edges: indices of the outline's edges that get a side face (edge i joins point i to
        point i + 1); None means all of them. Hidden sides are left out: they would cost lightmap.
        """
        count = len(outline)
        if front:
            self.poly([(x, y, z1) for x, y in outline], weight=weight)
        if back:
            self.poly([(x, y, z0) for x, y in reversed(outline)], weight=weight)
        for i in range(count) if edges is None else edges:
            (ax, ay), (bx, by) = outline[i], outline[(i + 1) % count]
            self.poly([(ax, ay, z1), (ax, ay, z0), (bx, by, z0), (bx, by, z1)], weight=weight)
        return self

    def box(self, x0, x1, y0, y1, z0, z1, skip="", weight=None):
        """Axis-aligned box. `skip` lists faces to leave out, e.g. "-y -z"."""
        skipped = set(skip.split())
        sides = {
            "+x": (x1, z0, z1, y0, y1),
            "-x": (x0, z0, z1, y0, y1),
            "+y": (y1, x0, x1, z0, z1),
            "-y": (y0, x0, x1, z0, z1),
            "+z": (z1, x0, x1, y0, y1),
            "-z": (z0, x0, x1, y0, y1),
        }
        for face, (at, a0, a1, b0, b1) in sides.items():
            if face not in skipped:
                self.rect(face, at, a0, a1, b0, b1, weight=weight)
        return self


def assemble(name, pieces, material_for, collection=None, origin=(0.0, 0.0, 0.0)):
    """Builds one mesh object from pieces; one material slot per distinct material."""
    mesh = bpy.data.meshes.new(name)
    verts, faces, weights, material_indices = [], [], [], []
    slots = []

    for piece in pieces:
        material = material_for(piece)
        if material not in slots:
            slots.append(material)
        slot = slots.index(material)
        base = len(verts)
        verts.extend(
            to_blender((p[0] - origin[0], p[1] - origin[1], p[2] - origin[2])) for p in piece.verts
        )
        faces.extend([[base + i for i in face] for face in piece.faces])
        weights.extend(piece.face_weights)
        material_indices.extend([slot] * len(piece.faces))

    mesh.from_pydata(verts, [], faces)
    for material in slots:
        mesh.materials.append(material)
    mesh.polygons.foreach_set("material_index", material_indices)
    attribute = mesh.attributes.new(LM_WEIGHT, "FLOAT", "FACE")
    attribute.data.foreach_set("value", weights)
    mesh.update()
    mesh.validate()

    obj = bpy.data.objects.new(name, mesh)
    obj.location = to_blender(origin)
    (collection or bpy.context.scene.collection).objects.link(obj)
    return obj


# ---------------------------------------------------------------------------- materials


def _fresh(name):
    material = bpy.data.materials.new(name)
    tree = material.node_tree
    tree.nodes.clear()
    return material, tree, tree.nodes.new("ShaderNodeOutputMaterial")


def diffuse_material(name, color):
    """Plain Lambert. The bake only needs each surface's albedo, for bounce light."""
    material, tree, output = _fresh(name)
    bsdf = tree.nodes.new("ShaderNodeBsdfDiffuse")
    bsdf.inputs["Color"].default_value = (*color, 1.0)
    tree.links.new(bsdf.outputs["BSDF"], output.inputs["Surface"])
    material.diffuse_color = (*color, 1.0)
    return material


def emission_material(name, color, strength):
    """A luminaire: emits from its front side only, black behind."""
    material, tree, output = _fresh(name)
    emission = tree.nodes.new("ShaderNodeEmission")
    emission.inputs["Color"].default_value = (*color, 1.0)
    emission.inputs["Strength"].default_value = strength
    back = tree.nodes.new("ShaderNodeBsdfDiffuse")
    back.inputs["Color"].default_value = (0.0, 0.0, 0.0, 1.0)
    geometry = tree.nodes.new("ShaderNodeNewGeometry")
    mix = tree.nodes.new("ShaderNodeMixShader")
    tree.links.new(geometry.outputs["Backfacing"], mix.inputs["Fac"])
    tree.links.new(emission.outputs["Emission"], mix.inputs[1])
    tree.links.new(back.outputs["BSDF"], mix.inputs[2])
    tree.links.new(mix.outputs["Shader"], output.inputs["Surface"])
    material.diffuse_color = (*color, 1.0)
    return material


def placeholder_material(name, color, metallic=0.0, roughness=0.5, alpha=1.0):
    """Exported for its *name*: the runtime swaps in its own material by name."""
    material = bpy.data.materials.new(name)
    bsdf = material.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1.0)
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Alpha"].default_value = alpha
    material.diffuse_color = (*color, alpha)
    return material


# ---------------------------------------------------------------------------- text


def text_mesh(name, body, font_path, cap_height, depth, resolution=4, tracking=1.0):
    """Extruded lettering as a mesh, upright in the x/y plane, sized to an exact cap height.

    Returns (object, width). The object's origin is the bottom-left of the lettering's front
    face (web coordinates); the letters extend towards -z by `depth`.
    """
    font = bpy.data.fonts.load(font_path)
    curve = bpy.data.curves.new(name + "_curve", "FONT")
    curve.body = body
    curve.font = font
    curve.size = 1.0
    curve.space_character = tracking
    curve.resolution_u = resolution
    curve.extrude = 0.5 if depth > 0 else 0.0
    curve.fill_mode = "BOTH" if depth > 0 else "FRONT"

    source = bpy.data.objects.new(name + "_source", curve)
    bpy.context.scene.collection.objects.link(source)
    depsgraph = bpy.context.evaluated_depsgraph_get()
    mesh = bpy.data.meshes.new_from_object(source.evaluated_get(depsgraph))
    mesh.name = name
    bpy.data.objects.remove(source)
    bpy.data.curves.remove(curve)

    xs = [v.co.x for v in mesh.vertices]
    ys = [v.co.y for v in mesh.vertices]
    min_x, min_y = min(xs), min(ys)
    scale = cap_height / (max(ys) - min_y)
    for v in mesh.vertices:
        # Font space (x, y, z) -> Blender upright lettering facing -Y (the plaza).
        x = (v.co.x - min_x) * scale
        up = (v.co.y - min_y) * scale
        out = (v.co.z - 0.5) * depth if depth > 0 else 0.0  # 0 at the front face, -depth behind
        v.co = Vector((x, -out, up))
    mesh.update()

    for polygon in mesh.polygons:
        polygon.use_smooth = True
    mesh.set_sharp_from_angle(angle=0.7)

    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    return obj, (max(xs) - min_x) * scale
