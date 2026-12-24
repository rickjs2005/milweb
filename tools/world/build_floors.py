"""Builds the floors the lifts go to: one room each, with its baked lighting and its own GLB.

Run through `npm run floors:build` (tools/world/build-floors.mjs finds Blender and passes the paths):

    blender -b --factory-startup -P build_floors.py -- --layout <hq-layout.json> --floors <floors.json>
        --out <dir> [--only projects,lab] [--res 1024] [--samples 192] [--preview] [--skip-bake]

Outputs, all inside --out, one set per floor: floor-<id>.raw.glb, floor-<id>-lightmap.exr
(+ -half.exr), floor-<id>.build.json and, with --preview, preview-floor-<id>-*.png.

A floor is the lobby's footprint again, sixty metres up and more, with the two lifts where the
lobby has them. What hangs on its walls is the runtime's business: here there is only the room,
the dark panels the screens sit on, the furniture and the light.
"""

import argparse
import json
import os
import random
import sys
import time

import bpy
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

import build_exterior as hq  # noqa: E402  (the palette and the scene set-up are the building's)
import lightmap  # noqa: E402
import studio  # noqa: E402  (the media floor's room: what floors.json calls `studio`)
import stage  # noqa: E402  (the Projects floor's stage and bench: what floors.json calls `show`)
from kit import Piece, assemble, diffuse_material, emission_material, placeholder_material  # noqa: E402

ALBEDO, LIGHT_COLOR, LIFT = hq.ALBEDO, hq.LIGHT_COLOR, hq.LIFT

# Strength of the line of light in the ceiling that washes one screen's panel.
WASH = 62
# A research lab's station: the lamp under its header, the line of the one colour down each fin,
# and how deep a fin stands out of the wall.
STATION_LAMP = 14
STATION_LINE = 2.4
STATION_FIN = 0.45


def parse_args():
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    parser = argparse.ArgumentParser()
    parser.add_argument("--layout", required=True)
    parser.add_argument("--floors", required=True)
    parser.add_argument("--out", required=True)
    parser.add_argument("--only", default="")
    parser.add_argument("--res", type=int, default=1024)
    parser.add_argument("--samples", type=int, default=192)
    parser.add_argument("--sigma", type=float, default=1.1)
    parser.add_argument("--preview", action="store_true")
    parser.add_argument("--preview-exposure", type=float, default=0.5)
    parser.add_argument("--skip-bake", action="store_true")
    return parser.parse_args(argv)


def proud_panel(piece, face, at, a0, a1, y0, y1, proud, edge=0.4):
    """A panel standing `proud` of a wall. `at` is the wall's plane; (a0, a1) run along it."""
    sign = 1 if face[0] == "+" else -1
    out = at + sign * proud
    lo, hi = sorted((at, out))
    if face[1] == "z":
        piece.rect(face, out, a0, a1, y0, y1)
        piece.rect("-x", a0, lo, hi, y0, y1, weight=edge)
        piece.rect("+x", a1, lo, hi, y0, y1, weight=edge)
        piece.rect("+y", y1, a0, a1, lo, hi, weight=edge)
        piece.rect("-y", y0, a0, a1, lo, hi, weight=edge)
    else:
        piece.rect(face, out, a0, a1, y0, y1)
        piece.rect("-z", a0, lo, hi, y0, y1, weight=edge)
        piece.rect("+z", a1, lo, hi, y0, y1, weight=edge)
        piece.rect("+y", y1, lo, hi, a0, a1, weight=edge)
        piece.rect("-y", y0, lo, hi, a0, a1, weight=edge)


