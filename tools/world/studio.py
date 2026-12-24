"""The media floor as a studio (22 Dec 2026): what build_floors.py builds for a floor with a `studio`.

Rick's brief for the room: a big screen at its end that has the hierarchy; the editing desk brought to
the middle, a little left of the screen's axis; on the floor to its right a strip that is a timeline,
from the way in to the foot of the screen; on the left wall the archive of films at reading height; on
the right, behind smoked glass, a small set to record in. Black, graphite, warm white and the one
orange: acoustic panels, walnut, light that comes from behind things.

Every measure a body or the runtime needs is in floors.json (`studio`); what is only seen is here.
What moves, or shows a film, is the runtime's: the strip's frames, the pictures on the archive and on
the monitor, the two chairs, the picture on the camera's little screen.
"""

import math

LIFT = 0.004
WALNUT = (0.155, 0.082, 0.043)
# The warm light a bright picture throws from the big screen into the room.
SCREEN_GLOW = (1.0, 0.66, 0.4)
# The signal's light as it reaches walnut: warmed, or a wall of it would be red.
AMBER = (1.0, 0.36, 0.1)


# ------------------------------------------------------------------ solids that are not boxes


def _sub(a, b):
    return (a[0] - b[0], a[1] - b[1], a[2] - b[2])


def _dot(a, b):
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]


def _cross(a, b):
    return (a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0])


def _unit(a):
    length = math.sqrt(_dot(a, a)) or 1.0
    return (a[0] / length, a[1] / length, a[2] / length)


def face(piece, points, away, weight=None):
    """A flat polygon turned to be seen from the side `away` points to."""
    normal = _cross(_sub(points[1], points[0]), _sub(points[2], points[0]))
    if len(points) == 4 and abs(_dot(_unit(normal), _sub(points[3], points[0]))) > 5e-5:
        # A side whose edges are not parallel is not flat: two triangles.
        face(piece, points[:3], away, weight)
        face(piece, [points[0], points[2], points[3]], away, weight)
        return
    piece.poly(points if _dot(normal, away) > 0 else list(reversed(points)), weight=weight)


def _basis(axis):
    helper = (0.0, 1.0, 0.0) if abs(axis[1]) < 0.9 else (1.0, 0.0, 0.0)
    across = _unit(_cross(helper, axis))
    return across, _cross(axis, across)


def drum(piece, a, b, r0, r1, sides=8, caps=(True, True), turn=0.5):
    """A drum (or a cone cut short) from a to b: r0 wide at a, r1 at b. Four sides make a strut."""
    axis = _unit(_sub(b, a))
    u, v = _basis(axis)

    def ring(centre, radius):
        out = []
        for index in range(sides):
            angle = (index + turn) * 2 * math.pi / sides
            c, s = math.cos(angle) * radius, math.sin(angle) * radius
            out.append(tuple(centre[k] + u[k] * c + v[k] * s for k in range(3)))
        return out

    low, high = ring(a, r0), ring(b, r1)
    middle = tuple((a[k] + b[k]) / 2 for k in range(3))
    for index in range(sides):
        after = (index + 1) % sides
        quad = [low[index], low[after], high[after], high[index]]
        centre = tuple(sum(p[k] for p in quad) / 4 for k in range(3))
        face(piece, quad, _sub(centre, middle))
    if caps[0]:
        face(piece, low, _sub(a, b))
    if caps[1]:
        face(piece, high, _sub(b, a))


def strut(piece, a, b, r):
    drum(piece, a, b, r, r, sides=4, caps=(False, False))


def slab(piece, outline, y0, y1, bottom=True, taper=None):
    """An outline on the plan, (x, z) points, made solid from y0 to y1; `taper`, the outline at its foot."""
    foot = taper or outline
    cx = sum(p[0] for p in outline) / len(outline)
    cz = sum(p[1] for p in outline) / len(outline)
    face(piece, [(x, y1, z) for x, z in outline], (0, 1, 0))
    if bottom:
        face(piece, [(x, y0, z) for x, z in foot], (0, -1, 0))
    for index in range(len(outline)):
        after = (index + 1) % len(outline)
        (ax, az), (bx, bz) = outline[index], outline[after]
        (fx, fz), (gx, gz) = foot[index], foot[after]
        face(piece, [(ax, y1, az), (bx, y1, bz), (gx, y0, gz), (fx, y0, fz)], ((ax + bx) / 2 - cx, 0, (az + bz) / 2 - cz))


