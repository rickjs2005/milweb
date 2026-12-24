"""The Projects floor's stage and bench (22 Dec 2026, Rick's brief "Andar 01, Projetos v2").

One work at a time stands in the middle of the nave, facing the lifts: a panel the size of a wall in a dark
housing, and before it, waist high, a plinth of walnut the work's own scene stands on. In the bay by the
lifts, the bench where a work is taken apart. What changes from work to work is the runtime's; this is the
furniture, and the light on it. Measures are floors.json's (`show`).
"""

from studio import AMBER, LIFT, face, scaled, slab, slats

# What the panel throws into the room, whatever is on it.
PANEL_GLOW = (1.0, 0.74, 0.5)


def design_stage(SH, spec, Y, top, back, surface, light):
    PA, PL, BE, BO = SH["panel"], SH["plinth"], SH["bench"], SH["board"]
    z0, z1 = PA["z"] - PA["width"] / 2, PA["z"] + PA["width"] / 2
    y0, y1 = Y + PA["centre"] - PA["height"] / 2, Y + PA["centre"] + PA["height"] / 2
    x = PA["x"]
    wall = next(b for b in spec["blocks"] if b["id"] == "stage-wall")
    w0, w1, head = wall["z0"], wall["z1"], Y + wall["height"]

    # -- the housing: a dark wall of its own, a lip round the picture, a crown of light over it ------
    housing = surface("blackstone", 0.9)
    housing.box(wall["x0"], x - 0.05, Y, head, w0, w1)
    lip = surface("steel", 0.6)
    lip.box(x - 0.05, x + 0.05, y1 + 0.02, y1 + 0.09, z0 - 0.09, z1 + 0.09, skip="-x")
    for a, b in ((z0 - 0.09, z0 - 0.02), (z1 + 0.02, z1 + 0.09)):
        lip.box(x - 0.05, x + 0.05, Y + PL["height"], y1 + 0.02, a, b, skip="-x")
    light("light_window", 3).rect("+x", x - 0.05 + LIFT, z0 - 0.12, z1 + 0.12, y1 + 0.13, y1 + 0.145)
    light("light_interior", 16, PANEL_GLOW, unseen=True).rect("+x", x + 0.052, z0 + 0.1, z1 - 0.1, y0 + 0.2, y1 - 0.2)
    light("light_cove", 26).rect("+y", head + LIFT, wall["x0"] + 0.1, x - 0.12, w0 + 0.2, w1 - 0.2)

    # -- its back, towards the rest of the nave: walnut out of a line of the one colour ----------------
    sl = surface("wood", 0.3)
    count = int((w1 - w0 - 0.3) / 0.1)
    for index in range(count):
        at = w0 + 0.15 + index * 0.1
        sl.box(wall["x0"] - 0.06, wall["x0"], Y + 0.06, head - 0.12, at, at + 0.052, skip="+x -y")
    light("light_window", 3).rect("+y", Y + 0.02, wall["x0"] - 0.12, wall["x0"] - 0.09, w0 + 0.12, w1 - 0.12)
    light("light_window", 12, AMBER, unseen=True).rect("+y", Y + 0.022, wall["x0"] - 0.13, wall["x0"] - 0.075, w0 + 0.12, w1 - 0.12)

    # -- the plinth: a slab of dark stone on walnut that draws in to its foot, floating on a line of light
    p0, p1, height, foot = PL["x0"], PL["x1"], PL["height"], PL["foot"]
    cut = 0.42
    outline = [(p0, PL["z0"] + 0.1), (p1 - cut, PL["z0"]), (p1, PL["z0"] + cut * 1.6), (p1, PL["z1"] - cut * 1.6), (p1 - cut, PL["z1"]), (p0, PL["z1"] - 0.1)]
    slab(surface("blackstone", 1.1), outline, Y + height - 0.07, Y + height)
    under = [(px - (0.05 if px > p0 else 0.0), PL["z0"] + (pz - PL["z0"]) * 0.985 + 0.04) for px, pz in outline]
    drawn = [(p0 if px <= p0 + 1e-6 else px - foot, PA["z"] + (pz - PA["z"]) * 0.88) for px, pz in under]
    slab(surface("wood", 0.8), under, Y + 0.09, Y + height - 0.07, taper=drawn)
    line = light("light_ground", 14)
    line.rect("+y", Y + 0.03, p1 - foot - 0.02, p1 - foot + 0.02, PL["z0"] + 0.75, PL["z1"] - 0.75)
    # Along its front edge, a hair of the one colour: where the hand goes.
    light("light_window", 3).rect("+x", p1 + LIFT, PL["z0"] + cut * 1.6 + 0.1, PL["z1"] - cut * 1.6 - 0.1, Y + height - 0.05, Y + height - 0.04)
    # What lights what stands on it: a line overhead, before it, thrown down.
    light("light_interior", 90).rect("-y", top - LIFT, p1 + 0.35, p1 + 0.43, PL["z0"] + 0.5, PL["z1"] - 0.5)

    # -- the bench: the same stone and walnut, a line of light at the visitor's edge ---------------------
    b0, b1, c0, c1, tall = BE["x0"], BE["x1"], BE["z0"], BE["z1"], BE["height"]
    top_ = [(b0, c0), (b1, c0), (b1, c1 - 0.18), (b1 - 0.18, c1), (b0 + 0.18, c1), (b0, c1 - 0.18)]
    slab(surface("blackstone", 1.0), top_, Y + tall - 0.06, Y + tall)
    slab(surface("wood", 0.7), scaled(top_, 0.05, 0.05), Y + 0.1, Y + tall - 0.06, taper=scaled(top_, 0.28, 0.24))
    light("light_window", 3).rect("+z", c1 + LIFT, b0 + 0.3, b1 - 0.3, Y + tall - 0.045, Y + tall - 0.035)
    light("light_ground", 12).rect("+y", Y + 0.03, b0 + 0.35, b1 - 0.35, c1 - 0.26, c1 - 0.22)
    light("light_interior", 60).rect("-y", top - LIFT, b0 + 0.1, b1 - 0.1, c1 + 0.55, c1 + 0.62)
    # Behind it, a quiet wall: walnut between two dark fields, nothing to read.
    fx = surface("wood", 0.35)
    count = int((b1 - b0 + 1.6) / 0.1)
    for index in range(count):
        at = b0 - 0.8 + index * 0.1
        fx.box(at, at + 0.052, Y + 0.02, Y + 3.1, back + 0.012, back + 0.075, skip="-z -y")
    light("light_window", 3).rect("+y", Y + 0.03, b0 - 0.8, b1 + 0.8, back + 0.1, back + 0.125)
    light("light_window", 16, AMBER, unseen=True).rect("+y", Y + 0.032, b0 - 0.8, b1 + 0.8, back + 0.085, back + 0.145)

    # -- the archive's board, on the wall that faces the lifts: a dark field, washed from above ----------
    h0, h1 = BO["z"] - BO["width"] / 2, BO["z"] + BO["width"] / 2
    field = surface("blackstone", 0.8)
    field.box(BO["x"], BO["x"] + 0.05, Y + BO["centre"] - BO["height"] / 2, Y + BO["centre"] + BO["height"] / 2, h0, h1, skip="-x")
    light("light_interior", 40).rect("-y", top - LIFT, BO["x"] + 1.3, BO["x"] + 1.4, h0 + 0.2, h1 - 0.2)