def design_floor(L, F, spec):
    """Returns the pieces of one floor, grouped by what happens to them."""
    static, lights, glass, frames = [], [], [], []
    # A floor's screens are the building's, unless the floor says otherwise (`screen`).
    room, S, LF = F["room"], {**F["screen"], **spec.get("screen", {})}, L["lifts"]
    Y = F["base"] + F["spacing"] * (spec["level"] - 1)
    top = Y + spec["ceiling"]
    w, e, back, front = room["west"], room["east"], room["back"], room["front"]
    wall_material = spec["walls"]
    pylons = spec.get("pylons", [])
    # Screens sit on a panel darker than the wall — or, where the wall is the dark thing, on steel.
    panel_material = "steel" if wall_material == "blackstone" and not pylons else "blackstone"

    def surface(material, weight=1.0):
        piece = Piece(material, weight=weight)
        static.append(piece)
        return piece

    def light(role, strength, color=None, unseen=False):
        piece = Piece(role, emit=strength)
        # Light with nothing to show for it: a screen's, whose picture the runtime puts in front of it.
        piece.unseen = unseen
        piece.color = color or LIGHT_COLOR[role]
        lights.append(piece)
        return piece

    # -- the room -----------------------------------------------------------------------
    terrace = surface("terrace", 0.8)
    ST = spec.get("studio")
    if ST:
        walls = studio.shell(ST, Y, top, w, e, back, front, surface, light)
        studio.design_studio(ST, spec, Y, top, w, e, back, front, surface, light, Piece, glass, frames)
    else:
        terrace.rect("+y", Y, w, e, back, front)
        surface("plaster", 0.35).rect("-y", top, w, e, back, front)
        walls = surface(wall_material, 0.7)
        walls.rect("+x", w, back, front, Y, top)
        walls.rect("+z", back, w, e, Y, top)

    if ST:
        pass
    elif spec.get("window"):
        # The whole front is glass: the city is the picture on this floor's wall.
        pane = Piece("glass")
        pane.rect("-z", front, w, e, Y, top)
        glass.append(pane)
        mullions = Piece("metal")
        x = w + 1.8
        while x < e - 0.9:
            mullions.box(x - 0.035, x + 0.035, Y, top, front - 0.07, front + 0.07, skip="-y +y")
            x += 1.8
        mullions.box(w, e, Y, Y + 0.07, front - 0.07, front + 0.07, skip="-y")
        mullions.box(w, e, top - 0.07, top, front - 0.07, front + 0.07, skip="+y")
        frames.append(mullions)
    else:
        walls.rect("-z", front, w, e, Y, top)

    # -- the lifts, exactly where the lobby has them --------------------------------------
    half_door, door_top = LF["doorWidth"] / 2, Y + LF["doorHeight"]
    openings = [(zc - half_door, zc + half_door, Y, door_top) for zc in LF["centersZ"]]
    walls.rect("-x", e, back, front, Y, top, holes=openings)
    clad_x = e - 0.09
    clad_top = min(Y + LF["cladTop"] - L["podium"]["height"], top)
    clad = surface("blackstone", 1.0)
    clad.rect("-x", clad_x, LF["cladFarZ"], LF["cladNearZ"], Y, clad_top, holes=openings)
    clad.rect("+z", LF["cladNearZ"], clad_x, e, Y, clad_top)
    clad.rect("-z", LF["cladFarZ"], clad_x, e, Y, clad_top)
    if clad_top < top - 0.05:
        clad.rect("+y", clad_top, clad_x, e, LF["cladFarZ"], LF["cladNearZ"])
        light("light_cove", 30).rect(
            "+y", clad_top + LIFT, clad_x + 0.02, e - 0.02, LF["cladFarZ"] + 0.45, LF["cladNearZ"] - 0.45
        )
    cab_x0 = e + LF["wall"]
    cab_x1 = cab_x0 + LF["cabinDepth"]
    cab_top = Y + LF["cabinHeight"]
    for zc in LF["centersZ"]:
        dz0, dz1 = zc - half_door, zc + half_door
        cz0, cz1 = zc - LF["cabinWidth"] / 2, zc + LF["cabinWidth"] / 2
        reveal = surface("steel", 1.2)
        reveal.rect("+z", dz0, clad_x, cab_x0, Y, door_top)
        reveal.rect("-z", dz1, clad_x, cab_x0, Y, door_top)
        reveal.rect("-y", door_top, clad_x, cab_x0, dz0, dz1)
        terrace.rect("+y", Y, e, cab_x0, dz0, dz1)
        light("light_line", 20).rect("-x", clad_x - LIFT, dz0, dz1, door_top + 0.18, door_top + 0.22)
        terrace.rect("+y", Y, cab_x0, cab_x1, cz0, cz1)
        cabin = surface("steel", 1.0)
        cabin.rect("-x", cab_x1, cz0, cz1, Y, cab_top)
        cabin.rect("+z", cz0, cab_x0, cab_x1, Y, cab_top)
        cabin.rect("-z", cz1, cab_x0, cab_x1, Y, cab_top)
        cabin.rect("+x", cab_x0, cz0, cz1, Y, cab_top, holes=[(dz0, dz1, Y, door_top)])
        surface("plaster", 0.6).rect("-y", cab_top, cab_x0, cab_x1, cz0, cz1)
        light("light_interior", 46).rect("-y", cab_top - LIFT, cab_x0 + 0.54, cab_x1 - 0.54, zc - 0.72, zc + 0.72)

    # -- pylons: free-standing walls that carry a screen on each face. One that stands out from
    #    a wall of the room is a fin (`against` names the face that is the wall's: it is not
    #    built). A fin can light the ceiling from its top (`cove`) and carry a line of light down
    #    the end that faces the room (`edge`): from the nave, that line is where a bay begins. --
    for pylon in pylons:
        hw, ht = pylon["width"] / 2, pylon["thickness"] / 2
        px, pz = pylon["x"], pylon["z"]
        ptop = Y + pylon["height"]
        against = pylon.get("against")
        surface("steel", 0.9).box(px - hw, px + hw, Y, ptop, pz - ht, pz + ht, skip=f"-y {against}" if against else "-y")
        if pylon.get("cove"):
            light("light_cove", pylon["cove"]).rect("+y", ptop + LIFT, px - hw + 0.12, px + hw - 0.12, pz - ht + 0.3, pz + ht - 0.3)
        edge = pylon.get("edge")
        if edge:
            sign = 1 if edge["face"][0] == "+" else -1
            light("light_line", edge["strength"]).rect(
                edge["face"], pz + sign * (ht + LIFT), px - 0.012, px + 0.012, Y + 0.45, ptop - 0.09
            )

    # -- the screens' panels, each washed from the ceiling --------------------------------
    hw = S["panelWidth"] / 2
    y0 = Y + S["centre"] - S["panelHeight"] / 2
    y1 = y0 + S["panelHeight"]
    reach = S["width"] / 2
    # Where the ceiling is drawn as continuous lines (the lab), a screen's wash is a stretch of
    # its line that burns brighter, not a strip of its own: z of the line -> spans over screens.
    runs = spec.get("ceilingRuns")
    over_screens = {}
    # A room gathered round one lit thing keeps its walls quieter than a gallery does.
    wash_strength = spec.get("washStrength", WASH)
    for exhibit in spec["exhibits"]:
        face = exhibit["face"]
        sign = 1 if face[0] == "+" else -1
        # A screen turned on its side (the media floor's Content Wall): its panel and its wash, wide.
        if exhibit.get("wide"):
            hw = S["panelHeight"] / 2
            y0 = Y + S["centre"] - S["panelWidth"] / 2
            y1 = y0 + S["panelWidth"]
            reach = S["height"] / 2
        else:
            hw = S["panelWidth"] / 2
            y0 = Y + S["centre"] - S["panelHeight"] / 2
            y1 = y0 + S["panelHeight"]
            reach = S["width"] / 2
        if face[1] == "z":
            proud_panel(surface(panel_material, 1.2), face, exhibit["z"], exhibit["x"] - hw, exhibit["x"] + hw, y0, y1, S["proud"])
            zc = exhibit["z"] + sign * S["wash"]
            if runs:
                over_screens.setdefault(round(zc, 3), []).append((exhibit["x"] - reach, exhibit["x"] + reach))
            else:
                light("light_interior", wash_strength).rect("-y", top - LIFT, exhibit["x"] - reach, exhibit["x"] + reach, zc - 0.05, zc + 0.05)
        else:
            proud_panel(surface(panel_material, 1.2), face, exhibit["x"], exhibit["z"] - hw, exhibit["z"] + hw, y0, y1, S["proud"])
            xc = exhibit["x"] + sign * S["wash"]
            light("light_interior", wash_strength).rect("-y", top - LIFT, xc - 0.05, xc + 0.05, exhibit["z"] - reach, exhibit["z"] + reach)
    if runs:
        half = runs["width"] / 2
        for zc, spans in sorted(over_screens.items()):
            cursor = runs["x0"]
            for a, b in sorted(spans):
                if a - cursor > 0.05:
                    light("light_interior", runs["rest"]).rect("-y", top - LIFT, cursor, a, zc - half, zc + half)
                light("light_interior", WASH).rect("-y", top - LIFT, a, b, zc - half, zc + half)
                cursor = b
            if runs["x1"] - cursor > 0.05:
                light("light_interior", runs["rest"]).rect("-y", top - LIFT, cursor, runs["x1"], zc - half, zc + half)
        # Lines with no screen under them, where the room needs crossing light of its own.
        for zc in runs.get("extra", []):
            light("light_interior", runs["rest"]).rect("-y", top - LIFT, runs["x0"], runs["x1"], zc - half, zc + half)

    # -- the stations of a research lab (the lab): each framed in the room's architecture. The
    #    panel its screens are set into, dark and a hair proud, from the desk up to a header of
    #    steel whose underside is the station's own lamp, thrown down its screens; and at each end
    #    a fin of steel from floor to ceiling, a line of the one colour down its inner face. The
    #    beams over the room that join the fins across it are props. -------------------------------
    for station in spec.get("stations", []):
        face = station["face"]
        sign = 1 if face[0] == "+" else -1
        wall_z = back if sign > 0 else front
        x0, x1 = station["x0"], station["x1"]
        proud_panel(surface("blackstone", 1.3), face, wall_z, x0 + 0.12, x1 - 0.12, Y + 0.95, Y + 3.95, 0.03)
        header = surface("steel", 0.8)
        h0, h1 = sorted((wall_z, wall_z + sign * 0.28))
        header.box(x0 + 0.05, x1 - 0.05, Y + 3.95, Y + 4.1, h0, h1)
        lz0, lz1 = sorted((wall_z + sign * 0.16, wall_z + sign * 0.22))
        light("light_interior", STATION_LAMP).rect("-y", Y + 3.95 - LIFT, x0 + 0.3, x1 - 0.3, lz0, lz1)
        fin = surface("steel", 0.9)
        f0, f1 = sorted((wall_z, wall_z + sign * STATION_FIN))
        g0, g1 = sorted((wall_z + sign * (STATION_FIN - 0.08), wall_z + sign * (STATION_FIN - 0.04)))
        for fx, inner in ((x0, "+x"), (x1, "-x")):
            fin.box(fx - 0.05, fx + 0.05, Y, top, f0, f1, skip="-y +y")
            at = fx + (0.05 + LIFT) * (1 if inner == "+x" else -1)
            light("light_window", STATION_LINE).rect(inner, at, g0, g1, Y + 0.12, top - 0.14)

    # -- a rug: a field of pale, matt wool under whatever stands on it. Its own surface: seen
    #    low across a polished floor, that floor mirrors the lit wall and a rug of the ceiling's
    #    plaster reads darker than the stone round it. -------------------------------------------
    for rug in ([spec["rug"]] if spec.get("rug") else []) + spec.get("rugs", []):
        surface("rug", 0.9).rect("+y", Y + 0.012, rug["x0"], rug["x1"], rug["z0"], rug["z1"])

    # -- furniture: benches that float on a line of light, tables that are a slab on two legs --
    for block in spec.get("blocks", []):
        # A block that is only what a body walks round: what is seen of it is built elsewhere (the studio's desk).
        if block.get("built"):
            continue
        x0, x1, z0, z1, height = block["x0"], block["x1"], block["z0"], block["z1"], block["height"]
        if block.get("seats"):
            # A row of a cinema's seats, facing the screen (the west wall: -x), x0 its front and
            # x1 its back: a dark riser the length of the row; on it, for each seat, a pale
            # cushion and a pale back, and between seats an arm of steel; and at each end of the
            # row, low on the riser, the small light a cinema puts there for whoever finds the
            # way in the dark.
            count = block["seats"]
            width = (z1 - z0) / count
            riser = 0.30
            surface("blackstone", 1.0).box(x0 + 0.06, x1 - 0.04, Y, Y + riser, z0, z1, skip="-y")
            for index in range(count):
                s0, s1 = z0 + index * width, z0 + (index + 1) * width
                surface("rug", 0.6).box(x0, x1 - 0.11, Y + riser, Y + 0.46, s0 + 0.035, s1 - 0.035, skip="-y")
                surface("rug", 0.6).box(x1 - 0.11, x1, Y + riser, Y + height, s0 + 0.025, s1 - 0.025, skip="-y")
            arms = surface("steel", 0.5)
            for index in range(count + 1):
                b = z0 + index * width
                arms.box(x0 + 0.06, x1 - 0.08, Y + riser, Y + 0.64, max(z0, b - 0.03), min(z1, b + 0.03), skip="-y")
            step = light("light_ground", 6)
            step.rect("-z", z0 - LIFT, x0 + 0.16, x1 - 0.2, Y + 0.08, Y + 0.14)
            step.rect("+z", z1 + LIFT, x0 + 0.16, x1 - 0.2, Y + 0.08, Y + 0.14)
            continue
        if block.get("top"):
            slab = 0.09
            surface("blackstone", 1.0).box(x0, x1, Y + height - slab, Y + height, z0, z1)
            long_x = (x1 - x0) >= (z1 - z0)
            # A table a projection stands over (the lab's core) stands on one pedestal, well in
            # from its edges: a slab over a column, not a desk on legs.
            pedestal = block.get("pedestal")
            if pedestal:
                surface("blackstone", 0.6).box(x0 + pedestal, x1 - pedestal, Y, Y + height - slab, z0 + pedestal, z1 - pedestal, skip="-y +y")
            for end in ((0, 1) if not pedestal else ()):
                if long_x:
                    lx0 = x0 + 0.27 if end == 0 else x1 - 0.63
                    surface("blackstone", 0.6).box(lx0, lx0 + 0.36, Y, Y + height - slab, z0 + 0.18, z1 - 0.18, skip="-y +y")
                else:
                    lz0 = z0 + 0.27 if end == 0 else z1 - 0.63
                    surface("blackstone", 0.6).box(x0 + 0.18, x1 - 0.18, Y, Y + height - slab, lz0, lz0 + 0.36, skip="-y +y")
            if block.get("glow"):
                mx, mz = (x0 + x1) / 2, (z0 + z1) / 2
                if long_x:
                    light("light_line", 12).rect("-y", Y + height - slab - LIFT, x0 + 0.9, x1 - 0.9, mz - 0.03, mz + 0.03)
                else:
                    light("light_line", 12).rect("-y", Y + height - slab - LIFT, mx - 0.03, mx + 0.03, z0 + 0.9, z1 - 0.9)
            # A halo: a line of light all round the underside of the top, a little in from its
            # edge. The slab then floats on its own light, and the floor under it says where it is.
            if block.get("halo"):
                halo = light("light_line", block["halo"])
                under, inset, band = Y + height - slab - LIFT, 0.05, 0.022
                halo.rect("-y", under, x0 + inset, x1 - inset, z0 + inset, z0 + inset + band)
                halo.rect("-y", under, x0 + inset, x1 - inset, z1 - inset - band, z1 - inset)
                halo.rect("-y", under, x0 + inset, x0 + inset + band, z0 + inset + band, z1 - inset - band)
                halo.rect("-y", under, x1 - inset - band, x1 - inset, z0 + inset + band, z1 - inset - band)
            # A rim: a frame of light set into the top, a hand in from its edge — the table a
            # projection stands over (the lab's core) lit at its own surface.
            if block.get("rim"):
                rim = light("light_line", block["rim"])
                over, inset, band = Y + height + LIFT, 0.07, 0.025
                rim.rect("+y", over, x0 + inset, x1 - inset, z0 + inset, z0 + inset + band)
                rim.rect("+y", over, x0 + inset, x1 - inset, z1 - inset - band, z1 - inset)
                rim.rect("+y", over, x0 + inset, x0 + inset + band, z0 + inset + band, z1 - inset - band)
                rim.rect("+y", over, x1 - inset - band, x1 - inset, z0 + inset + band, z1 - inset - band)
            # A sheet of paper the size of the table, or a blotter where somebody writes: pale,
            # matt, a few millimetres proud of the dark slab, so that light from above shows.
            if block.get("paper"):
                inset = block["paper"]
                surface("plaster", 1.0).rect("+y", Y + height + LIFT, x0 + inset, x1 - inset, z0 + inset, z1 - inset)
            blotter = block.get("blotter")
            if blotter:
                surface("plaster", 1.0).rect("+y", Y + height + LIFT, blotter["x0"], blotter["x1"], blotter["z0"], blotter["z1"])
        else:
            lift_up = 0.08 if block.get("glow") else 0.0
            surface("blackstone", 1.0).box(x0, x1, Y + lift_up, Y + height, z0, z1, skip="-y")
            # A dais (the lab's core hangs over one): a line of the one colour set into its top,
            # a hand in from its edge — where what hangs over it begins.
            if block.get("rim"):
                rim = light("light_window", block["rim"])
                over, inset, band = Y + height + LIFT, 0.12, 0.03
                rim.rect("+y", over, x0 + inset, x1 - inset, z0 + inset, z0 + inset + band)
                rim.rect("+y", over, x0 + inset, x1 - inset, z1 - inset - band, z1 - inset)
                rim.rect("+y", over, x0 + inset, x0 + inset + band, z0 + inset + band, z1 - inset - band)
                rim.rect("+y", over, x1 - inset - band, x1 - inset, z0 + inset + band, z1 - inset - band)
            if block.get("glow"):
                light("light_ground", block.get("glowStrength", 10)).box(
                    x0 + 0.08, x1 - 0.08, Y, Y + 0.08, z0 + 0.08, z1 - 0.08, skip="+y -y"
                )
            # Something left on a low table to read: two pale sheets, one across the other's
            # corner, and at the far corner two books lying flat.
            if block.get("sheets"):
                btop = Y + height
                surface("plaster", 1.0).rect("+y", btop + LIFT, x0 + 0.3, x0 + 0.72, z0 + 0.3, z0 + 0.6)
                surface("plaster", 1.0).rect("+y", btop + 2 * LIFT, x0 + 0.54, x0 + 0.96, z0 + 0.42, z0 + 0.72)
                surface("plaster", 0.5).box(x1 - 0.69, x1 - 0.36, btop, btop + 0.045, z1 - 0.62, z1 - 0.38, skip="-y")
                surface("steel", 0.5).box(x1 - 0.67, x1 - 0.38, btop + 0.045, btop + 0.085, z1 - 0.61, z1 - 0.39, skip="-y")

    # -- server racks (the lab): a row of tall cabinets against a wall, laid out from one end (the
    #    same sums as places.ts: racksOf). Each is a dark cabinet with a seam to the next, a frame
    #    of steel round its door, and behind the door a stack of machines, each a plate of steel a
    #    little proud; over the row, light thrown up at the ceiling. The lights of the machines
    #    are the runtime's: they blink. -------------------------------------------------------------
    racks = spec.get("racks")
    if racks:
        sign = 1 if racks["face"][0] == "+" else -1
        rz0, rz1, rh = racks["z0"], racks["z1"], Y + racks["height"]
        door = rz1 if sign > 0 else rz0
        units = surface("steel", 0.7)
        frame = surface("steel", 0.9)
        for index in range(racks["count"]):
            rx0 = racks["x0"] + index * racks["width"]
            rx1 = rx0 + racks["width"]
            surface("blackstone", 1.0).box(rx0 + 0.012, rx1 - 0.012, Y, rh, rz0, rz1, skip="-y")
            # The door's frame: two stiles and two rails, a hair in front of the cabinet.
            out, deep = door + sign * LIFT, door + sign * 0.02
            lo, hi = sorted((door, deep))
            for a, b in ((rx0 + 0.012, rx0 + 0.05), (rx1 - 0.05, rx1 - 0.012)):
                frame.box(a, b, Y + 0.08, rh - 0.04, lo, hi, skip="-y")
            frame.box(rx0 + 0.05, rx1 - 0.05, rh - 0.1, rh - 0.04, lo, hi)
            frame.box(rx0 + 0.05, rx1 - 0.05, Y + 0.08, Y + 0.16, lo, hi, skip="-y")
            # A strip of light down the door, inside its hinge stile: what makes a row of dark
            # cabinets read as machines from across the room.
            strip = rx0 + 0.062 if sign > 0 else rx1 - 0.062
            light("light_line", 7).rect(racks["face"], door + sign * 0.009, strip - 0.007, strip + 0.007, Y + 0.24, rh - 0.18)
            # The machines: a plate for each, a little proud of the cabinet, a gap between.
            y = Y + 0.2
            while y + 0.13 < rh - 0.14:
                units.rect(racks["face"], out, rx0 + 0.085, rx1 - 0.07, y, y + 0.13)
                y += 0.17
        x0, x1 = racks["x0"], racks["x0"] + racks["count"] * racks["width"]
        light("light_cove", 9).rect("+y", rh + LIFT, x0 + 0.06, x1 - 0.06, min(rz0, rz1) + 0.25, max(rz0, rz1) - 0.25)
        # At its foot, a line of the one colour along the doors: where the floor of the machines begins.
        light("light_window", 2.4).rect("+y", Y + LIFT, x0, x1, door + sign * 0.06, door + sign * 0.1)

    # -- plain boxes: what is furniture by its shape alone -------------------------------------
    for item in spec.get("boxes", []):
        surface(item["material"], 0.8).box(
            item["x0"], item["x1"], Y + item["y0"], Y + item["y1"], item["z0"], item["z1"], skip="-y" if item["y0"] == 0 else ""
        )

    # -- books: a run of spines, two pale to one dark so that they read against dark stone, with
    #    three lying flat at one end of the run where the run has an end to spare -----------------
    def book_run(pick, g0, g1, by0, bz0, bz1, flat):
        flat_len, flat_tall, gap = 0.32, 0.05, 0.004
        x, end = g0, g1
        if flat:
            f0 = g0 if flat == "first" else g1 - flat_len
            for level in range(3):
                surface("steel" if level == 1 else "plaster", 0.5).box(
                    f0 + 0.01 * level, f0 + flat_len - 0.012 * level, by0 + flat_tall * level, by0 + flat_tall * (level + 1) - 0.002,
                    bz0, bz1, skip="-z" if level else "-y -z",
                )
            x, end = (g0 + flat_len + 0.03, g1) if flat == "first" else (g0, g1 - flat_len - 0.03)
        index = 0
        while True:
            spine = pick.uniform(0.045, 0.085)
            if x + spine > end:
                break
            tall = pick.uniform(0.28, 0.34)
            surface("steel" if index % 3 == 2 else "plaster", 0.5).box(x, x + spine, by0, by0 + tall, bz0, bz1, skip="-y -z")
            x += spine + gap
            index += 1

    shelf = spec.get("books")
    if shelf:
        pick = random.Random(7)
        by0, bz0, bz1 = Y + shelf["y"], shelf["z0"], shelf["z0"] + shelf["depth"]
        for group, centre in enumerate(shelf["centres"]):
            g0, g1 = centre - shelf["length"] / 2, centre + shelf["length"] / 2
            book_run(pick, g0, g1, by0, bz0, bz1, "first" if group % 2 == 1 else "last")

    # -- shelving against the back wall: a closed cabinet, and over it bays of open niches whose
    #    back is the pale wall itself, each lit from under the board above it. What a niche holds
    #    is written in the layout, tier by tier from the top: most hold a run of books, some a
    #    stack or an object, and a third of them nothing — a shelf is furnished by what is left
    #    out. A line of light on its top washes the wall above it up to the ceiling.
    #    An alcove can be let into it (`alcove`): the bays and tiers it takes — counted from the
    #    west and from the top — lose their uprights, their boards and what they held, and a
    #    panel of steel closes the opening `depth` behind the shelving's face, under a line of
    #    light of its own. What is written on the panel, and what stands in the
    #    alcove, is the runtime's; the bake only puts the plinths there (`trophies`). -----------
    SH = spec.get("shelving")
    if SH:
        sx0, sx1, sz1 = SH["x0"], SH["x1"], back + SH["depth"]
        base_top, shelf_top = Y + SH["base"], Y + SH["height"]
        bay = (sx1 - sx0) / SH["bays"]
        tier = (SH["height"] - SH["base"]) / SH["tiers"]
        upright, board = SH["upright"], SH["shelf"]
        NI = SH.get("alcove")
        if NI:
            # The opening, between the faces of the uprights at its ends, from what is under it
            # to the underside of the board over it (the same sums as places.ts: shelvingAlcove).
            ox0 = sx0 + NI["bay"] * bay + upright / 2
            ox1 = sx0 + (NI["bay"] + NI["bays"]) * bay - upright / 2
            oy0 = shelf_top - (NI["row"] + NI["rows"]) * tier
            oy1 = shelf_top - NI["row"] * tier - board

        def in_alcove(index, row):
            return bool(NI) and NI["bay"] <= index < NI["bay"] + NI["bays"] and NI["row"] <= row < NI["row"] + NI["rows"]

        frame = surface("blackstone", 0.8)
        frame.box(sx0, sx1, Y, base_top, back, sz1, skip="-y -z")
        for index in range(SH["bays"] + 1):
            ux0 = min(max(sx0 + index * bay - upright / 2, sx0), sx1 - upright)
            spans = [(base_top, shelf_top - board)]
            if NI and NI["bay"] < index < NI["bay"] + NI["bays"]:
                spans = [(a, b) for a, b in ((base_top, oy0), (oy1 + board, shelf_top - board)) if b - a > 0.02]
            for u0, u1 in spans:
                frame.box(ux0, ux0 + upright, u0, u1, back, sz1, skip="-y +y -z")
        for level in range(1, SH["tiers"] + 1):
            b0, b1 = base_top + level * tier - board, base_top + level * tier
            if NI and oy0 < (b0 + b1) / 2 < oy1:
                frame.box(sx0, ox0, b0, b1, back, sz1, skip="-z")
                frame.box(ox1, sx1, b0, b1, back, sz1, skip="-z")
            else:
                frame.box(sx0, sx1, b0, b1, back, sz1, skip="-z")
        if NI:
            pz = sz1 - NI["depth"]
            surface("steel", 0.9).rect("+z", pz, ox0, ox1, oy0, oy1)
            light("light_line", NI["light"]).rect("-y", oy1 - LIFT, ox0 + 0.2, ox1 - 0.2, sz1 - 0.14, sz1 - 0.11)
            # Plinths for what stands there: evenly along the opening, midway into it (the same
            # sums as places.ts: trophySpots).
            TR = spec.get("trophies")
            if TR:
                PLN = TR["plinth"]
                step = (ox1 - ox0) / TR["count"]
                tz = (pz + sz1) / 2
                for index in range(TR["count"]):
                    tx = ox0 + step * (index + 0.5)
                    surface("blackstone", 0.6).box(
                        tx - PLN["width"] / 2, tx + PLN["width"] / 2, oy0, oy0 + PLN["height"],
                        tz - PLN["depth"] / 2, tz + PLN["depth"] / 2, skip="-y",
                    )
        niche_light = light("light_line", SH["niche"])
        pick = random.Random(11)
        for row, line in enumerate(SH["holds"]):
            level = SH["tiers"] - 1 - row
            stands = base_top + level * tier
            under = base_top + (level + 1) * tier - board
            for index, what in enumerate(line):
                if in_alcove(index, row):
                    continue
                n0 = sx0 + index * bay + upright / 2
                n1 = n0 + bay - upright
                niche_light.rect("-y", under - LIFT, n0 + 0.12, n1 - 0.12, sz1 - 0.14, sz1 - 0.11)
                h0, h1 = n0 + 0.07, n1 - 0.07
                bz0, bz1 = back + 0.05, back + 0.29
                left = (index + level) % 2 == 0
                if what == "B":
                    length = pick.uniform(0.78, 1.12)
                    g0, g1 = (h0, h0 + length) if left else (h1 - length, h1)
                    flat = pick.choice([None, "last" if left else "first"])
                    book_run(pick, g0, g1, stands, bz0, bz1, flat)
                elif what == "S":
                    # Books lying flat, five high, and beside them something tall and pale.
                    s0 = (h0 + 0.24) if left else (h1 - 0.6)
                    for lying in range(5):
                        surface("steel" if lying % 2 else "plaster", 0.5).box(
                            s0 + 0.008 * lying, s0 + 0.36 - 0.01 * lying, stands + 0.052 * lying, stands + 0.052 * (lying + 1) - 0.002,
                            bz0, bz1, skip="-z" if lying else "-y -z",
                        )
                    v0 = (s0 + 0.62) if left else (s0 - 0.38)
                    surface("plaster", 0.5).box(v0, v0 + 0.13, stands, stands + 0.42, bz0 + 0.05, bz0 + 0.18, skip="-y")
                elif what == "O":
                    # One object and its companion: a pale box, and a low dark one beside it.
                    o0 = (h0 + 0.3) if left else (h1 - 0.74)
                    surface("plaster", 0.5).box(o0, o0 + 0.44, stands, stands + 0.3, bz0, bz0 + 0.27, skip="-y -z")
                    d0 = (o0 + 0.6) if left else (o0 - 0.5)
                    surface("steel", 0.5).box(d0, d0 + 0.32, stands, stands + 0.09, bz0, bz0 + 0.22, skip="-y -z")
        light("light_cove", SH["cove"]).rect("+y", shelf_top + LIFT, sx0 + 0.3, sx1 - 0.3, back + 0.12, back + 0.3)

    # -- a field of steel on the back wall, standing a little proud of it: what is drawn on it — a
    #    year of days, as squares of light — is the runtime's. Nothing lights it: it is its own. ----
    CM = spec.get("commits")
    if CM:
        cx0, cx1 = CM["x"] - CM["width"] / 2, CM["x"] + CM["width"] / 2
        cy0, cy1 = Y + CM["centre"] - CM["height"] / 2, Y + CM["centre"] + CM["height"] / 2
        proud_panel(surface("steel", 1.4), "+z", back, cx0, cx1, cy0, cy1, CM["proud"])

    # -- sofas: a block of dark stone floating on a line of light, a cushion of pale wool that is
    #    its whole seat, a back on the side the layout names and a cushion all along it ----------
    SO = spec.get("sofa")
    for sofa in spec.get("sofas", []):
        x0, x1, z0, z1 = sofa["x0"], sofa["x1"], sofa["z0"], sofa["z1"]
        seat, depth = Y + SO["seat"], SO["backDepth"]
        surface("blackstone", 1.0).box(x0, x1, Y + 0.08, seat, z0, z1, skip="-y +y")
        light("light_ground", 5).box(x0 + 0.08, x1 - 0.08, Y, Y + 0.08, z0 + 0.08, z1 - 0.08, skip="+y -y")
        surface("rug", 1.0).box(x0, x1, seat, seat + SO["cushion"], z0, z1, skip="-y")
        side = sofa["back"]
        sign = 1 if side[0] == "+" else -1
        rest0, rest1 = seat + SO["cushion"], Y + SO["back"] - 0.03
        if side[1] == "x":
            b0, b1 = (x1, x1 + depth) if sign > 0 else (x0 - depth, x0)
            surface("blackstone", 1.0).box(b0, b1, Y + 0.08, Y + SO["back"], z0, z1, skip="-y")
            p0, p1 = (x1 - 0.13, x1) if sign > 0 else (x0, x0 + 0.13)
            surface("rug", 0.9).box(p0, p1, rest0, rest1, z0 + 0.03, z1 - 0.03, skip="-y +x" if sign > 0 else "-y -x")
        else:
            b0, b1 = (z1, z1 + depth) if sign > 0 else (z0 - depth, z0)
            surface("blackstone", 1.0).box(x0, x1, Y + 0.08, Y + SO["back"], b0, b1, skip="-y")
            p0, p1 = (z1 - 0.13, z1) if sign > 0 else (z0, z0 + 0.13)
            surface("rug", 0.9).box(x0 + 0.03, x1 - 0.03, rest0, rest1, p0, p1, skip="-y +z" if sign > 0 else "-y -z")

    # -- chairs: a plate on the floor and a stem of steel, a pad of pale wool to sit on, and a
    #    second pad for the back, held clear of the seat on a blade behind it: the gap is what
    #    makes it a chair and not a block. `facing` is the way the sitter looks. ------------------
    CH = spec.get("chair")
    for chair in spec.get("chairs", []):
        # A chair that turns with whoever sits in it is the runtime's (the media floor's two).
        if chair.get("live"):
            continue
        cx, cz, facing = chair["x"], chair["z"], chair["facing"]
        sign = 1 if facing[0] == "+" else -1
        hw, hd, hb = CH["width"] / 2, CH["depth"] / 2, CH["base"] / 2
        seat = Y + CH["seat"]
        pad = seat - CH["pad"]
        along_z = facing[1] == "z"
        x0, x1, z0, z1 = (cx - hw, cx + hw, cz - hd, cz + hd) if along_z else (cx - hd, cx + hd, cz - hw, cz + hw)
        surface("steel", 0.5).box(cx - hb, cx + hb, Y, Y + 0.03, cz - hb, cz + hb, skip="-y")
        surface("steel", 0.5).box(cx - 0.04, cx + 0.04, Y + 0.03, pad, cz - 0.04, cz + 0.04, skip="-y +y")
        surface("rug", 0.8).box(x0, x1, pad, seat, z0, z1)
        rest0, rest1, blade = Y + CH["rest"], Y + CH["back"], 0.015
        if along_z:
            b0, b1 = (z0 - CH["backDepth"], z0) if sign > 0 else (z1, z1 + CH["backDepth"])
            k0, k1 = (b0, b0 + blade) if sign > 0 else (b1 - blade, b1)
            p0, p1 = (b0 + blade, b1) if sign > 0 else (b0, b1 - blade)
            surface("steel", 0.5).box(cx - 0.04, cx + 0.04, pad, rest1 - 0.04, k0, k1)
            surface("rug", 0.8).box(x0 + 0.02, x1 - 0.02, rest0, rest1, p0, p1)
        else:
            b0, b1 = (x0 - CH["backDepth"], x0) if sign > 0 else (x1, x1 + CH["backDepth"])
            k0, k1 = (b0, b0 + blade) if sign > 0 else (b1 - blade, b1)
            p0, p1 = (b0 + blade, b1) if sign > 0 else (b0, b1 - blade)
            surface("steel", 0.5).box(k0, k1, pad, rest1 - 0.04, cz - 0.04, cz + 0.04)
            surface("rug", 0.8).box(p0, p1, rest0, rest1, z0 + 0.02, z1 - 0.02)

    # -- floor lamps: a post of steel with a line of light down the side the layout names -------
    LP = spec.get("lamp")
    for lamp in spec.get("lamps", []):
        x, z, half, face = lamp["x"], lamp["z"], LP["post"] / 2, lamp["toward"]
        sign = 1 if face[0] == "+" else -1
        surface("steel", 0.6).box(x - half, x + half, Y, Y + LP["height"], z - half, z + half, skip="-y")
        across = z if face[1] == "x" else x
        light("light_line", LP["strength"]).rect(
            face, (x if face[1] == "x" else z) + sign * (half + LIFT), across - 0.012, across + 0.012, Y + 0.45, Y + LP["height"] - 0.06
        )

    # -- planters: a block of dark stone and, set into its top on the side of the room's middle,
    #    the lamp that lights its tree from below. The tree is the runtime's (facade/Trees.ts). --
    PL = spec.get("planter")
    for planter in spec.get("planters", []):
        x, z, half, ptop = planter["x"], planter["z"], planter["size"] / 2, Y + PL["height"]
        surface("blackstone", 1.0).box(x - half, x + half, Y, ptop, z - half, z + half, skip="-y")
        lz = z + (1 if z < (back + front) / 2 else -1) * (half - 0.14)
        light("light_ground", PL["lamp"]).rect("+y", ptop + LIFT, x - 0.15, x + 0.15, lz - 0.04, lz + 0.04)

    # -- props: small things that stand on furniture. A screen is a prop with one lit face. A
    #    prop that reaches the ceiling (a beam) is seen from below: its top is the one left out. -
    for prop in spec.get("props", []):
        hung = prop["y1"] >= spec["ceiling"] - 0.01
        surface(prop["material"], 0.5).box(
            prop["x0"], prop["x1"], Y + prop["y0"], Y + prop["y1"], prop["z0"], prop["z1"], skip="+y" if hung else "-y"
        )
        screen = prop.get("screen")
        if screen:
            sign = 1 if screen["face"][0] == "+" else -1
            across, along = ("z", "x") if screen["face"][1] == "z" else ("x", "z")
            at = prop[f"{across}1" if sign > 0 else f"{across}0"] + sign * LIFT
            light("light_interior", screen["strength"], unseen=bool(ST)).rect(
                screen["face"], at, prop[f"{along}0"] + 0.02, prop[f"{along}1"] - 0.02, Y + prop["y0"] + 0.03, Y + prop["y1"] - 0.02
            )

    # -- the table the tokens float over: under each, set into its top, a square of light — the
    #    lamp that seems to hold the token up (the same sums as places.ts: networkIcons). A line
    #    of the one colour runs the length of the top between them. The tokens are the runtime's. -
    IC = spec.get("icons")
    table = next((block for block in spec["blocks"] if block["id"] == IC["table"]), None) if IC else None
    if IC and table:
        half = IC["base"]["size"] / 2
        top = Y + table["height"]
        mx, mz = (table["x0"] + table["x1"]) / 2, (table["z0"] + table["z1"]) / 2
        lamps = light("light_interior", IC["base"]["strength"])
        for index in range(IC["count"]):
            ix = mx + (index - (IC["count"] - 1) / 2) * IC["spacing"]
            lamps.rect("+y", top + LIFT, ix - half, ix + half, mz - half, mz + half)
        light("light_window", 2.4).rect("+y", top + LIFT, table["x0"] + 0.12, table["x1"] - 0.12, table["z0"] + 0.07, table["z0"] + 0.078)

    # -- the console on the desk: a rail of steel the panes of light stand in, and at one end the
    #    projector a model turns over (the same sums as places.ts: consoleOf). Panes, keys and
    #    model are the runtime's: light, not things. ------------------------------------------------
    CO = spec.get("console")
    desk = next((block for block in spec["blocks"] if block["id"] == "desk"), None)
    if CO and desk:
        top = Y + desk["height"]
        PN, MD = CO["panes"], CO["model"]
        surface("steel", 0.5).box(PN["x"] - PN["width"] / 2, PN["x"] + PN["width"] / 2, top, top + 0.018, PN["z"] - 0.02, PN["z"] + 0.02, skip="-y")
        hb = MD["base"] / 2
        surface("steel", 0.5).box(MD["x"] - hb, MD["x"] + hb, top, top + 0.024, MD["z"] - hb, MD["z"] + hb, skip="-y")
        light("light_interior", 4).rect("+y", top + 0.024 + LIFT, MD["x"] - hb + 0.05, MD["x"] + hb - 0.05, MD["z"] - hb + 0.05, MD["z"] + hb - 0.05)

    # -- a raft: a piece of ceiling hung low over what it gathers (the office's sofas). Light on
    #    its back, all round, so the ceiling over it glows and the slab floats; two lines under
    #    it, for whoever sits there. ---------------------------------------------------------------
    raft = spec.get("raft")
    if raft:
        rx0, rx1, rz0, rz1 = raft["x0"], raft["x1"], raft["z0"], raft["z1"]
        ry0 = Y + raft["y"]
        ry1 = ry0 + raft["thickness"]
        surface("plaster", 0.7).box(rx0, rx1, ry0, ry1, rz0, rz1)
        inset, band = 0.12, 0.08
        cove = light("light_cove", raft["cove"])
        cove.rect("+y", ry1 + LIFT, rx0 + inset, rx1 - inset, rz0 + inset, rz0 + inset + band)
        cove.rect("+y", ry1 + LIFT, rx0 + inset, rx1 - inset, rz1 - inset - band, rz1 - inset)
        cove.rect("+y", ry1 + LIFT, rx0 + inset, rx0 + inset + band, rz0 + inset + band, rz1 - inset - band)
        cove.rect("+y", ry1 + LIFT, rx1 - inset - band, rx1 - inset, rz0 + inset + band, rz1 - inset - band)
        for z in raft["lines"]:
            light("light_interior", raft["down"]).rect("-y", ry0 - LIFT, rx0 + 0.9, rx1 - 0.9, z - 0.03, z + 0.03)
        hangers = Piece("metal")
        for px in (rx0 + raft["rods"], rx1 - raft["rods"]):
            for pz in (rz0 + raft["rods"], rz1 - raft["rods"]):
                hangers.box(px - 0.008, px + 0.008, ry1, top, pz - 0.008, pz + 0.008, skip="-y +y")
        frames.append(hangers)

    # -- luminaires with a body: a bar hung low over a table brings the ceiling down to it -----
    for lamp in spec.get("luminaires", []):
        lx0, lx1, lz0, lz1 = lamp["x0"], lamp["x1"], lamp["z0"], lamp["z1"]
        ly0, ly1 = Y + lamp["y0"], Y + lamp["y1"]
        surface("steel", 0.8).box(lx0, lx1, ly0, ly1, lz0, lz1)
        mid, half = (lz0 + lz1) / 2, lamp["emitter"] / 2
        light(lamp["role"], lamp["strength"]).rect("-y", ly0 - LIFT, lx0 + 0.09, lx1 - 0.09, mid - half, mid + half)
        rods = Piece("metal")
        for rx in lamp.get("rods", []):
            rods.box(rx - 0.006, rx + 0.006, ly1, top, mid - 0.006, mid + 0.006, skip="-y +y")
        frames.append(rods)

    # -- the wall opposite the lifts: the floor's name (written by the runtime), washed -------
    mural = spec.get("mural")
    if mural:
        m0, m1 = mural["z"] - mural["width"] / 2, mural["z"] + mural["width"] / 2
        # A higher ceiling throws the same strip of light thinner: there the wash stands
        # further from the wall and burns harder (see floors.json).
        wash = mural.get("wash", {"offset": 1.3, "strength": WASH})
        light("light_interior", wash["strength"]).rect(
            "-y", top - LIFT, w + wash["offset"] - 0.05, w + wash["offset"] + 0.05, m0, m1
        )
        light("light_ground", 9).rect("+y", Y + LIFT, w + 0.27, w + 0.33, m0, m1)

    # -- the pitch: the bay where a visitor asks for a quote. What is written there is the
    #    runtime's — a sentence on the fin that faces the lifts, what is delivered on the wall —
    #    and each is washed from the ceiling as a screen's panel is. -------------------------------
    pitch = spec.get("pitch")
    if spec.get("show"):
        stage.design_stage(spec["show"], spec, Y, top, back, surface, light)
    elif pitch:
        for field in (pitch["statement"], pitch["delivers"]):
            face, half, wash = field["face"], field["width"] / 2, field["wash"]
            sign = 1 if face[0] == "+" else -1
            if face[1] == "z":
                zc = field["z"] + sign * wash["offset"]
                light("light_interior", wash["strength"]).rect("-y", top - LIFT, field["x"] - half, field["x"] + half, zc - 0.05, zc + 0.05)
            else:
                xc = field["x"] + sign * wash["offset"]
                light("light_interior", wash["strength"]).rect("-y", top - LIFT, xc - 0.05, xc + 0.05, field["z"] - half, field["z"] + half)

    # -- lines of the one colour set into the floor (the lab): rails the pylons stand on. They
    #    stop at a pylon's ends: a lamp under a box is light the bake would bury. ---------------
    for line in spec.get("floorLines", []):
        spans = [(line["x0"], line["x1"])]
        # What stands on the line (a pylon, a plinth) cuts it: its lamp would be buried there.
        stands = [(p["x"] - p["width"] / 2, p["x"] + p["width"] / 2) for p in pylons if abs(p["z"] - line["z"]) < p["thickness"] / 2 + 0.05]
        stands += [(b["x0"], b["x1"]) for b in spec.get("blocks", []) if b["z0"] - 0.05 < line["z"] < b["z1"] + 0.05]
        for a, b in stands:
            spans = [cut for s0, s1 in spans for cut in ((s0, min(s1, a)), (max(s0, b), s1)) if cut[1] - cut[0] > 0.05]
        for s0, s1 in spans:
            light("light_window", 2.4).rect("+y", Y + LIFT, s0, s1, line["z"] - 0.02, line["z"] + 0.02)

    # -- the big screen of the media floor: a field of steel for it, and a dark room. The
    #    runtime dims what is lit here while a film plays: at rest the room is dim, not dark --
    screen = spec.get("bigScreen")
    if ST:
        pass
    elif screen:
        s0, s1 = screen["z"] - screen["width"] / 2 - 0.45, screen["z"] + screen["width"] / 2 + 0.45
        sy0 = Y + screen["centre"] - screen["height"] / 2 - 0.36
        sy1 = Y + screen["centre"] + screen["height"] / 2 + 0.36
        proud_panel(surface("steel", 1.0), "+x", w, s0, s1, sy0, sy1, 0.18)
        # Steps of light down both sides of the seats, as a cinema has.
        for z in (LF["cladFarZ"] - 0.45, LF["cladNearZ"] + 0.45):
            light("light_ground", 6).rect("+y", Y + LIFT, w + 3.6, e - 3.6, z - 0.02, z + 0.02)
        # Enough light to see the room by: two lines down it, over the seats and the foyer.
        for z in (-5.4, -11.7):
            light("light_interior", spec.get("general", 18)).rect("-y", top - LIFT, w + 3.6, e - 4.5, z - 0.04, z + 0.04)
    elif not runs:
        # A room for looking at walls still needs to be crossed: two lines down its middle. How
        # bright says what the room is: a gallery, a workroom gathered round its table, an
        # office dark enough for the city in its window.
        for z in (-6.3, -10.8):
            spans = [(w + 3.6, e - 5.4)]
            # A line that runs over a raft is light nobody sees: it stops short of it.
            if raft and raft["z0"] < z < raft["z1"]:
                spans = [
                    cut
                    for s0, s1 in spans
                    for cut in ((s0, min(s1, raft["x0"] - 0.3)), (max(s0, raft["x1"] + 0.3), s1))
                    if cut[1] - cut[0] > 0.9
                ]
            for s0, s1 in spans:
                light("light_interior", spec.get("general", 34)).rect("-y", top - LIFT, s0, s1, z - 0.04, z + 0.04)

    if spec["id"] == "office":
        # Lines of light up the back wall, where the layout asks for them.
        if spec.get("wallLines"):
            for x in (-9.0, -5.4, -1.8, 1.8):
                light("light_line", spec["wallLines"]).rect("+z", back + LIFT, x - 0.03, x + 0.03, Y + 1.26, top - 0.45)
        # A line in the floor along the glass: the edge of the building.
        light("light_ground", 7).rect("+y", Y + LIFT, w + 0.9, e - 0.9, front - 0.36, front - 0.30)

    return {"static": static, "lights": lights, "glass": glass, "frames": frames, "level": Y}