def scaled(outline, dx, dz):
    """The outline drawn in towards its middle by dx and dz at its ends."""
    cx = (min(p[0] for p in outline) + max(p[0] for p in outline)) / 2
    cz = (min(p[1] for p in outline) + max(p[1] for p in outline)) / 2
    hx = (max(p[0] for p in outline) - min(p[0] for p in outline)) / 2
    hz = (max(p[1] for p in outline) - min(p[1] for p in outline)) / 2
    return [(cx + (x - cx) * (hx - dx) / hx, cz + (z - cz) * (hz - dz) / hz) for x, z in outline]


# ------------------------------------------------------------------ the room


def shell(ST, Y, top, w, e, back, front, surface, light):
    """Floor, ceiling and walls: the room, less the solid mass that closes it beyond the set."""
    SE = ST["set"]
    fill, sx0, sx1, sz = SE["fill"], SE["x0"], SE["x1"], SE["z"]
    low = Y + SE["height"]
    floor = surface("terrace", 0.85)
    floor.rect("+y", Y, w, e, fill, front)
    floor.rect("+y", Y, sx0, e, back, fill)
    ceiling = surface("felt", 0.3)
    ceiling.rect("-y", top, w, e, sz, front)
    ceiling.rect("-y", top, sx1, e, back, sz)
    ceiling.rect("-y", low, sx0, sx1, back, sz)
    walls = surface("blackstone", 0.55)
    walls.rect("+x", w, fill, front, Y, top)
    walls.rect("+z", back, sx1, e, Y, top)
    walls.rect("-z", front, w, e, Y, top)
    felt = surface("felt", 0.5)
    felt.rect("+z", back, sx0, sx1, Y, low)
    felt.rect("+z", fill, w, sx0, Y, top)
    felt.rect("-x", sx0, fill, sz, Y, top)
    # The set's own lintel, over its glass, up to the room's ceiling.
    lintel = surface("felt", 0.45)
    lintel.rect("+z", sz, sx0, sx1, low, top)
    lintel.rect("+x", sx1, back, sz, low, top)
    return walls


def panels(surface, wall, face_, a0, a1, y0, y1, width=1.18, gap=0.05, proud=0.07):
    """Acoustic panels along a wall: upright, a hair apart, standing off it."""
    count = max(1, round((a1 - a0 + gap) / (width + gap)))
    step = (a1 - a0 + gap) / count
    sign = 1 if face_[0] == "+" else -1
    out = wall + sign * proud
    lo, hi = sorted((wall, out))
    for index in range(count):
        p0 = a0 + index * step
        p1 = p0 + step - gap
        piece = surface("felt", 0.4)
        if face_[1] == "z":
            piece.box(p0, p1, y0, y1, lo, hi, skip="-z" if sign > 0 else "+z")
        else:
            piece.box(lo, hi, y0, y1, p0, p1, skip="-x" if sign > 0 else "+x")


def slats(surface, light, wall, z0, z1, y0, y1, glow, pitch=0.1, wide=0.052, deep=0.075, face_="+x", back_=True):
    """Walnut slats standing on a wall that looks along +x, lit from the floor by a hidden line of the one colour."""
    if back_:
        surface("blackstone", 0.35).rect(face_, wall + 0.012, z0, z1, y0, y1)
    count = int((z1 - z0 + pitch - wide) / pitch)
    first = z0 + ((z1 - z0) - ((count - 1) * pitch + wide)) / 2
    for index in range(count):
        at = first + index * pitch
        surface("wood", 0.32).box(wall + 0.012, wall + deep, y0, y1, at, at + wide, skip="-x -y")
    if glow:
        light("light_window", 3).rect("+y", y0 + 0.012, wall + deep + 0.025, wall + deep + 0.05, z0 + 0.03, z1 - 0.03)
        light("light_window", glow, AMBER, unseen=True).rect("+y", y0 + 0.014, wall + deep + 0.01, wall + deep + 0.07, z0 + 0.03, z1 - 0.03)


