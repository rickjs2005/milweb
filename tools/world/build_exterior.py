"""Builds the headquarters exterior: geometry, baked lighting and the GLB the site loads.

Run through `npm run world:build` (tools/world/build.mjs finds Blender and passes the paths):

    blender -b --factory-startup -P build_exterior.py -- --layout <hq-layout.json> --out <dir>
        [--res 2048] [--samples 256] [--sigma 1.1] [--preview] [--skip-bake]

Outputs, all inside --out: hq-exterior.raw.glb, hq-exterior-lightmap.exr (+ -1k.exr),
hq-exterior.build.json and, with --preview, preview-*.png.

Design notes
- Dimensions come from hq-layout.json and sit on the 0.9 m formwork module, so the panel
  joints the runtime draws procedurally land on the building's real edges.
- Surfaces carry only an albedo here. Materials are the runtime's job; it finds them by name.
- Luminaires are emissive strips. They are baked as light sources and exported as geometry.
"""

import argparse
import json
import math
import os
import sys
import time

import bpy
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

import lightmap  # noqa: E402
from kit import (  # noqa: E402
    Piece,
    assemble,
    diffuse_material,
    emission_material,
    placeholder_material,
    text_mesh,
    to_blender,
)

FONT = os.path.join(HERE, "fonts", "ArchivoExpanded-ExtraBold.ttf")

# Linear albedos. The runtime reads the same values from the manifest, so bounce light in
# the bake and surface colour on screen cannot drift apart.
ALBEDO = {
    "concrete": (0.36, 0.335, 0.30),  # the arch and the lobby: a pale, warm stone
    "blackstone": (0.035, 0.034, 0.033),
    "paving": (0.060, 0.058, 0.056),
    "terrace": (0.050, 0.048, 0.046),
    "steel": (0.075, 0.077, 0.082),
    "plaster": (0.22, 0.212, 0.20),
    "rug": (0.36, 0.345, 0.32),  # wool, in the office and in the lobby's lounge: paler than the floor it lies on shines
    "wood": (0.155, 0.082, 0.043),  # walnut: the media floor's desk, its slats, the set's backdrop
    "felt": (0.078, 0.073, 0.068),  # graphite acoustic felt: the media floor's panels and baffles
    "asphalt": (0.030, 0.030, 0.030),
    "water": (0.012, 0.014, 0.017),  # the two pools: nearly black, so they are all reflection
}
# The lobby's own wool (24 Dec 2026): linen, and a third darker than the office's. As pale as that it came out white under the
# lobby's light, and a lamp to read by had nothing to be brighter than.
HERE = {**ALBEDO, "rug": (0.255, 0.23, 0.195)}

# A warm white for every lamp, as in the reference for the building. The one colour is the
# signal colour of the interface, international orange, and it appears once: the monogram.
NEUTRAL = (1.0, 0.82, 0.62)  # ~3300 K: the building's light on stone
INTERIOR = (1.0, 0.87, 0.71)  # ~3800 K: a touch whiter inside, for depth
LOBBY = (1.0, 0.83, 0.635)  # ~3400 K: what the lobby's ceiling throws, near the portal's own light (23 Dec 2026)
EDGE = (1.0, 0.75, 0.48)  # ~2700 K: what comes from behind its dark masses, on the pale stone
BASE = (1.0, 0.6, 0.27)  # ~2100 K: the recess its desk, its pedestal and its seats stand on
SIGNAL = (1.0, 0.078, 0.0)  # #ff4f00, the one saturated accent: the monogram on the slab

# Runtime luminaire materials. Strengths are per strip (see `light()` below).
LIGHT_COLOR = {
    "light_cove": NEUTRAL,
    "light_interior": INTERIOR,
    "light_line": NEUTRAL,
    "light_ground": NEUTRAL,
    "light_base": BASE,
    "light_window": SIGNAL,
}

SKY_COLOR = (0.60, 0.63, 0.72)  # barely cool: a blue cast on unlit concrete reads as a fault
SKY_STRENGTH = 0.09
LIFT = 0.006  # luminaires sit this far proud of the surface they are set into
# The three coves of the lobby — on the memorial, on the band of the lifts, on the panel behind
# the desk — are one family: the same narrow strip a hand from the wall, at the same strength.
COVE = 100


def parse_args():
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    parser = argparse.ArgumentParser()
    parser.add_argument("--layout", required=True)
    parser.add_argument("--out", required=True)
    parser.add_argument("--res", type=int, default=2048)
    parser.add_argument("--samples", type=int, default=256)
    parser.add_argument("--sigma", type=float, default=1.1)
    parser.add_argument("--preview", action="store_true")
    parser.add_argument("--preview-exposure", type=float, default=0.5)
    parser.add_argument("--shots", default="", help="only these of the review stills, by name, separated by commas")
    parser.add_argument("--skip-bake", action="store_true")
    parser.add_argument(
        "--reuse-bake",
        action="store_true",
        help="re-run the atlas clean-up on the cached raw bake (only valid if geometry and lights are unchanged)",
    )
    return parser.parse_args(argv)


def monogram_points(M, cx, cy, width, height):
    """The monogram's polyline fitted into a box, keeping its proportions (see massing.ts)."""
    slanted = [(x + M["slant"] * y, y) for x, y in M["path"]]
    xs, ys = [p[0] for p in slanted], [p[1] for p in slanted]
    left, bottom = min(xs), min(ys)
    drawn_w, drawn_h = max(xs) - left, max(ys) - bottom
    scale = min(width / drawn_w, height / drawn_h)
    return [(cx + (x - left - drawn_w / 2) * scale, cy + (y - bottom - drawn_h / 2) * scale) for x, y in slanted]


def strokes(piece, points, stroke, z):
    """Draws a polyline as strokes of the given width on the plane z, facing the plaza."""
    for a, b in zip(points, points[1:]):
        ex, ey = b[0] - a[0], b[1] - a[1]
        length = (ex * ex + ey * ey) ** 0.5
        px, py = -ey / length * stroke / 2, ex / length * stroke / 2
        # Each stroke runs a little past its ends, so the corners of the letters are closed.
        ax, ay = a[0] - ex / length * stroke * 0.3, a[1] - ey / length * stroke * 0.3
        bx, by = b[0] + ex / length * stroke * 0.3, b[1] + ey / length * stroke * 0.3
        piece.poly([(ax - px, ay - py, z), (bx - px, by - py, z), (bx + px, by + py, z), (ax + px, ay + py, z)])


# ------------------------------------------------------------------------------ design