def render_previews(out_dir, name, level, exposure):
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 40
    scene.cycles.use_denoising = True
    scene.render.resolution_x = 960
    scene.render.resolution_y = 540
    scene.render.resolution_percentage = 100
    scene.view_settings.view_transform = "AgX"
    scene.view_settings.exposure = exposure
    scene.render.image_settings.media_type = "IMAGE"
    scene.render.image_settings.file_format = "PNG"
    shots = [
        ("arrive", (12.6, level + 1.9, -8.5), (-14.4, level + 1.9, -8.5), 15),
        ("back", (-12.2, level + 1.9, -2.0), (9.0, level + 1.6, -14.0), 15),
    ]
    if name == "media":
        shots = [
            ("arrive", (13.2, level + 2.1, -7.0), (-14.4, level + 1.7, -8.3), 17),
            ("desk", (5.6, level + 1.9, -7.6), (0.2, level + 1.0, -5.0), 24),
            ("set", (2.6, level + 1.75, -14.4), (-4.4, level + 1.1, -15.6), 20),
        ]
    for shot, position, target, lens in shots:
        camera = hq.add_camera(f"preview_{shot}", position, target, lens)
        scene.camera = camera
        scene.render.filepath = os.path.join(out_dir, f"preview-floor-{name}-{shot}.png")
        started = time.time()
        bpy.ops.render.render(write_still=True)
        print(f"[preview] {name} {shot}: {time.time() - started:.1f}s")
        bpy.data.objects.remove(camera)