def design_studio(ST, spec, Y, top, w, e, back, front, surface, light, Piece, glass, frames):
    walls_dark = "blackstone"
    BS = spec["bigScreen"]
    SE, AR, DE, SP = ST["set"], ST["archive"], ST["desk"], ST["strip"]

    # -- overhead: acoustic baffles running to the screen, lines of warm white under some ------------
    drop = 0.55
    for index, z in enumerate((-1.3, -3.1, -4.9, -6.7, -8.5, -10.3, -12.1)):
        surface("felt", 0.28).box(w + 0.9, e - 1.5, top - drop, top, z - 0.21, z + 0.21, skip="+y")
        if index in (1, 3, 5):
            light("light_interior", ST["general"]).rect("-y", top - drop - LIFT, w + 2.4, e - 2.6, z - 0.028, z + 0.028)

    # -- the end wall: the big screen in its black frame, walnut on either side of it ----------------
    half = BS["width"] / 2 + 0.14
    s0, s1 = BS["z"] - half, BS["z"] + half
    sy0, sy1 = Y + BS["centre"] - BS["height"] / 2 - 0.14, Y + BS["centre"] + BS["height"] / 2 + 0.14
    frame = surface("blackstone", 0.5)
    frame.box(w, w + 0.18, sy0, sy1, s0, s1, skip="-x")
    # What a bright picture throws into the room: covered by the picture itself.
    light("light_interior", ST["glow"], SCREEN_GLOW, unseen=True).rect(
        "+x", w + 0.18 + LIFT, BS["z"] - BS["width"] / 2 + 0.05, BS["z"] + BS["width"] / 2 - 0.05, sy0 + 0.2, sy1 - 0.2
    )
    wood_top = top - drop - 0.12
    right0, right1 = SE["fill"] + 0.02, s0 - 0.06
    left0, left1 = s1 + 0.06, s1 + 0.06 + 1.35
    slats(surface, light, w, right0, right1, Y + 0.02, wood_top, ST["wash"])
    slats(surface, light, w, left0, left1, Y + 0.02, wood_top, ST["wash"])
    edge = light("light_window", 5)
    for z in (right1 - 0.02, left0 + 0.02, left1 + 0.05):
        edge.rect("+x", w + 0.09, z - 0.014, z + 0.014, Y + 0.1, wood_top)
    # Each of those lines lights the walnut beside it: thrown along the wall, from behind the line.
    for z, away in ((right1 - 0.035, "-z"), (left0 + 0.035, "+z"), (left1 + 0.03, "-z")):
        light("light_window", ST["graze"], AMBER, unseen=True).rect(away, z, w + 0.09, w + 0.2, Y + 0.1, wood_top)
    light("light_window", ST["graze"], AMBER, unseen=True).rect("+z", left1 + 0.07, w + 0.075, w + 0.2, Y + 0.3, wood_top)
    panels(surface, w, "+x", left1 + 0.12, front - 0.1, Y + 0.3, wood_top)

    # -- the strip: two lines of light along it, as far as the screen; between them is the runtime's -
    hz = SP["width"] / 2
    for z in (SP["z"] - hz, SP["z"] + hz):
        light("light_line", 3.4).rect("+y", Y + LIFT, w + 0.45, SP["x0"] + SP["lead"], z - 0.012, z + 0.012)

    # -- the left wall: the archive. A dark field under a header that washes it, its pictures (the
    #    runtime's) between two lines of the one colour; acoustic panels on either side of it. -------
    ax0, ax1 = AR["x0"], AR["x1"]
    field = surface(walls_dark, 0.7)
    field.box(ax0, ax1, Y + AR["y0"], Y + AR["y1"], front - 0.04, front, skip="+z")
    header = surface("steel", 0.5)
    header.box(ax0 - 0.05, ax1 + 0.05, Y + AR["y1"], Y + AR["y1"] + 0.13, front - 0.34, front, skip="+z")
    light("light_interior", ST["archive_lamp"]).rect("-y", Y + AR["y1"] - LIFT, ax0 + 0.15, ax1 - 0.15, front - 0.29, front - 0.24)
    lines = light("light_window", 3)
    for y in (AR["line_top"], AR["line_foot"]):
        lines.rect("-z", front - 0.04 - LIFT, ax0 + 0.2, ax1 - 0.2, Y + y - 0.009, Y + y + 0.009)
    for x in (ax0 - 0.09, ax1 + 0.09):
        light("light_window", 2.4).rect("-z", front - 0.05, x - 0.012, x + 0.012, Y + 0.3, wood_top)
    panels(surface, front, "-z", ax1 + 0.16, e - 0.75, Y + 0.3, wood_top)
    panels(surface, front, "-z", w + 0.15, ax0 - 0.16, Y + 0.3, wood_top)

    # -- the right wall by the way in: panels, and the board of the skill's place ---------------------
    panels(surface, back, "+z", SE["x1"] + 0.18, e - 0.75, Y + 0.3, wood_top)
    SK = ST["skill"]
    board = surface(walls_dark, 0.6)
    board.box(SK["x0"], SK["x1"], Y + SK["y0"], Y + SK["y1"], back + 0.07, back + 0.11, skip="-z")
    header = surface("steel", 0.4)
    header.box(SK["x0"] - 0.05, SK["x1"] + 0.05, Y + SK["y1"], Y + SK["y1"] + 0.1, back, back + 0.36, skip="-z")
    # Over the way to it, a line in the ceiling: the corner by the lifts is not left dark.
    light("light_interior", ST["general"]).rect("-y", top - LIFT, SE["x1"] + 0.6, e - 1.6, SE["z"] - 0.9, SE["z"] - 0.84)
    light("light_interior", 24).rect("-y", Y + SK["y1"] - LIFT, SK["x0"] + 0.15, SK["x1"] - 0.15, back + 0.27, back + 0.31)

    # -- behind the tops of both walls' panels, light thrown up at the baffles: the room's warmth ------
    up = light("light_cove", ST["cove"])
    for a, b in ((ax1 + 0.3, e - 0.9), (w + 0.3, ax0 - 0.3)):
        up.rect("+y", wood_top + LIFT, a, b, front - 0.055, front - 0.015)
    up.rect("+y", wood_top + LIFT, SE["x1"] + 0.3, e - 0.9, back + 0.015, back + 0.055)
    up.rect("+y", Y + AR["y1"] + 0.13 + LIFT, ax0 + 0.2, ax1 - 0.2, front - 0.2, front - 0.12)

    # -- and along their feet, a line set back in the skirting: the walls come up out of warm light -----
    foot = light("light_ground", ST["foot"])
    for a, b in ((ax1 + 0.2, e - 0.8), (w + 0.2, ax0 - 0.2)):
        foot.rect("+y", Y + 0.03, a, b, front - 0.13, front - 0.095)
    foot.rect("+y", Y + 0.03, SE["x1"] + 0.2, e - 0.8, back + 0.095, back + 0.13)
    foot.rect("+y", Y + 0.03, w + 0.3, SE["x0"] - 0.1, SE["fill"] + 0.03, SE["fill"] + 0.065)

    desk(DE, Y, surface, light)
    recording_set(SE, Y, back, surface, light, Piece, glass, frames)