def design(L):
    """Returns the pieces of the building, grouped by what happens to them.

    Three masses, read from the plaza: a great inverted V of pale stone over the entrance (the
    arch), a wing of dark stone and glass that climbs to an apex on the left, and a tall slab of
    dark metal on the right that carries the monogram. The podium, the stairs, the vestibule
    with its sliding doors and the desk are where they always were.
    """
    static, lights, glass, frames = [], [], [], []
    # Light that is baked and never seen: what a lamp set out of sight throws, and what the
    # miniature in the lobby gives to the stone it stands on. It is not exported.
    unseen, spots = [], []

    H = L["podium"]["height"]
    pod, st, ck = L["podium"], L["stairs"], L["cheek"]
    po, re, pl = L["portal"], L["reception"], L["plaza"]
    A, W, S, M, SW = L["arch"], L["wing"], L["slab"], L["monogram"], L["signWall"]
    glaze_z = -po["depth"]
    ph = po["halfWidth"]
    rw, back, ceiling = re["halfWidth"], re["backZ"], re["ceiling"]

    def surface(material, weight=1.0):
        piece = Piece(material, weight=weight)
        static.append(piece)
        return piece

    def light(role, strength, color=None):
        piece = Piece(role, emit=strength)
        piece.color = color or LIGHT_COLOR[role]
        lights.append(piece)
        return piece

    def hidden(strength, color=NEUTRAL):
        piece = Piece("light_cove", emit=strength)
        piece.color = color
        unseen.append(piece)
        return piece

    def spot(position, target, watts, degrees, color=NEUTRAL, soft=1.0, radius=0.12):
        """A lamp set into a ceiling, aimed: its pool of light is baked, the lamp is nowhere."""
        spots.append({"position": position, "target": target, "watts": watts, "degrees": degrees, "color": color, "soft": soft, "radius": radius})

    def along(a, b, t):
        return (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)

    def at_y(a, b, y):
        """x of the line a-b at height y."""
        return a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1])

    def at_x(a, b, x):
        """y of the line a-b at x."""
        return a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0])

    def strip_on_edge(role, strength, a, b, normal, z_near, z_far, trim=0.6):
        """A luminaire set into the face that runs along the edge a-b (elevation) and back in z."""
        length = ((b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2) ** 0.5
        p = along(a, b, trim / length)
        q = along(a, b, 1 - trim / length)
        nx, ny = normal[0] * LIFT, normal[1] * LIFT
        # Front edge first: the same winding as the face it is set into.
        light(role, strength).poly([
            (p[0] + nx, p[1] + ny, z_near),
            (p[0] + nx, p[1] + ny, z_far),
            (q[0] + nx, q[1] + ny, z_far),
            (q[0] + nx, q[1] + ny, z_near),
        ])

    def band_on_front(role, strength, a, b, z, below, thickness, trim=0.9):
        """A line of light on a front face (z), parallel to the edge a-b and `below` it."""
        length = ((b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2) ** 0.5
        p = along(a, b, trim / length)
        q = along(a, b, 1 - trim / length)
        corners = [
            (p[0], p[1] - below - thickness, z),
            (q[0], q[1] - below - thickness, z),
            (q[0], q[1] - below, z),
            (p[0], p[1] - below, z),
        ]
        if p[0] > q[0]:
            corners.reverse()
        light(role, strength).poly(corners)

    # -- ground ---------------------------------------------------------------------
    surface("asphalt", 0.03).rect("+y", -0.03, -150, 150, -70, 190)
    PO, TR = L["pools"], L["trees"]
    pool_spans = [tuple(sorted((side * PO["innerX"], side * PO["outerX"]))) for side in (-1, 1)]
    surface("paving", 0.5).rect(
        "+y", 0.0, -pl["halfWidth"], pl["halfWidth"], pod["frontZ"], pl["farZ"],
        holes=[(x0, x1, PO["nearZ"], PO["farZ"]) for x0, x1 in pool_spans],
    )

    # -- two pools either side of the approach: the wing in one, the slab in the other ----
    rim, rim_h = PO["rim"], PO["rimHeight"]
    z0, z1 = PO["nearZ"], PO["farZ"]
    for x0, x1 in pool_spans:
        surface("water", 0.12).rect("+y", 0.0, x0 + rim, x1 - rim, z0 + rim, z1 - rim)
        kerb = surface("blackstone", 0.7)
        kerb.box(x0, x1, 0.0, rim_h, z0, z0 + rim, skip="-y")
        kerb.box(x0, x1, 0.0, rim_h, z1 - rim, z1, skip="-y")
        kerb.box(x0, x0 + rim, 0.0, rim_h, z0 + rim, z1 - rim, skip="-y -z +z")
        kerb.box(x1 - rim, x1, 0.0, rim_h, z0 + rim, z1 - rim, skip="-y -z +z")
        # A line of light just over the water, all the way round: it draws the pool twice.
        inset = 0.27
        light("light_ground", 6).rect("+z", z0 + rim + LIFT, x0 + rim + inset, x1 - rim - inset, 0.04, 0.07)
        light("light_ground", 6).rect("-z", z1 - rim - LIFT, x0 + rim + inset, x1 - rim - inset, 0.04, 0.07)
        light("light_ground", 6).rect("+x", x0 + rim + LIFT, z0 + rim + inset, z1 - rim - inset, 0.04, 0.07)
        light("light_ground", 6).rect("-x", x1 - rim - LIFT, z0 + rim + inset, z1 - rim - inset, 0.04, 0.07)

    # -- an allee of trees along both edges of the plaza: the planters (the trees are drawn
    #    by the runtime, where they can move) ---------------------------------------------
    half = TR["planter"] / 2
    for side in (-1, 1):
        for zc in TR["z"]:
            cx = side * TR["x"]
            surface("blackstone", 0.6).box(cx - half, cx + half, 0.08, TR["planterHeight"], zc - half, zc + half, skip="-y")
            light("light_ground", 8).box(
                cx - half + 0.08, cx + half - 0.08, 0.0, 0.08, zc - half + 0.08, zc + half - 0.08, skip="+y -y"
            )
            # The up-light that picks the crown out of the dark.
            ux = cx - side * 0.54
            light("light_cove", 26).rect("+y", TR["planterHeight"] + LIFT, ux - 0.09, ux + 0.09, zc - 0.09, zc + 0.09)

    # -- podium and stairs ----------------------------------------------------------
    terrace = surface("terrace", 1.0)
    terrace.rect("+y", H, -pod["halfWidth"], pod["halfWidth"], 0.0, pod["frontZ"])

    base = surface("blackstone", 0.8)
    stair_edge = st["halfWidth"] + ck["width"]
    base.rect("+z", pod["frontZ"], -pod["halfWidth"], -stair_edge, 0.0, H)
    base.rect("+z", pod["frontZ"], stair_edge, pod["halfWidth"], 0.0, H)
    base.rect("-x", -pod["halfWidth"], pod["backZ"], pod["frontZ"], 0.0, H, weight=0.3)
    base.rect("+x", pod["halfWidth"], pod["backZ"], pod["frontZ"], 0.0, H, weight=0.3)

    # Every tread overhangs its riser by a 3 cm nosing with an LED line underneath, facing
    # down: the light source is hidden and the risers glow instead.
    stairs = surface("terrace", 2.0)
    hw = st["halfWidth"]
    nose = 0.03
    for j in range(st["risers"]):
        z = pod["frontZ"] + st["tread"] * j
        top = H - st["rise"] * j
        tread_back = pod["frontZ"] if j == 0 else z - st["tread"]
        stairs.rect("+y", top, -hw, hw, tread_back, z + nose)
        stairs.rect("+z", z + nose, -hw, hw, top - nose, top)
        stairs.rect("+z", z, -hw, hw, top - st["rise"], top - nose)
        light("light_line", 42).rect("-y", top - nose, -hw + 0.15, hw - 0.15, z + 0.004, z + nose - 0.004)

    for side in (-1, 1):
        x0, x1 = sorted((side * hw, side * stair_edge))
        surface("blackstone", 1.0).box(x0, x1, 0.0, ck["height"], ck["backZ"], ck["frontZ"], skip="-y")

    # -- the wall with the name, on the edge of the terrace -----------------------------
    wall = surface("blackstone", 0.8)
    wall.box(SW["west"], SW["east"], H, SW["top"], SW["backZ"], pod["frontZ"], skip="-y +z")
    surface("blackstone", 1.6).rect("+z", pod["frontZ"], SW["west"], SW["east"], H, SW["top"])
    # A line in the ground at its foot: the stone is washed from below, the name stands out of it.
    light("light_ground", 9).rect("+y", LIFT, SW["west"] + 0.9, SW["east"] - 0.9, pod["frontZ"] + 0.45, pod["frontZ"] + 0.54)

    # -- the arch: two slabs of pale stone leaning on each other over the entrance ------
    apex_out = (A["apexX"], A["outerApexY"])
    apex_in = (A["apexX"], A["innerApexY"])
    lo, li = (A["left"]["outerX"], H), (A["left"]["innerX"], H)
    ri, ro = (A["right"]["innerX"], H), (A["right"]["outerX"], H)
    fz = A["frontZ"]

    arch = surface("concrete", 1.0)
    left_leg = [lo, li, apex_in, apex_out]
    right_leg = [ri, ro, apex_out, apex_in]
    arch.prism(left_leg, 0.0, fz, front=True, edges=[1, 3])
    arch.prism(right_leg, 0.0, fz, front=True, edges=[1, 3])
    # Lines of light set into the two inner faces, a hand in from the front edge: they wash the
    # stone of the reveal and draw the inverted V from across the plaza.
    left_n = (0.7071, -0.7071)
    dx, dy = ri[0] - apex_in[0], ri[1] - apex_in[1]
    norm = (dx * dx + dy * dy) ** 0.5
    right_n = (dy / norm, -dx / norm)
    strip_on_edge("light_line", 26, li, apex_in, left_n, fz - 0.30, fz - 0.42, trim=1.2)
    strip_on_edge("light_line", 26, apex_in, ri, right_n, fz - 0.30, fz - 0.42, trim=1.2)
    # Up-lights in the terrace at the foot of each leg.
    light("light_cove", 70).rect("+y", H + LIFT, lo[0] + 0.45, li[0] + 2.7, fz + 0.54, fz + 0.66)
    light("light_cove", 70).rect("+y", H + LIFT, ri[0] - 2.7, ro[0] - 0.45, fz + 0.54, fz + 0.66)

    # The gable: stone between the lobby's ceiling and the apex, behind the two slabs.
    gable_l = (at_y(li, apex_in, ceiling), ceiling)
    gable_r = (at_y(ri, apex_in, ceiling), ceiling)
    arch.poly([(gable_l[0], ceiling, 0.0), (gable_r[0], ceiling, 0.0), (apex_in[0], apex_in[1], 0.0)])

    # -- the wing: dark stone climbing to an apex on the left -----------------------------
    w, we = W["west"], W["east"]
    wing_apex = (W["apexX"], W["apexY"])
    roof = W["roof"]
    eave_z = W["eaveZ"]
    under_w, under_apex = (w, H), (wing_apex[0], wing_apex[1] - roof)
    slope = [under_w, under_apex, wing_apex, (w, W["tipY"])]
    flank = [under_apex, (we, W["eastY"] - roof), (we, W["eastY"]), wing_apex]
    wing = surface("blackstone", 0.9)
    wing.prism(slope, 0.0, eave_z, front=True, edges=[0])
    wing.prism(flank, 0.0, eave_z, front=True, edges=[0])
    wing_far = surface("blackstone", 0.5)
    wing_far.prism(slope, pod["backZ"], eave_z, front=False, edges=[2, 3])
    wing_far.prism(flank, pod["backZ"], eave_z, front=False, edges=[1, 2])
    wing_far.rect("+x", we, pod["backZ"], 0.0, at_x(lo, apex_out, we) - 0.9, W["eastY"] - roof)
    # A line under the eave, along its whole length.
    band_on_front("light_line", 16, under_w, under_apex, eave_z + LIFT, -0.12, 0.09, trim=1.8)

    # Fins of stone in front of the glass, from the terrace (or from the arch) to the eave.
    fin = surface("blackstone", 0.6)
    x = w + W["finSpacing"]
    while x < wing_apex[0] - 0.9:
        bottom = H if x < lo[0] else at_x(lo, apex_out, x)
        top = at_x(under_w, under_apex, x)
        if top - bottom > 1.2:
            half = W["finWidth"] / 2
            fin.box(x - half, x + half, bottom, top, 0.0, eave_z - 0.18, skip="-z -y +y")
        x += W["finSpacing"]
    light("light_cove", 34).rect("+y", H + LIFT, w + 1.8, lo[0] - 0.9, eave_z + 0.45, eave_z + 0.54)

    # -- the slab: dark metal, the tallest thing, with the monogram -------------------
    foot, east = (S["footX"], H), S["east"]
    shoulder = (east, S["shoulderY"])
    summit = (S["summitX"], S["summitY"])
    tip = (S["tipX"], S["tipY"])
    slab_z = S["frontZ"]
    outline = [foot, (east, H), shoulder, summit, tip]
    surface("steel", 0.8).prism(outline, 0.0, slab_z, front=True, edges=[])
    surface("steel", 0.25).prism(outline, pod["backZ"], slab_z, front=False, edges=[1, 2, 3])
    band_on_front("light_line", 18, tip, summit, slab_z + LIFT, 0.36, 0.09, trim=4.5)
    light("light_cove", 46).rect("+y", H + LIFT, ro[0] + 1.35, east - 0.9, slab_z + 0.54, slab_z + 0.66)

    # The monogram: the M that ends as a W, in strokes of light a hand proud of the metal.
    strokes(
        light("light_window", 7),
        monogram_points(M, M["centerX"], M["centerY"], M["width"], M["height"]),
        M["stroke"],
        slab_z + 0.09,
    )

    # -- the vestibule: a box of steel standing in the glass wall, the doors at its far end --
    portal = surface("steel", 1.6)
    portal.rect("+x", -ph, glaze_z, 0.0, H, po["top"])
    portal.rect("-x", ph, glaze_z, 0.0, H, po["top"])
    portal.rect("-y", po["top"], -ph, ph, glaze_z, 0.0)
    terrace.rect("+y", H, -ph, ph, glaze_z, 0.0)
    light("light_cove", 30).rect("-y", po["top"] - LIFT, -3.6, 3.6, -1.41, -1.29)
    shell = 0.18
    box_out = surface("steel", 0.7)
    box_out.rect("-x", -ph - shell, glaze_z, 0.0, H, po["top"] + shell)
    box_out.rect("+x", ph + shell, glaze_z, 0.0, H, po["top"] + shell)
    box_out.rect("+y", po["top"] + shell, -ph - shell, ph + shell, glaze_z, 0.0)
    box_out.rect("-z", glaze_z, -ph - shell, ph + shell, po["top"], po["top"] + shell)
    box_out.rect("+z", 0.0, -ph, ph, po["top"], po["top"] + shell)
    for side in (-1, 1):
        x0, x1 = sorted((side * ph, side * (ph + shell)))
        box_out.rect("-z", glaze_z, x0, x1, H, po["top"])
        box_out.rect("+z", 0.0, x0, x1, H, po["top"] + shell)

    # -- the lobby: one tall room behind the glass --------------------------------------
    terrace.rect("+y", H, -rw, -ph - shell, glaze_z, 0.0, weight=0.6)
    terrace.rect("+y", H, ph + shell, rw, glaze_z, 0.0, weight=0.6)
    terrace.rect("+y", H, -rw, rw, back, glaze_z, weight=0.6)
    # The two lines of the plaza's axis end at the glass (23 Dec 2026): in the lobby the one line of
    # light in the floor is the one that leads to the lifts, once somebody has chosen a floor.
    walls = surface("concrete", 0.5)
    walls.rect("+x", -rw, back, 0.0, H, ceiling)
    LF, ME, LM = L["lifts"], L["memorial"], L["lobbyMark"]
    half_door, door_top = LF["doorWidth"] / 2, H + LF["doorHeight"]
    openings = [(zc - half_door, zc + half_door, H, door_top) for zc in LF["centersZ"]]
    walls.rect("-x", rw, back, 0.0, H, ceiling, holes=openings)
    walls.rect("+z", back, -rw, rw, H, ceiling, weight=0.8)
    # Seen from inside, the wall the glass is set in: stone above the two slanting edges.
    inside = -0.02
    walls.poly([(-rw, H, inside), (-rw, ceiling, inside), (gable_l[0], ceiling, inside)])
    walls.poly([(rw, H, inside), (gable_r[0], ceiling, inside), (rw, ceiling, inside)])
    surface("plaster", 0.4).rect("-y", ceiling, -rw, rw, back, 0.0)
    for x in (-10.8, -3.6, 3.6, 10.8):
        light("light_interior", 62, LOBBY).rect("-y", ceiling - LIFT, x - 0.09, x + 0.09, back + 1.8, -1.8)
    # Over the back wall: enough to wash it from the top, short of where its joints would burn out.
    light("light_interior", 135, LOBBY).rect("-y", ceiling - LIFT, -rw + 0.9, rw - 0.9, back + 0.36, back + 0.54)
    # At the foot of the pale walls, where nothing stands against them, a cove in the floor: the
    # walls are lit from both ends, and the room has an edge all the way round.
    for x0, x1 in ((-rw + 0.45, -re["foot"]), (re["foot"], rw - 0.45)):
        light("light_base", 28, EDGE).rect("+y", H + LIFT, x0, x1, back + 0.02, back + 0.07)
    light("light_base", 28, EDGE).rect("+y", H + LIFT, -rw + 0.02, -rw + 0.07, back + 0.45, L["memorial"]["farZ"] - 0.45)
    light("light_base", 28, EDGE).rect("+y", H + LIFT, rw - 0.07, rw - 0.02, back + 0.45, L["lifts"]["cladFarZ"] - 0.45)
    # Lamps in the ceiling, close to the two side walls, aimed down them: a fan of light every
    # other panel, over the dark masses and beside them.
    for side in (-1, 1):
        for z in re["washes"]:
            spot((side * (rw - 0.5), ceiling - 0.05, z), (side * (rw - 0.1), H + 1.5, z), 2100, 38, LOBBY, 1.0, 0.07)

    # -- the lifts: two cabins behind the right wall, in a band of dark stone ----------------
    clad_x = rw - 0.09
    clad = surface("blackstone", 1.0)
    # In the lobby the band rises to the height of the memorial across the room: the two dark
    # masses face each other on one axis, at one height, and give the tall room its measure.
    # (The floors keep the lifts' own band, a storey high: see build_floors.py.)
    clad_top = re["liftCladTop"]
    clad.rect("-x", clad_x, LF["cladFarZ"], LF["cladNearZ"], H, clad_top, holes=openings)
    clad.rect("+z", LF["cladNearZ"], clad_x, rw, H, clad_top)
    clad.rect("-z", LF["cladFarZ"], clad_x, rw, H, clad_top)
    clad.rect("+y", clad_top, clad_x, rw, LF["cladFarZ"], LF["cladNearZ"])
    # A line on the ledge of the cladding washes the pale stone above it.
    light("light_cove", COVE * 0.72, EDGE).rect("+y", clad_top + LIFT, clad_x + 0.01, clad_x + 0.08, LF["cladFarZ"] + 0.45, LF["cladNearZ"] - 0.45)
    cab_x0 = rw + LF["wall"]
    cab_x1 = cab_x0 + LF["cabinDepth"]
    cab_top = H + LF["cabinHeight"]
    for zc in LF["centersZ"]:
        dz0, dz1 = zc - half_door, zc + half_door
        cz0, cz1 = zc - LF["cabinWidth"] / 2, zc + LF["cabinWidth"] / 2
        # The reveal of the doorway, through the cladding and the wall.
        reveal = surface("steel", 1.2)
        reveal.rect("+z", dz0, clad_x, cab_x0, H, door_top)
        reveal.rect("-z", dz1, clad_x, cab_x0, H, door_top)
        reveal.rect("-y", door_top, clad_x, cab_x0, dz0, dz1)
        terrace.rect("+y", H, rw, cab_x0, dz0, dz1)
        light("light_line", 20).rect("-x", clad_x - LIFT, dz0, dz1, door_top + 0.18, door_top + 0.22)
        light("light_line", 9, EDGE).rect("+z", dz0 + LIFT, clad_x + 0.03, clad_x + 0.05, H + 0.06, door_top - 0.06)
        light("light_line", 9, EDGE).rect("-z", dz1 - LIFT, clad_x + 0.03, clad_x + 0.05, H + 0.06, door_top - 0.06)
        # The cabin: brushed steel, a floor of stone, one panel of light.
        terrace.rect("+y", H, cab_x0, cab_x1, cz0, cz1)
        cabin = surface("steel", 1.0)
        cabin.rect("-x", cab_x1, cz0, cz1, H, cab_top)
        cabin.rect("+z", cz0, cab_x0, cab_x1, H, cab_top)
        cabin.rect("-z", cz1, cab_x0, cab_x1, H, cab_top)
        cabin.rect("+x", cab_x0, cz0, cz1, H, cab_top, holes=[(dz0, dz1, H, door_top)])
        surface("plaster", 0.6).rect("-y", cab_top, cab_x0, cab_x1, cz0, cz1)
        light("light_interior", 46).rect("-y", cab_top - LIFT, cab_x0 + 0.54, cab_x1 - 0.54, zc - 0.72, zc + 0.72)

    # -- the memorial: a slab of dark stone against the left wall, for the words -------------
    mem_x = -rw + ME["thickness"]
    stone = surface("blackstone", 1.4)
    stone.rect("+x", mem_x, ME["farZ"], ME["nearZ"], H, ME["top"])
    stone.rect("+z", ME["nearZ"], -rw, mem_x, H, ME["top"], weight=0.7)
    stone.rect("-z", ME["farZ"], -rw, mem_x, H, ME["top"], weight=0.7)
    stone.rect("+y", ME["top"], -rw, mem_x, ME["farZ"], ME["nearZ"], weight=0.4)
    # Where a sofa stands against it (24 Dec 2026) there is no line of light at its foot: it would be under the seat.
    against = [s for s in re["decor"]["sofas"] if s["along"] == "z" and s["back"] < 0]
    foot_z = min([ME["nearZ"] - 0.45] + [s["z0"] - 0.3 for s in against])
    light("light_base", 24, EDGE).rect("+y", H + LIFT, mem_x + 0.27, mem_x + 0.36, ME["farZ"] + 0.45, foot_z)
    light("light_cove", COVE * 0.72, EDGE).rect("+y", ME["top"] + LIFT, -rw + 0.01, -rw + 0.08, ME["farZ"] + 0.45, ME["nearZ"] - 0.45)
    seat = ME["bench"]
    surface("blackstone", 1.0).box(seat["x0"], seat["x1"], H + 0.08, H + seat["height"], seat["z0"], seat["z1"], skip="-y")
    light("light_base", 12).box(
        seat["x0"] + 0.08, seat["x1"] - 0.08, H, H + 0.08, seat["z0"] + 0.08, seat["z1"] - 0.08, skip="+y -y"
    )

    # -- behind the desk: a panel of dark stone with the monogram in the one colour ----------
    mark_z = back + LM["proud"]
    mark_hw = LM["halfWidth"]
    panel = surface("blackstone", 1.2)
    panel.rect("+z", mark_z, -mark_hw, mark_hw, H, LM["top"])
    panel.rect("-x", -mark_hw, back, mark_z, H, LM["top"], weight=0.6)
    panel.rect("+x", mark_hw, back, mark_z, H, LM["top"], weight=0.6)
    panel.rect("+y", LM["top"], -mark_hw, mark_hw, back, mark_z, weight=0.4)
    # The third line of the family, higher and in the middle: from the plaza, through the glass,
    # the lobby is three horizontal lines of light.
    light("light_cove", COVE * 0.72, EDGE).rect("+y", LM["top"] + LIFT, -mark_hw + 0.45, mark_hw - 0.45, back + 0.01, back + 0.08)
    for side in (-1, 1):
        e0, e1 = sorted((side * (mark_hw + 0.09), side * (mark_hw + 0.15)))
        light("light_line", 22).rect("+z", back + LIFT, e0, e1, H + 0.45, LM["top"] - 0.45)
    strokes(
        light("light_window", 5),
        monogram_points(M, 0.0, LM["centerY"], LM["width"], LM["height"]),
        LM["stroke"],
        mark_z + 0.05,
    )

    # The desk: a block of dark stone off the floor, on a plinth of light set back all round it.
    # (The joint of pale metal under its top is the runtime's: lobby/fittings.ts.)
    desk = re["desk"]
    gap, set_back = desk["plinth"], desk["inset"]
    surface("blackstone", 1.2).box(
        -desk["halfWidth"], desk["halfWidth"], H + gap, H + desk["height"], desk["backZ"], desk["frontZ"], skip="-y"
    )
    light("light_base", 17).box(
        -desk["halfWidth"] + set_back, desk["halfWidth"] - set_back, H, H + gap, desk["backZ"] + set_back, desk["frontZ"] - set_back,
        skip="+y -y",
    )

    # -- the building in miniature (23 Dec 2026): its pedestal, before the memorial. The model on it
    #    is the runtime's (lobby/Miniature.ts); what it gives to the stone round it is baked here. ----
    MO = re["model"]
    m_top = H + MO["height"]
    surface("blackstone", 1.5).box(MO["x0"], MO["x1"], H + MO["plinth"], m_top, MO["z0"], MO["z1"], skip="-y")
    light("light_base", 14).box(
        MO["x0"] + MO["inset"], MO["x1"] - MO["inset"], H, H + MO["plinth"], MO["z0"] + MO["inset"], MO["z1"] - MO["inset"], skip="+y -y"
    )
    m_x, m_z, per = MO["origin"]["x"], MO["origin"]["z"], 1.0 / MO["scale"]
    # Its lit entrance, as wide as the arch and as tall as the lobby's glass, looking into the room.
    hidden(3.2).rect("+x", m_x + 0.16, m_z - 13 * per, m_z + 13 * per, m_top + 0.05, m_top + 11 * per)
    # And a lamp over it, as over anything a room is there to show; another over whoever receives.
    spot((m_x + 3.3, ceiling - 0.05, m_z + 0.6), (m_x + 0.15, m_top + 0.4, m_z), 15000, 19, LOBBY, 0.9)
    # Along the line in the floor three pools of light, each a little stronger than the last, from beside the desk to where one
    # stands before it (24 Dec 2026, Rick's brief "Fachada e terreo", 03): which way it is, for somebody who has just come in.
    for px, watts in ((-4.7, 9000), (-7.2, 13000), (MO["stand"]["x"], 19000)):
        spot((px, ceiling - 0.05, m_z), (px, H, m_z), watts, 13, EDGE, 1.0, 0.05)
    guide = re["guide"]["post"]
    spot((guide["x"] + 1.7, ceiling - 0.05, guide["z"] + 3.4), (guide["x"], H + 0.6, guide["z"]), 520, 15, LOBBY, 0.9)

    # -- the lobby is a place to wait in: a lounge by the glass, trees in planters, a bench, a
    #    lamp over the desk. All from `reception.decor`, which the colliders and the trees of
    #    the runtime read too. Everything dark floats on a line of light, as the plaza's benches
    #    do; what one sits on is pale wool. ---------------------------------------------------
    D = re.get("decor")
    if D:
        rug = D["rug"]
        surface("rug", 0.9).rect("+y", H + 0.012, rug["x0"], rug["x1"], rug["z0"], rug["z1"])

        SO = D["sofa"]
        for sofa in D["sofas"]:
            x0, x1, z0, z1 = sofa["x0"], sofa["x1"], sofa["z0"], sofa["z1"]
            seat = H + SO["seat"]
            surface("blackstone", 1.0).box(x0, x1, H + 0.08, seat, z0, z1, skip="-y +y")
            light("light_base", 9).box(x0 + 0.08, x1 - 0.08, H, H + 0.08, z0 + 0.08, z1 - 0.08, skip="+y -y")
            # The cushion is the seat's whole top: nothing of the stone shows round it.
            surface("rug", 1.0).box(x0, x1, seat, seat + SO["cushion"], z0, z1, skip="-y")
            # Its back is on one side of the way it runs (`along`): layout/index.ts, lobbySofaFootprint, says the same.
            deep = SO["backDepth"]
            if sofa["along"] == "z":
                b0, b1 = (x1, x1 + deep) if sofa["back"] > 0 else (x0 - deep, x0)
                surface("rug", 1.0).box(b0, b1, H + 0.08, H + SO["back"], z0, z1, skip="-y")
            else:
                b0, b1 = (z1, z1 + deep) if sofa["back"] > 0 else (z0 - deep, z0)
                surface("rug", 1.0).box(x0, x1, H + 0.08, H + SO["back"], b0, b1, skip="-y")

        table = D["table"]
        tx0, tx1, tz0, tz1, ttop = table["x0"], table["x1"], table["z0"], table["z1"], H + table["height"]
        surface("blackstone", 1.0).box(tx0, tx1, H + 0.08, ttop, tz0, tz1, skip="-y")
        light("light_base", 9).box(tx0 + 0.08, tx1 - 0.08, H, H + 0.08, tz0 + 0.08, tz1 - 0.08, skip="+y -y")
        # What there is to read lies on it, and is the runtime's (lobby/OpenBook.ts).

        # The corner to read in (24 Dec 2026, Rick's brief "Fachada e terreo", 07): a short bookcase beside the slab, open to
        # the room, a line of light under each of its shelves; the block the reading lamp stands on; and the lamp's own light.
        # The lamp, the books and the plants are the runtime's (lobby/Furnishings.ts).
        RD = D["reading"]
        SH = RD["shelf"]
        sx0, sx1, sz0, sz1, stop = SH["x0"], SH["x1"], SH["z0"], SH["z1"], H + SH["height"]
        side_t = 0.045
        case = surface("blackstone", 1.0)
        case.box(sx0, sx1, H, stop, sz0, sz0 + side_t, skip="-y -x")
        case.box(sx0, sx1, H, stop, sz1 - side_t, sz1, skip="-y -x")
        case.box(sx0, sx1, stop - side_t, stop, sz0 + side_t, sz1 - side_t, skip="-x -z +z")
        # Its back is the room's own pale stone: what the lines of light under the shelves fall on, behind the books.
        surface("concrete", 1.0).rect("+x", sx0 + 0.02, sz0 + side_t, sz1 - side_t, H, stop - side_t)
        rows = SH["shelves"]
        for row in range(rows):
            y = H + 0.1 + (SH["height"] - side_t - 0.1) * row / rows
            case.box(sx0 + 0.02, sx1 - 0.012, y - side_t, y, sz0 + side_t, sz1 - side_t, skip="-x -z +z")
            # Under the shelf over this one, at its front: what is on the shelf is lit, and the lamp is not seen.
            over = H + 0.1 + (SH["height"] - side_t - 0.1) * (row + 1) / rows - side_t
            light("light_base", 24, EDGE).rect("-y", over - LIFT, sx1 - 0.075, sx1 - 0.05, sz0 + side_t + 0.05, sz1 - side_t - 0.05)
        SD = RD["side"]
        surface("blackstone", 1.0).box(SD["x0"], SD["x1"], H + 0.06, H + SD["height"], SD["z0"], SD["z1"], skip="-y")
        light("light_base", 7).box(SD["x0"] + 0.07, SD["x1"] - 0.07, H, H + 0.06, SD["z0"] + 0.07, SD["z1"] - 0.07, skip="+y -y")
        LA, head = RD["lamp"], RD["lamp"]["head"]
        spot((head["x"], H + LA["height"] - 0.1, head["z"]), (head["x"] + 0.42, H + 0.4, head["z"] - 0.4), 170, 112, EDGE, 0.7, 0.06)

        bench = D["bench"]
        surface("blackstone", 1.0).box(
            bench["x0"], bench["x1"], H + 0.08, H + bench["height"], bench["z0"], bench["z1"], skip="-y"
        )
        light("light_base", 12).box(
            bench["x0"] + 0.08, bench["x1"] - 0.08, H, H + 0.08, bench["z0"] + 0.08, bench["z1"] - 0.08, skip="+y -y"
        )

        # Planters: a block of dark stone and, set into its top on the room's side, the lamp
        # that lights its tree from below. The tree itself is the runtime's (facade/Trees.ts).
        for planter in D["planters"]:
            x, z, half, ptop = planter["x"], planter["z"], planter["size"] / 2, H + D["planter"]["height"]
            surface("blackstone", 1.0).box(x - half, x + half, H, ptop, z - half, z + half, skip="-y")
            light("light_ground", 28).rect("+y", ptop + LIFT, x - 0.16, x + 0.16, z - half + 0.1, z - half + 0.121)

        # Over the desk, a bar of light held out from the panel behind it by two arms: it brings the
        # tall room down to the height of the person one talks to. It hung from the ceiling on two
        # rods, once, and from the doors one of them always stood across the monogram.
        PD = D["pendant"]
        py0, py1 = H + PD["y"], H + PD["y"] + 0.06
        surface("steel", 0.8).box(PD["x0"], PD["x1"], py0, py1, PD["z"] - 0.05, PD["z"] + 0.05)
        light("light_line", 60).rect("-y", py0 - LIFT, PD["x0"] + 0.09, PD["x1"] - 0.09, PD["z"] - 0.02, PD["z"] + 0.02)
        light("light_line", 6).rect("+z", PD["z"] + 0.05 + LIFT, PD["x0"] + 0.02, PD["x1"] - 0.02, py0, py0 + 0.022)
        arms = Piece("metal")
        for ax in PD["arms"]:
            arms.box(ax - 0.015, ax + 0.015, py0 + 0.015, py1 - 0.015, mark_z, PD["z"] - 0.05, skip="-z +z")
        frames.append(arms)

        # On the desk, at the end one works at, a screen that faces whoever works there: from the room, its back.
        desk_top = H + desk["height"]
        # And a small lamp: its body is the runtime's (lobby/Furnishings.ts), its light is baked, under the shade.
        dl = desk["lamp"]
        hidden(15, EDGE).box(
            dl["x"] - 0.045, dl["x"] + 0.045, desk_top + dl["height"] - 0.16, desk_top + dl["height"] - 0.09, dl["z"] - 0.045, dl["z"] + 0.045
        )
        for screen in D["screens"]:
            sz = desk["backZ"] + 0.24
            surface("steel", 0.6).box(screen["x0"], screen["x1"], desk_top, desk_top + 0.34, sz, sz + 0.03, skip="-y")
            light("light_interior", 6).rect(
                "-z", sz - LIFT, screen["x0"] + 0.03, screen["x1"] - 0.03, desk_top + 0.04, desk_top + 0.31
            )

        # A telephone at the end of the desk, on the visitor's side: a low base and, lying
        # along one side of it, the handset with its two thicker ends. Of metal, like the
        # frames — it takes no light from the bake — with a line of the one colour on the base:
        # the thing on this desk that answers.
        phone = D.get("phone")
        if phone:
            px0, px1, pz0, pz1 = phone["x0"], phone["x1"], phone["z0"], phone["z1"]
            base_top = desk_top + 0.03
            body = Piece("metal")
            body.box(px0, px1, desk_top, base_top, pz0, pz1, skip="-y")
            hx0, hx1 = px0 + 0.02, px0 + 0.085
            body.box(hx0, hx1, base_top, base_top + 0.024, pz0 + 0.05, pz1 - 0.05, skip="-y")
            body.box(hx0 - 0.006, hx1 + 0.006, base_top, base_top + 0.042, pz0 - 0.015, pz0 + 0.055, skip="-y")
            body.box(hx0 - 0.006, hx1 + 0.006, base_top, base_top + 0.042, pz1 - 0.055, pz1 + 0.015, skip="-y")
            frames.append(body)
            light("light_window", 3).rect("+y", base_top + LIFT, px0 + 0.125, px1 - 0.03, pz1 - 0.05, pz1 - 0.038)

    # -- plaza furniture ----------------------------------------------------------------
    bench = L["benches"]
    half_len, half_wid = bench["length"] / 2, bench["width"] / 2
    for side in (-1, 1):
        for zc in bench["z"]:
            cx = side * bench["x"]
            surface("blackstone", 1.0).box(
                cx - half_wid, cx + half_wid, 0.08, bench["height"], zc - half_len, zc + half_len, skip="-y"
            )
            # Recessed plinth that glows: the stone appears to float.
            light("light_ground", 10).box(
                cx - half_wid + 0.08, cx + half_wid - 0.08, 0.0, 0.08, zc - half_len + 0.08, zc + half_len - 0.08,
                skip="+y -y",
            )

    axis = L["axisLights"]
    for side in (-1, 1):
        x = side * axis["x"]
        light("light_ground", 5).rect("+y", LIFT, x - 0.03, x + 0.03, axis["nearZ"], axis["farZ"])

    # -- the glass wall of the lobby, inside the arch --------------------------------------
    wall_glass = Piece("glass")
    wall_glass.poly([(li[0], H, 0.0), (-ph - shell, H, 0.0), (-ph - shell, at_x(li, apex_in, -ph - shell), 0.0)])
    wall_glass.poly([(ph + shell, H, 0.0), (ri[0], H, 0.0), (gable_r[0], ceiling, 0.0), (ph + shell, ceiling, 0.0)])
    wall_glass.poly([
        (-ph - shell, po["top"] + shell, 0.0),
        (ph + shell, po["top"] + shell, 0.0),
        (ph + shell, ceiling, 0.0),
        (gable_l[0], ceiling, 0.0),
        (-ph - shell, at_x(li, apex_in, -ph - shell), 0.0),
    ])
    glass.append(wall_glass)

    mullions = Piece("metal")
    x = -rw + 1.8
    while x < rw - 0.9:
        top = min(ceiling, at_x(li, apex_in, x) if x < apex_in[0] else at_x(apex_in, ri, x))
        bottom = po["top"] + shell if abs(x) < ph + shell + 0.05 else H
        if top - bottom > 0.9 and abs(abs(x) - (ph + shell)) > 0.2:
            mullions.box(x - 0.035, x + 0.035, bottom, top, -0.07, 0.07, skip="-y +y")
        x += 1.8
    transom = po["top"] + shell
    mullions.box(at_y(li, apex_in, transom) + 0.2, at_y(ri, apex_in, transom) - 0.2, transom - 0.04, transom + 0.04, -0.06, 0.06)
    frames.append(mullions)

    # -- the doors' own glazing and frame, at the far end of the vestibule ------------------
    door = L["doors"]
    head = H + door["height"]  # the top of the doorway
    # A beam across the doorway, anywhere between a visitor's eye and the monogram on the far
    # wall, lies across the monogram for somebody on the plaza — from further off it only
    # crosses it lower. So doors as tall as the vestibule have no beam and nothing over it: the
    # leaves, and the glass beside them, run up to the vestibule's ceiling. Lower doors keep a
    # head beam and a light over it.
    full_height = po["top"] - head < 0.3
    lite_top = po["top"] if full_height else head
    pane = Piece("glass")
    pane.rect("+z", glaze_z, -ph, -door["leafWidth"], H + 0.03, lite_top)
    pane.rect("+z", glaze_z, door["leafWidth"], ph, H + 0.03, lite_top)
    if not full_height:
        pane.rect("+z", glaze_z, -ph, ph, head + 0.12, po["top"])
    glass.append(pane)

    frame = Piece("metal")
    if not full_height:
        frame.box(-ph, ph, head, head + 0.12, glaze_z - 0.06, glaze_z + 0.10)
    frame.box(-ph, ph, H, H + 0.03, glaze_z - 0.04, glaze_z + 0.04, skip="-y")
    for side in (-1, 1):
        jamb0, jamb1 = sorted((side * door["leafWidth"], side * (door["leafWidth"] + 0.07)))
        frame.box(jamb0, jamb1, H + 0.03, lite_top, glaze_z - 0.05, glaze_z + 0.05, skip="-y +y")
        end0, end1 = sorted((side * ph, side * (ph - 0.07)))
        frame.box(end0, end1, H + 0.03, po["top"], glaze_z - 0.05, glaze_z + 0.05, skip="-y +y")
        mid = side * (door["leafWidth"] + ph) / 2
        frame.box(mid - 0.025, mid + 0.025, H + 0.03, lite_top, glaze_z - 0.04, glaze_z + 0.04, skip="-y +y")
        if not full_height:
            frame.box(jamb0, jamb1, head + 0.12, po["top"], glaze_z - 0.04, glaze_z + 0.04, skip="-y +y")
    frames.append(frame)

    return {"static": static, "lights": lights, "glass": glass, "frames": frames, "unseen": unseen, "spots": spots}


def door_pieces(L, side):
    """One sliding leaf (side -1 = left, +1 = right), in world coordinates."""
    H = L["podium"]["height"]
    door = L["doors"]
    z = door["z"]
    y0, y1 = H + 0.035, H + door["height"] - 0.02
    outer, inner = side * door["leafWidth"], side * 0.004
    x0, x1 = sorted((outer, inner))
    stile, rail_top, rail_bottom, thick = 0.06, 0.06, 0.14, 0.025
    # One stile, on the leaf's outer edge. Where the two leaves meet it is glass to glass: a
    # stile there would stand on the building's axis, in front of the monogram.
    g0, g1 = (x0 + stile, x1) if side < 0 else (x0, x1 - stile)
    abuts = "-x" if side < 0 else "+x"

    frame = Piece("metal")
    frame.box(*((x0, x0 + stile) if side < 0 else (x1 - stile, x1)), y0, y1, z - thick, z + thick)
    frame.box(g0, g1, y1 - rail_top, y1, z - thick, z + thick, skip=abuts)
    frame.box(g0, g1, y0, y0 + rail_bottom, z - thick, z + thick, skip=abuts)
    pane = Piece("glass")
    pane.rect("+z", z, g0, g1, y0 + rail_bottom, y1 - rail_top)
    origin = ((x0 + x1) / 2, H, z)
    return [frame, pane], origin


# ------------------------------------------------------------------------------ scene


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    world = bpy.data.worlds.new("night")
    background = world.node_tree.nodes.get("Background")
    background.inputs["Color"].default_value = (*SKY_COLOR, 1.0)
    background.inputs["Strength"].default_value = SKY_STRENGTH
    scene.world = world
    return scene


def add_camera(name, position, target, lens):
    data = bpy.data.cameras.new(name)
    data.lens = lens
    data.clip_start = 0.1
    data.clip_end = 1000
    camera = bpy.data.objects.new(name, data)
    bpy.context.scene.collection.objects.link(camera)
    camera.location = to_blender(position)
    direction = to_blender(target) - camera.location
    camera.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    return camera


def add_spot(name, position, target, watts, degrees, color, soft, radius):
    data = bpy.data.lights.new(name, "SPOT")
    data.energy = watts
    data.color = color
    data.spot_size = math.radians(degrees)
    data.spot_blend = soft
    data.shadow_soft_size = radius
    lamp = bpy.data.objects.new(name, data)
    bpy.context.scene.collection.objects.link(lamp)
    lamp.location = to_blender(position)
    lamp.rotation_euler = (to_blender(target) - lamp.location).to_track_quat("-Z", "Y").to_euler()
    return lamp


def render_previews(out_dir, exposure, only=()):
    """Quick Cycles stills of the bake scene: checks massing and light before the long bake."""
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 48
    scene.cycles.use_denoising = True
    scene.render.resolution_x = 960
    scene.render.resolution_y = 540
    scene.render.resolution_percentage = 100
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.exposure = exposure
    scene.render.image_settings.media_type = "IMAGE"
    scene.render.image_settings.file_format = "PNG"

    shots = [
        ("axis", (-2.5, 1.7, 50.0), (0.0, 11.5, 0.0), 22),
        ("corner", (-30.0, 2.4, 40.0), (0.0, 10.0, 0.0), 22),
        ("threshold", (1.2, 2.6, 13.5), (0.0, 5.4, -2.7), 22),
        ("lobby", (6.0, 2.6, -1.2), (-3.0, 4.5, -14.0), 18),
        ("lifts", (2.0, 2.6, -5.0), (14.4, 2.6, -8.5), 18),
        ("memorial", (-3.0, 2.6, -4.0), (-14.4, 3.6, -8.5), 18),
        ("arrival", (3.2, 2.5, -2.9), (-5.2, 2.7, -13.2), 21),
        ("pool", (-9.0, 1.7, 34.0), (-20.0, 6.0, 0.0), 22),
    ]
    for name, position, target, lens in shots:
        if only and name not in only:
            continue
        camera = add_camera(f"preview_{name}", position, target, lens)
        scene.camera = camera
        scene.render.filepath = os.path.join(out_dir, f"preview-{name}.png")
        started = time.time()
        bpy.ops.render.render(write_still=True)
        print(f"[preview] {name}: {time.time() - started:.1f}s")
        bpy.data.objects.remove(camera)


def main():
    args = parse_args()
    out_dir = os.path.abspath(args.out)
    os.makedirs(out_dir, exist_ok=True)
    with open(args.layout, encoding="utf-8") as handle:
        L = json.load(handle)

    reset_scene()
    pieces = design(L)

    # ---- bake scene -------------------------------------------------------------------
    surface_materials = {name: diffuse_material(name, color) for name, color in HERE.items()}
    static = assemble("HQ_Static", pieces["static"], lambda p: surface_materials[p.material])

    bake_emitters = {}

    def emitter_for(piece):
        key = (piece.material, piece.emit, piece.color)
        if key not in bake_emitters:
            bake_emitters[key] = emission_material(f"{piece.material}@{piece.emit}", piece.color, piece.emit)
        return bake_emitters[key]

    bake_lights = assemble("HQ_Lights_bake", pieces["lights"], emitter_for)

    bake_unseen = assemble("HQ_Unseen_bake", pieces["unseen"], emitter_for)
    lamps = [add_spot(f"lamp_{index}", **lamp) for index, lamp in enumerate(pieces["spots"])]

    # Things that cast shadows or bounce light but are not lightmapped themselves.
    occluder = diffuse_material("occluder_steel", ALBEDO["steel"])
    bake_frames = assemble("HQ_Frames_bake", pieces["frames"], lambda p: occluder)

    sign = L["sign"]
    depth, standoff = 0.06, 0.07
    sign_bottom = sign["centerY"] - sign["capHeight"] / 2
    letters, sign_width = text_mesh("HQ_Sign", sign["text"], FONT, sign["capHeight"], depth)
    wall_z = L["podium"]["frontZ"]  # the lettering stands on the wall at the edge of the terrace
    letters.location = to_blender((sign["left"], sign_bottom, wall_z + standoff + depth))
    letters.data.materials.append(occluder)

    # Halo: a letter-shaped light between the lettering and the wall. Bake only.
    halo, _ = text_mesh("HQ_Sign_halo", sign["text"], FONT, sign["capHeight"], 0.0)
    halo.location = to_blender((sign["left"], sign_bottom, wall_z + 0.045))
    halo_material = bpy.data.materials.new("halo")
    halo_tree = halo_material.node_tree
    halo_tree.nodes.clear()
    halo_out = halo_tree.nodes.new("ShaderNodeOutputMaterial")
    halo_emit = halo_tree.nodes.new("ShaderNodeEmission")
    halo_emit.inputs["Color"].default_value = (*NEUTRAL, 1.0)
    halo_emit.inputs["Strength"].default_value = 26.0
    halo_tree.links.new(halo_emit.outputs["Emission"], halo_out.inputs["Surface"])
    halo.data.materials.append(halo_material)

    counts = {
        "staticFaces": len(static.data.polygons),
        "lightFaces": len(bake_lights.data.polygons),
        "signFaces": len(letters.data.polygons),
        "signWidth": round(sign_width, 4),
    }
    print("[build]", json.dumps(counts))

    if args.preview:
        render_previews(out_dir, args.preview_exposure, tuple(name for name in args.shots.split(",") if name))

    report = {
        "blender": bpy.app.version_string,
        "counts": counts,
        "albedo": {name: list(color) for name, color in HERE.items()},
        "lightColor": {name: list(color) for name, color in LIGHT_COLOR.items()},
        # Lightmap value of a surface that sees the whole night sky and nothing else.
        "skyAmbient": SKY_STRENGTH * (0.2126 * SKY_COLOR[0] + 0.7152 * SKY_COLOR[1] + 0.0722 * SKY_COLOR[2]),
        "sign": {"left": sign["left"], "bottom": sign_bottom, "width": round(sign_width, 4)},
    }

    # ---- lightmap ---------------------------------------------------------------------
    lightmap.project_uvs(static)
    texels_per_metre = lightmap.pack_uvs(static, args.res, gap_px=8)
    print(f"[lightmap] {texels_per_metre:.2f} texels per metre at weight 1")
    report["lightmap"] = {"resolution": args.res, "samples": args.samples, "texelsPerMetre": texels_per_metre}

    if not args.skip_bake:
        raw_path = os.path.join(out_dir, "hq-exterior-lightmap.raw.npy")
        if args.reuse_bake:
            baked = np.load(raw_path)
            assert baked.shape[0] == args.res, "cached bake has a different resolution"
        else:
            baked = lightmap.bake(static, args.res, args.samples)
            np.save(raw_path, baked)
        baked, fireflies = lightmap.despeckle(baked)
        report["lightmap"]["firefliesRemoved"] = fireflies
        rgb, mask = lightmap.clean(baked, sigma=args.sigma, dilate_px=8)
        report["lightmap"]["stats"] = lightmap.stats(rgb, mask)
        report["lightmap"]["exr"] = lightmap.save_exr(rgb, os.path.join(out_dir, "hq-exterior-lightmap.exr"))
        small, small_mask = lightmap.halve(rgb, mask)
        # Re-run the padding on the half-size atlas: its gaps are half as wide.
        small_rgba = np.concatenate([small, small_mask[..., None]], axis=2)
        small, _ = lightmap.clean(small_rgba, sigma=0.0, dilate_px=4)
        report["lightmap"]["exr1k"] = lightmap.save_exr(small, os.path.join(out_dir, "hq-exterior-lightmap-1k.exr"))
        print("[lightmap]", json.dumps(report["lightmap"]))

    # ---- export scene -----------------------------------------------------------------
    for obj in (bake_lights, bake_unseen, bake_frames, halo, *lamps):
        bpy.data.objects.remove(obj)

    light_materials = {name: placeholder_material(name, color) for name, color in LIGHT_COLOR.items()}
    metal = placeholder_material("metal", (0.72, 0.56, 0.32), metallic=1.0, roughness=0.35)
    glass = placeholder_material("glass", (0.8, 0.85, 0.85), roughness=0.05, alpha=0.2)
    named = {"metal": metal, "glass": glass}

    exported = [static]
    exported.append(assemble("HQ_Lights", pieces["lights"], lambda p: light_materials[p.material]))
    exported.append(assemble("HQ_Glass", pieces["glass"], lambda p: named[p.material]))
    exported.append(assemble("HQ_Frames", pieces["frames"], lambda p: named[p.material]))
    letters.data.materials.clear()
    letters.data.materials.append(metal)
    exported.append(letters)
    for side, name in ((-1, "Door_L"), (1, "Door_R")):
        door, origin = door_pieces(L, side)
        exported.append(assemble(name, door, lambda p: named[p.material], origin=origin))

    bpy.ops.object.select_all(action="DESELECT")
    for obj in exported:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = static
    glb_path = os.path.join(out_dir, "hq-exterior.raw.glb")
    result = bpy.ops.export_scene.gltf(
        filepath=glb_path,
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_apply=False,
        export_texcoords=True,
        export_normals=True,
        export_tangents=False,
        export_materials="EXPORT",
        export_cameras=False,
        export_lights=False,
        export_animations=False,
        export_skins=False,
        export_morph=False,
        export_extras=False,
    )
    assert result == {"FINISHED"}, f"gltf export returned {result}"
    report["objects"] = {
        obj.name: {"faces": len(obj.data.polygons), "materials": [m.name for m in obj.data.materials]}
        for obj in exported
    }

    with open(os.path.join(out_dir, "hq-exterior.build.json"), "w", encoding="utf-8") as handle:
        json.dump(report, handle, indent=2)
    print("[done]", glb_path)


if __name__ == "__main__":
    main()