def build_floor(L, F, spec, args, out_dir):
    name = spec["id"]
    started = time.time()
    hq.reset_scene()
    pieces = design_floor(L, F, spec)

    surface_materials = {key: diffuse_material(key, color) for key, color in ALBEDO.items()}
    static = assemble("Floor_Static", pieces["static"], lambda p: surface_materials[p.material])

    emitters = {}

    def emitter_for(piece):
        key = (piece.material, piece.emit, piece.color)
        if key not in emitters:
            emitters[key] = emission_material(f"{piece.material}@{piece.emit}", piece.color, piece.emit)
        return emitters[key]

    bake_only = [assemble("Floor_Lights_bake", pieces["lights"], emitter_for)]
    if pieces["frames"]:
        occluder = diffuse_material("occluder_steel", ALBEDO["steel"])
        bake_only.append(assemble("Floor_Frames_bake", pieces["frames"], lambda p: occluder))

    counts = {"staticFaces": len(static.data.polygons), "lightFaces": len(bake_only[0].data.polygons)}
    print(f"[build] {name}", json.dumps(counts))

    if args.preview:
        render_previews(out_dir, name, pieces["level"], args.preview_exposure)

    report = {
        "id": name,
        "level": pieces["level"],
        "counts": counts,
        "albedo": {key: list(color) for key, color in ALBEDO.items()},
        "lightColor": {key: list(color) for key, color in LIGHT_COLOR.items()},
        "skyAmbient": hq.SKY_STRENGTH
        * (0.2126 * hq.SKY_COLOR[0] + 0.7152 * hq.SKY_COLOR[1] + 0.0722 * hq.SKY_COLOR[2]),
    }

    lightmap.project_uvs(static)
    texels_per_metre = lightmap.pack_uvs(static, args.res, gap_px=6)
    report["lightmap"] = {"resolution": args.res, "samples": args.samples, "texelsPerMetre": texels_per_metre}

    if not args.skip_bake:
        baked = lightmap.bake(static, args.res, args.samples)
        baked, fireflies = lightmap.despeckle(baked)
        report["lightmap"]["firefliesRemoved"] = fireflies
        rgb, mask = lightmap.clean(baked, sigma=args.sigma, dilate_px=6)
        report["lightmap"]["stats"] = lightmap.stats(rgb, mask)
        lightmap.save_exr(rgb, os.path.join(out_dir, f"floor-{name}-lightmap.exr"))
        small, small_mask = lightmap.halve(rgb, mask)
        small_rgba = np.concatenate([small, small_mask[..., None]], axis=2)
        small, _ = lightmap.clean(small_rgba, sigma=0.0, dilate_px=3)
        lightmap.save_exr(small, os.path.join(out_dir, f"floor-{name}-lightmap-half.exr"))

    for obj in bake_only:
        bpy.data.objects.remove(obj)

    light_materials = {key: placeholder_material(key, color) for key, color in LIGHT_COLOR.items()}
    named = {
        "metal": placeholder_material("metal", (0.72, 0.56, 0.32), metallic=1.0, roughness=0.35),
        "glass": placeholder_material("glass", (0.8, 0.85, 0.85), roughness=0.05, alpha=0.2),
    }
    seen = [piece for piece in pieces["lights"] if not piece.unseen]
    exported = [static, assemble("Floor_Lights", seen, lambda p: light_materials[p.material])]
    if pieces["glass"]:
        exported.append(assemble("Floor_Glass", pieces["glass"], lambda p: named[p.material]))
    if pieces["frames"]:
        exported.append(assemble("Floor_Frames", pieces["frames"], lambda p: named[p.material]))

    bpy.ops.object.select_all(action="DESELECT")
    for obj in exported:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = static
    glb_path = os.path.join(out_dir, f"floor-{name}.raw.glb")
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
    with open(os.path.join(out_dir, f"floor-{name}.build.json"), "w", encoding="utf-8") as handle:
        json.dump(report, handle, indent=2)
    print(f"[done] {name} in {time.time() - started:.0f}s · {texels_per_metre:.1f} texels per metre")


def main():
    args = parse_args()
    out_dir = os.path.abspath(args.out)
    os.makedirs(out_dir, exist_ok=True)
    with open(args.layout, encoding="utf-8") as handle:
        L = json.load(handle)
    with open(args.floors, encoding="utf-8") as handle:
        F = json.load(handle)
    only = {name for name in args.only.split(",") if name}
    for spec in F["floors"]:
        if only and spec["id"] not in only:
            continue
        build_floor(L, F, spec, args, out_dir)


if __name__ == "__main__":
    main()