# ------------------------------------------------------------------ the editing desk


def desk(DE, Y, surface, light):
    x0, x1, z0, z1, h = DE["x0"], DE["x1"], DE["z0"], DE["z1"], Y + DE["height"]
    c = DE["chamfer"]
    # Seen from above: its corners cut, more on the screen's side than on the editors'.
    outline = [(x1, z0 + 0.32), (x1, z1 - 0.32), (x1 - 0.32, z1), (x0 + c, z1), (x0, z1 - c), (x0, z0 + c), (x0 + c, z0), (x1 - 0.32, z0)]
    slab(surface("wood", 1.5), outline, h - 0.055, h)
    # Its body: graphite, set back under the top and drawn in to its foot, open where the editors sit.
    body = [(x1 - 0.5, z0 + 0.2), (x1 - 0.5, z1 - 0.2), (x0 + c * 0.9, z1 - 0.12), (x0 + 0.1, z1 - c), (x0 + 0.1, z0 + c), (x0 + c * 0.9, z0 + 0.12)]
    slab(surface("steel", 0.7), body, Y, h - 0.055, bottom=False, taper=scaled(body, 0.1, 0.3))
    # The two ends come forward to the editors' side as legs.
    for za, zb in ((z0 + 0.14, z0 + 0.3), (z1 - 0.3, z1 - 0.14)):
        surface("steel", 0.6).box(x1 - 0.5, x1 - 0.12, Y, h - 0.055, za, zb, skip="-y +y -x")
    # The one colour: a line under the top all along the editors' side, and one down each end.
    line = light("light_window", 7)
    line.rect("-y", h - 0.055 - LIFT, x1 - 0.1, x1 - 0.075, z0 + 0.4, z1 - 0.4)
    line.rect("-z", z0 + 0.14 - LIFT, x1 - 0.32, x1 - 0.3, Y + 0.02, h - 0.06)
    line.rect("+z", z1 - 0.14 + LIFT, x1 - 0.32, x1 - 0.3, Y + 0.02, h - 0.06)
    line.rect("+x", x1 - 0.12 + LIFT, z0 + 0.2, z0 + 0.222, Y + 0.02, h - 0.06)
    line.rect("+x", x1 - 0.12 + LIFT, z1 - 0.222, z1 - 0.2, Y + 0.02, h - 0.06)

    mid = DE["monitor"]["z"]
    # The monitor's foot (the monitor is a prop of the plan: it has a lit face).
    surface("steel", 0.4).box(x0 + 0.22, x0 + 0.5, h, h + 0.014, mid - 0.2, mid + 0.2, skip="-y")
    surface("steel", 0.4).box(x0 + 0.26, x0 + 0.31, h + 0.014, h + 0.2, mid - 0.045, mid + 0.045, skip="-y")
    # Two reference speakers, turned a little in: a cone and a dome each.
    for side in (-1, 1):
        sz = mid + side * 1.12
        sx = x0 + 0.36
        surface("felt", 0.9).box(sx - 0.11, sx + 0.11, h, h + 0.4, sz - 0.12, sz + 0.12, skip="-y")
        drum(surface("steel", 0.6), (sx + 0.11, h + 0.145, sz), (sx + 0.125, h + 0.145, sz), 0.092, 0.084, 12, (False, True))
        drum(surface("rug", 0.35), (sx + 0.125, h + 0.145, sz), (sx + 0.128, h + 0.145, sz), 0.03, 0.026, 10, (False, True))
        drum(surface("steel", 0.6), (sx + 0.11, h + 0.31, sz), (sx + 0.122, h + 0.31, sz), 0.042, 0.036, 10, (False, True))
    # The keyboard, before the first chair: a graphite slab and its rows of keys.
    kz = DE["keyboard"]
    surface("steel", 0.6).box(x1 - 0.42, x1 - 0.24, h, h + 0.018, kz - 0.23, kz + 0.23, skip="-y")
    keys = surface("rug", 0.25)
    for row in range(4):
        kx = x1 - 0.405 + row * 0.041
        for col in range(13):
            a = kz - 0.215 + col * 0.0333
            keys.rect("+y", h + 0.02, kx, kx + 0.033, a, a + 0.027)
    # The jog wheel: a drum of steel on a dark foot.
    jz = DE["wheel"]
    drum(surface("felt", 0.6), (x1 - 0.33, h, jz), (x1 - 0.33, h + 0.035, jz), 0.085, 0.078, 12, (False, True))
    drum(surface("steel", 0.9), (x1 - 0.33, h + 0.035, jz), (x1 - 0.33, h + 0.06, jz), 0.062, 0.056, 14, (False, True))
    # The colourist's desk: a wedge with three balls, a line of the one colour at its foot.
    pz = DE["panel"]
    slope = [(x1 - 0.2, h + 0.03), (x1 - 0.5, h + 0.075)]
    wedge = surface("felt", 0.9)
    a, b = pz - 0.3, pz + 0.3
    face(wedge, [(slope[0][0], slope[0][1], a), (slope[0][0], slope[0][1], b), (slope[1][0], slope[1][1], b), (slope[1][0], slope[1][1], a)], (0.15, 1, 0))
    face(wedge, [(slope[0][0], h, a), (slope[0][0], h, b), (slope[0][0], slope[0][1], b), (slope[0][0], slope[0][1], a)], (1, 0, 0))
    face(wedge, [(slope[1][0], h, a), (slope[1][0], h, b), (slope[1][0], slope[1][1], b), (slope[1][0], slope[1][1], a)], (-1, 0, 0))
    for z, away in ((a, -1), (b, 1)):
        face(wedge, [(slope[0][0], h, z), (slope[0][0], slope[0][1], z), (slope[1][0], slope[1][1], z), (slope[1][0], h, z)], (0, 0, away))
    for index in range(3):
        cz = pz - 0.18 + index * 0.18
        cy = h + 0.052
        drum(surface("rug", 0.6), (x1 - 0.35, cy, cz), (x1 - 0.348, cy + 0.012, cz), 0.066, 0.062, 14, (False, True))
        drum(surface("blackstone", 0.6), (x1 - 0.348, cy + 0.012, cz), (x1 - 0.346, cy + 0.03, cz), 0.044, 0.03, 12, (False, True))
    light("light_window", 3).rect("+x", x1 - 0.2 + LIFT, a + 0.02, b - 0.02, h + 0.008, h + 0.014)
    # The orange button, by the second chair: what is used here.
    bz = DE["button"]
    base = surface("felt", 0.8)
    base.box(x1 - 0.4, x1 - 0.24, h, h + 0.05, bz - 0.085, bz + 0.085, skip="-y")
    light("light_window", 9).rect("+y", h + 0.05 + LIFT, x1 - 0.375, x1 - 0.265, bz - 0.06, bz + 0.06)
    # A task lamp at the other end: a foot, a post, an arm, a bar of warm light over the wood; and a mug.
    lz = z1 - 0.42
    lx = x0 + 0.5
    surface("steel", 0.4).box(lx - 0.08, lx + 0.08, h, h + 0.014, lz - 0.08, lz + 0.08, skip="-y")
    strut(surface("steel", 0.4), (lx, h + 0.014, lz), (lx, h + 0.52, lz), 0.011)
    surface("steel", 0.5).box(lx - 0.02, lx + 0.5, h + 0.52, h + 0.542, lz - 0.026, lz + 0.026)
    light("light_interior", 60).rect("-y", h + 0.52 - LIFT, lx + 0.04, lx + 0.48, lz - 0.016, lz + 0.016)
    drum(surface("steel", 0.7), (x1 - 0.42, h, z1 - 0.5), (x1 - 0.42, h + 0.095, z1 - 0.5), 0.04, 0.042, 10, (False, True))


# ------------------------------------------------------------------ the set


def recording_set(SE, Y, back, surface, light, Piece, glass, frames):
    x0, x1, z, h = SE["x0"], SE["x1"], SE["z"], Y + SE["height"]
    d0, d1 = SE["door"]
    # The glass, smoked by the runtime, in a dark frame: along the room, and round its near end to the way in.
    pane = Piece("glass")
    pane.rect("+z", z, x0, x1, Y, h)
    pane.rect("+x", x1, back, d0, Y, h)
    glass.append(pane)
    bars = Piece("metal")
    count = 6
    for index in range(count + 1):
        x = x0 + (x1 - x0) * index / count
        bars.box(max(x0, x - 0.03), min(x1 + 0.03, x + 0.03), Y, h, z - 0.045, z + 0.045, skip="-y +y")
    bars.box(x0, x1, Y, Y + 0.07, z - 0.045, z + 0.045, skip="-y")
    bars.box(x0, x1, h - 0.07, h, z - 0.045, z + 0.045, skip="+y")
    for zz in (back + 0.03, d0):
        bars.box(x1 - 0.045, x1 + 0.045, Y, h, zz - 0.03, zz + 0.03, skip="-y +y")
    bars.box(x1 - 0.045, x1 + 0.045, Y, Y + 0.07, back, d0, skip="-y")
    frames.append(bars)
    # A line of the one colour along the lintel, where the glass ends.
    over = light("light_window", 3)
    over.rect("+z", z + LIFT + 0.002, x0, x1, h + 0.05, h + 0.075)
    over.rect("+x", x1 + LIFT + 0.002, back, z, h + 0.05, h + 0.075)

    # The backdrop: walnut boards above, slats below, warm light down it from the ceiling.
    split = Y + 2.05
    surface("wood", 0.8).rect("+x", x0 + 0.02, back, z - 0.05, split, h)
    slats(surface, light, x0, back + 0.04, z - 0.09, Y + 0.02, split - 0.03, SE["wash"], pitch=0.09, wide=0.05, deep=0.07)
    light("light_window", 4).rect("+x", x0 + 0.06, back + 0.05, z - 0.1, split - 0.018, split + 0.002)
    light("light_cove", SE["cove"]).rect("-y", h - LIFT, x0 + 0.16, x0 + 0.22, back + 0.1, z - 0.15)
    light("light_interior", SE["down"]).rect("-y", h - LIFT, x0 + 1.4, x1 - 0.8, (back + z) / 2 - 0.03, (back + z) / 2 + 0.03)

    # The mark: a round rug, and on it a stool of walnut on four steel legs.
    sx, sz = SE["stool"]["x"], SE["stool"]["z"]
    seat = Y + SE["stool"]["height"]
    rug = surface("plaster", 0.9)
    ring = [(sx + math.cos(a * math.pi / 14) * 1.45, sz + math.sin(a * math.pi / 14) * 1.45) for a in range(28)]
    face(rug, [(x, Y + 0.012, zz) for x, zz in ring], (0, 1, 0))
    drum(surface("wood", 1.4), (sx, seat - 0.05, sz), (sx, seat, sz), 0.175, 0.185, 12)
    legs = surface("wood", 0.5)
    for ax, az in ((1, 1), (1, -1), (-1, 1), (-1, -1)):
        strut(legs, (sx + ax * 0.1, seat - 0.05, sz + az * 0.1), (sx + ax * 0.19, Y + 0.012, sz + az * 0.19), 0.017)
    rail = surface("steel", 0.4)
    for k in range(10):
        a0, a1 = k * math.pi / 5, (k + 1) * math.pi / 5
        strut(rail, (sx + math.cos(a0) * 0.2, Y + 0.26, sz + math.sin(a0) * 0.2), (sx + math.cos(a1) * 0.2, Y + 0.26, sz + math.sin(a1) * 0.2), 0.008)

    camera(SE["camera"], Y, surface, light)
    softbox(SE["softbox"], (sx, Y + 1.25, sz), Y, surface, light)
    boom(SE["mic"], (sx, seat, sz), Y, surface, light)


def camera(CA, Y, surface, light):
    """A camera on its tripod, looking down the set (-x): a body, a lens, a hood, a grip; its light is on."""
    x, y, z = CA["x"], Y + CA["y"], CA["z"]
    dark, grey = surface("felt", 0.8), surface("steel", 0.7)
    # Tripod: three legs from a crown, a column, a head and its handle.
    crown = y - 0.3
    for angle in (0.3, 2.4, 4.5):
        foot = (x + 0.1 + math.cos(angle) * 0.42, Y, z + math.sin(angle) * 0.42)
        knee = (x + 0.1 + math.cos(angle) * 0.24, Y + (crown - Y) * 0.46, z + math.sin(angle) * 0.24)
        strut(grey, (x + 0.1 + math.cos(angle) * 0.05, crown, z + math.sin(angle) * 0.05), knee, 0.024)
        strut(dark, knee, foot, 0.016)
    drum(dark, (x + 0.1, crown - 0.05, z), (x + 0.1, crown + 0.06, z), 0.065, 0.06, 8)
    drum(grey, (x + 0.1, crown + 0.06, z), (x + 0.1, y - 0.115, z), 0.05, 0.05, 8)
    strut(dark, (x + 0.12, crown + 0.1, z), (x + 0.52, crown - 0.07, z + 0.14), 0.014)
    light("light_window", 2).box(x + 0.045, x + 0.155, crown + 0.105, crown + 0.118, z - 0.056, z + 0.056, skip="-y")
    # The body, its hump, its grip; the lens and its hood; the little screen's frame behind (its picture is the runtime's).
    dark.box(x - 0.06, x + 0.12, y - 0.1, y + 0.07, z - 0.13, z + 0.13)
    dark.box(x - 0.04, x + 0.1, y + 0.07, y + 0.125, z - 0.05, z + 0.05, skip="-y")
    grey.box(x - 0.07, x + 0.06, y - 0.09, y + 0.05, z + 0.13, z + 0.17)
    drum(grey, (x - 0.06, y - 0.01, z), (x - 0.19, y - 0.01, z), 0.068, 0.072, 12, (False, False))
    drum(dark, (x - 0.19, y - 0.01, z), (x - 0.27, y - 0.01, z), 0.074, 0.088, 12, (False, False))
    drum(surface("blackstone", 0.5), (x - 0.2, y - 0.01, z), (x - 0.21, y - 0.01, z), 0.07, 0.07, 12, (False, True))
    drum(light("light_window", 2.5), (x - 0.118, y - 0.01, z), (x - 0.13, y - 0.01, z), 0.0735, 0.0735, 12, (False, False))
    grey.box(x + 0.12, x + 0.135, y - 0.09, y + 0.06, z - 0.13, z + 0.1)
    # Recording: the light on its top.
    light("light_window", 8).box(x + 0.0, x + 0.06, y + 0.125, y + 0.145, z - 0.028, z + 0.028, skip="-y")


def softbox(SO, at, Y, surface, light):
    """An eight-sided softbox on its stand, turned to the mark: a dark shell, a warm white face, a grid over it."""
    c = (SO["x"], Y + SO["y"], SO["z"])
    f = _unit(_sub(at, c))
    r = _unit(_cross((0.0, 1.0, 0.0), f))
    u = _cross(f, r)

    def point(a, b, d):
        return tuple(c[k] + r[k] * a + u[k] * b + f[k] * d for k in range(3))

    def ring(radius, depth):
        return [point(math.cos((k + 0.5) * math.pi / 4) * radius, math.sin((k + 0.5) * math.pi / 4) * radius, depth) for k in range(8)]

    front, rear = ring(0.5, 0.0), ring(0.12, -0.4)
    shell_ = surface("felt", 0.5)
    for k in range(8):
        quad = [front[k], front[(k + 1) % 8], rear[(k + 1) % 8], rear[k]]
        centre = tuple(sum(p[i] for p in quad) / 4 for i in range(3))
        face(shell_, quad, _sub(centre, point(0, 0, -0.2)))
    face(shell_, rear, tuple(-k for k in f))
    face(light("light_interior", SO["strength"]), ring(0.47, -0.012), f)
    # The rim round its face, and the grid: strips of cloth across it.
    rim_in, rim_out = ring(0.47, 0.002), front
    rim = surface("felt", 0.4)
    for k in range(8):
        face(rim, [rim_out[k], rim_out[(k + 1) % 8], rim_in[(k + 1) % 8], rim_in[k]], f)
    grid = surface("felt", 0.2)
    for k in range(-3, 4):
        a = k * 0.115
        reach = 0.44 if abs(k) < 2 else 0.44 - (abs(k) - 1) * 0.105
        face(grid, [point(a - 0.004, -reach, 0.004), point(a + 0.004, -reach, 0.004), point(a + 0.004, reach, 0.004), point(a - 0.004, reach, 0.004)], f)
        face(grid, [point(-reach, a - 0.004, 0.006), point(reach, a - 0.004, 0.006), point(reach, a + 0.004, 0.006), point(-reach, a + 0.004, 0.006)], f)
    # Its stand: a head behind it, a post, three feet.
    post = point(0, 0, -0.34)
    metal = surface("steel", 0.4)
    drum(metal, point(0, 0, -0.4), point(0, 0, -0.52), 0.07, 0.06, 8)
    strut(metal, (post[0], c[1] - 0.05, post[2]), (post[0], Y + 0.3, post[2]), 0.014)
    for angle in (0.4, 2.5, 4.6):
        strut(metal, (post[0], Y + 0.42, post[2]), (post[0] + math.cos(angle) * 0.38, Y, post[2] + math.sin(angle) * 0.38), 0.011)
    light("light_window", 2).box(post[0] - 0.02, post[0] + 0.02, Y + 1.2, Y + 1.225, post[2] - 0.02, post[2] + 0.02)


def boom(MI, seat, Y, surface, light):
    """A microphone on a boom: a stand, an arm out over the mark, the microphone hung from its end."""
    x, z = MI["x"], MI["z"]
    metal, dark = surface("steel", 0.4), surface("felt", 0.7)
    head = Y + MI["y"]
    strut(metal, (x, Y + 0.12, z), (x, head, z), 0.014)
    for angle in (0.2, 2.3, 4.4):
        strut(metal, (x, Y + 0.14, z), (x + math.cos(angle) * 0.36, Y, z + math.sin(angle) * 0.36), 0.012)
    end = (seat[0] + MI["over"], Y + MI["tip"], seat[2] - 0.18)
    back_ = tuple(x_ + (h_ - e_) * 0.28 for x_, h_, e_ in zip((x, head, z), (x, head, z), end))
    strut(metal, back_, end, 0.011)
    drum(dark, (x, head - 0.035, z), (x, head + 0.035, z), 0.04, 0.04, 8)
    drum(light("light_window", 2), (x, head + 0.036, z), (x, head + 0.05, z), 0.041, 0.041, 8, (False, True))
    low = (end[0], end[1] - 0.34, end[2] + 0.05)
    strut(metal, end, (end[0], end[1] - 0.12, end[2] + 0.02), 0.009)
    drum(dark, (end[0], end[1] - 0.11, end[2] + 0.02), low, 0.036, 0.034, 10)
