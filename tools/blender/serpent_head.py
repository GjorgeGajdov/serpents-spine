"""Builds the serpent's head in Blender, as a GLB: a Chinese dragon (lóng) carved in stone, rearing at the end of
the body and turned round to look back at the runner coming up its back.

What it is:
- The neck rises from the end of the body (where the road ends against its chest), curves round to the right and
  back on itself, and holds the head high, facing back down the road: at the end of the run the statue looks at the
  player.
- The head is a lóng's, not a snake's: a long, square snout with a big upturned nose and curling nostrils, a domed
  brow with the chimu lump on it, bulging eyes under heavy brows with flame-like tufts, cheekbones, cow's ears, deer
  antlers with tines, an open mouth (fangs, a row of teeth, a curling tongue), long whiskers trailing from the
  upper lip, a flame-like mane from the cheeks and down the neck, and a beard under the chin.
- All of it is one carved block of weathered stone: the forms are signed distances (tools/blender/sdf.py), blended
  smoothly into each other and carved, then meshed. The eyes are separate inlays (their own material, so the game
  can light them).

Run it headless:

    blender -b --factory-startup --python tools/blender/serpent_head.py -- preview <folder> [voxel]
    blender -b --factory-startup --python tools/blender/serpent_head.py -- export public/models/serpent-head.glb

`preview` renders shape views into <folder> (quick, coarse voxels); `export` builds, bakes and exports the model.

Blender's axes: x right, y along the body toward the head (the way the player runs), z up. The origin is the body's
centre line where the body ends (the game puts it there). The export turns y into the game's -z.
"""

import math
import os
import sys
import time

import bpy
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sdf import (  # noqa: E402
    Chain,
    Ellipsoid,
    Frame,
    Lumpy,
    Model,
    Torus,
    at,
    catmull,
    curve_frames,
    norm,
    taper,
    vec,
)
from stone_bake import bake, smart_unwrap  # noqa: E402

# ---------- Where it stands (metres) ----------

# The body's radius where the neck rises from it (must match RADIUS in serpent.py).
BODY_R = 5.5
# How far before the neck the run ends (the game's SERPENT_HEAD_GAP), and the runner's eye above the road: the eyes
# are carved looking there.
GAZE_GAP = 65.0
EYE_HEIGHT = 1.7
GAZE = vec(0.0, -GAZE_GAP, BODY_R + EYE_HEIGHT)

# The neck's centre line, from inside the end of the body, up, round to the right and back, and its radius there.
NECK = [
    (0.0, -4.0, 0.0),
    (0.0, 2.0, 0.6),
    (0.4, 7.6, 3.4),
    (2.8, 12.0, 8.8),
    (7.2, 13.9, 14.4),
    (11.6, 12.3, 19.0),
    (14.0, 8.5, 22.2),
]
NECK_R = [6.1, 6.0, 5.6, 5.0, 4.7, 4.4, 4.2]

# The back of the skull, where the neck goes in; the head looks from there at the runner.
HEAD_AT = vec(14.2, 6.5, 23.4)
# Where the face is turned: between where the runner stops and the end of the curve before the last straight (the
# body curves in from the head's left), so the runner sees the face coming round the curve as well. The eyes
# themselves look at GAZE. Then the head is cocked a little, its crown toward the runner's left (degrees).
FACE_TOWARD = vec(5.0, -72.0, 5.0)
HEAD_TILT = 11.0
# How far the jaw stands open, in degrees.
JAW_OPEN = 32.0
# The eyes (in the head's space): the right one's centre, and their radius; the left is its mirror.
EYE = vec(3.15, 11.2, 4.1)
EYE_R = 1.42
# Which way the eye sockets open: forward and out, a little up.
EYE_AXIS = norm(vec(0.62, 0.74, 0.18))

GROUPS = ["skin", "belly", "hair", "horn", "tooth", "mouth", "rock"]


def head_frame():
    """The head's own space: x to its right, y along the snout, z up its face. It faces FACE_TOWARD, cocked."""
    eyes = HEAD_AT + vec(0, 0, 4.0)
    return Frame.looking(HEAD_AT, FACE_TOWARD - eyes, (0, 0, 1)).then(at((0, 0, 0), ry=HEAD_TILT))


def lock(points, r0, r1=0.05, strands=3, width=None, thin=(1, 0, 0), per=6, swell=0.25, frame=None, mirror=False, **_):
    """
    A flame-like lock of mane (or beard, or brow tuft): a bundle of round strands side by side along a curve, each
    swelling a little and tapering to a point, fanning apart toward the tips (the middle one longest), so it reads as
    carved hair with grooves between the strands. `thin` is the way the lock faces (its strands lie across it).
    Returns its chains, in the space the points are in.
    """
    pts = catmull(points, per)
    n = len(pts)
    t_dir, _, _ = curve_frames(pts)
    thin = norm(thin)
    across = np.array([norm(np.cross(thin, t)) for t in t_dir])
    t = np.linspace(0, 1, n)[:, None]
    if strands == 1:
        return [Chain(pts, taper(n, r0, r1, 0.8, swell), frame=frame, mirror=mirror)]
    sr = r0 / (0.35 + 0.45 * strands)
    width = width if width is not None else sr * 1.45 * (strands - 1)
    chains = []
    for k in range(strands):
        f = k / (strands - 1) - 0.5
        # Close together at the root, fanning out toward the tip; the outer strands curl a little away.
        spread = width * f * (0.8 + 0.5 * t**1.6)
        wave = np.sin(t * math.pi * 2.0 + k * 1.7) * sr * 0.25
        p = pts + across * (spread + wave) + thin * (np.abs(f) * sr * 0.6)
        keep = n - int(round(abs(f) * 2 * (n * 0.14)))
        # Thick most of the way, then drawn to a point: carved hair, not grass.
        rad = taper(keep, sr * (1.0 - 0.2 * abs(f)), r1, 2.2, swell)
        chains.append(Chain(p[:keep], rad, frame=frame, mirror=mirror))
    return chains


def eye_basis():
    """Round each eye: its axis (out of the socket), and two directions across it (out to the side, and up)."""
    v = EYE_AXIS
    u1 = norm(np.cross(v, vec(0, 0, 1)))
    if u1[0] < 0:
        u1 = -u1
    u2 = norm(np.cross(v, u1))
    if u2[2] < 0:
        u2 = -u2
    return v, u1, u2


def eye_lids(m, H):
    """Heavy lids round each eye: a thick upper one, a thinner lower one, and a crease above."""
    v, u1, u2 = eye_basis()
    centre = EYE + v * 0.35

    def arc(a0, a1, r, n=9):
        return np.array([centre + r * (math.cos(a) * u1 + math.sin(a) * u2) for a in np.radians(np.linspace(a0, a1, n))], dtype=np.float32)

    upper = catmull(arc(-15, 195, EYE_R * 1.05), 3)
    m.add(Chain(upper, taper(len(upper), 0.36, 0.36, swell=0.35), frame=H, mirror=True), k=0.35)
    lower = catmull(arc(200, 340, EYE_R * 1.02, 7), 3)
    m.add(Chain(lower, taper(len(lower), 0.26, 0.26, swell=0.3), frame=H, mirror=True), k=0.35)
    crease = catmull(arc(20, 170, EYE_R * 1.5, 7) - v * 0.3, 3)
    m.add(Chain(crease, taper(len(crease), 0.2, 0.2, swell=0.4), frame=H, mirror=True), k=0.4)


def build():
    m = Model()
    H = head_frame()
    # The lower jaw's space: from the hinge, opened down.
    hinge = (0, 6.0, -1.2)
    J = H.then(at(hinge, rx=-JAW_OPEN))

    # ----- The neck, from the body up into the head -----
    neck_pts = catmull(NECK + [tuple(H.world((0, -1.4, -2.4)))], 6)
    neck_r = np.interp(np.linspace(0, 1, len(neck_pts)), np.linspace(0, 1, len(NECK_R) + 1), NECK_R + [3.9]).astype(np.float32)
    m.add(Chain(neck_pts, neck_r), k=1.0)
    tangents, sides, ups = curve_frames(neck_pts)
    # The belly's broad plates, a flat strip down the neck's underside.
    belly = neck_pts - ups * (neck_r[:, None] * 0.8)
    m.add(Chain(belly[3:-4], neck_r[3:-4] * 0.42, flat=0.45, thin=ups[3:-4]), k=0.8, group="belly")

    # The rock the neck rises from: the same broken floating-island underside as the body's.
    m.add(Lumpy(Ellipsoid((6.6, 7.0, 5.6), at((0, -1.0, -3.8))), 0.6, 0.55, 1.0), k=2.0, group="rock")
    m.add(Lumpy(Ellipsoid((3.2, 3.6, 4.4), at((1.4, 0.0, -8.6))), 0.5, 0.7, 2.0), k=1.5, group="rock")
    m.add(Lumpy(Ellipsoid((2.2, 2.4, 3.4), at((-2.8, -2.4, -9.2))), 0.4, 0.8, 3.0), k=1.2, group="rock")

    # ----- The skull -----
    m.add(Ellipsoid((3.6, 3.6, 3.8), at((0, 1.0, 1.6)), H), k=1.5)  # back of the skull
    m.add(Ellipsoid((4.0, 4.8, 4.0), at((0, 4.4, 3.2)), H), k=1.6)  # cranium
    m.add(Ellipsoid((3.3, 3.4, 2.5), at((0, 8.0, 4.7)), H), k=1.5)  # forehead
    m.add(Ellipsoid((1.6, 2.2, 1.3), at((0, 7.6, 7.0), rx=-8), H), k=1.0)  # the chimu lump on the brow
    # Cheekbones: a ridge from under each eye back to the jaw.
    m.add(Chain(catmull([(3.0, 11.4, 2.5), (3.8, 9.0, 1.9), (4.1, 6.4, 1.3), (3.9, 4.0, 1.1)], 4), taper(13, 1.0, 1.35), frame=H, mirror=True), k=1.0)
    m.add(Ellipsoid((1.9, 2.8, 2.6), at((3.4, 5.0, -0.5)), H, mirror=True), k=1.5)  # jaw muscles

    # The snout: long and square, the bridge ridged with plates, dipping before the nose.
    m.add(Ellipsoid((3.0, 3.1, 2.4), at((0, 11.6, 1.9)), H), k=1.8)
    m.add(Ellipsoid((2.7, 3.1, 2.0), at((0, 14.6, 1.5)), H), k=1.8)
    m.add(Ellipsoid((2.5, 2.5, 1.9), at((0, 17.4, 1.5)), H), k=1.6)
    m.add(Chain(catmull([(0, 9.6, 5.3), (0, 12.4, 4.1), (0, 15.5, 3.5), (0, 17.5, 3.7)], 5), taper(16, 1.05, 0.75), frame=H), k=1.0)
    for y, z in ((11.0, 4.75), (12.4, 4.3), (13.8, 3.95), (15.2, 3.75), (16.5, 3.75)):
        m.add(Ellipsoid((0.75, 0.6, 0.38), at((0, y, z), rx=-12), H), k=0.3)
    # A ridge each side from the nostril back to the eye.
    m.add(Chain(catmull([(1.9, 18.1, 3.15), (2.4, 15.6, 2.95), (2.9, 13.2, 3.1), (3.15, 11.9, 3.4)], 4), taper(13, 0.5, 0.6), frame=H, mirror=True), k=0.7)
    # The nose: a broad pad and two wings, turned up at the tip.
    m.add(Ellipsoid((1.6, 1.15, 0.8), at((0, 18.6, 3.3)), H), k=0.6)
    m.add(Ellipsoid((1.25, 1.35, 0.85), at((1.55, 19.0, 3.05), rz=-15, ry=12), H, mirror=True), k=0.6)
    # The upper lip: a thick rolled edge from the corner of the mouth to under the nose, curling up in front.
    lip = [(3.4, 7.6, -0.9), (3.2, 10.0, -0.75), (3.0, 13.0, -0.7), (2.85, 15.6, -0.55), (2.6, 18.0, -0.2), (1.9, 19.9, 0.3), (0.8, 20.6, 0.75), (0.0, 20.75, 0.85)]
    m.add(Chain(catmull(lip, 5), taper(36, 0.7, 0.85), frame=H, mirror=True), k=0.6)
    # A curl at each corner of the mouth.
    m.add(Torus(0.6, 0.28, at((3.55, 7.3, -0.8), ry=90), H, mirror=True), k=0.4)

    # The cheeks closing the back of the mouth, and the throat under the skull.
    m.add(Ellipsoid((1.6, 2.2, 2.3), at((3.3, 6.4, -1.9)), H, mirror=True), k=1.1)
    m.add(Ellipsoid((3.0, 3.6, 3.0), at((0, 4.0, -2.6)), H), k=2.0)

    # ----- The lower jaw (opened) -----
    m.add(Ellipsoid((3.3, 4.6, 1.7), at((0, 3.8, -1.3)), J), k=1.8)
    m.add(Ellipsoid((2.8, 4.2, 1.45), at((0, 8.2, -1.15)), J), k=1.8)
    m.add(Ellipsoid((2.25, 3.2, 1.3), at((0, 11.8, -0.95)), J), k=1.5)
    m.add(Ellipsoid((2.0, 1.7, 1.45), at((0, 13.8, -0.85)), J), k=1.1)  # chin
    jaw_lip = [(3.2, 1.2, -0.1), (2.95, 5.0, 0.0), (2.55, 9.4, 0.1), (1.95, 12.8, 0.2), (0.9, 14.4, 0.3), (0.0, 14.7, 0.35)]
    m.add(Chain(catmull(jaw_lip, 5), taper(26, 0.58, 0.55), frame=J, mirror=True), k=0.5)
    # A ridge along each side of the jaw.
    m.add(Chain(catmull([(3.0, 1.0, -1.6), (2.8, 5.0, -1.7), (2.3, 9.5, -1.5), (1.6, 13.0, -1.2)], 4), taper(13, 0.55, 0.4), frame=J, mirror=True), k=0.8)

    # ----- Carving: the mouth, the nostrils, the eye sockets -----
    mouth_mid = H.then(at(hinge, rx=-JAW_OPEN / 2))
    m.carve(Ellipsoid((2.35, 6.4, 1.6), at((0, 6.6, -0.2)), mouth_mid), k=0.9, group="mouth")
    m.carve(Ellipsoid((2.0, 5.6, 0.9), at((0, 7.4, 0.55)), J), k=0.6, group="mouth")  # the jaw's trough
    m.carve(Ellipsoid((0.55, 0.85, 0.42), at((1.6, 19.75, 3.55), rx=40, ry=20, rz=-12), H, mirror=True), k=0.25, group="mouth")
    m.carve(Ellipsoid((EYE_R + 0.08,) * 3, at(tuple(EYE)), H, mirror=True), k=0.3, group="mouth")

    # ----- Around the eyes: lids, and heavy brows with flame crests -----
    eye_lids(m, H)
    brow = EYE + vec(-0.35, -0.5, 1.65)
    m.add(Ellipsoid((1.55, 2.6, 0.9), at(tuple(brow), rx=-6, ry=22), H, mirror=True), k=0.8)
    for off, s in ((vec(-0.7, 0.7, 0.1), 1.0), (vec(0.0, -0.2, 0.2), 0.88), (vec(0.65, -1.1, 0.0), 0.75)):
        b = brow + off
        pts = [b, b + vec(0.3, -1.0, 1.3) * s, b + vec(0.9, -2.6, 2.3) * s, b + vec(1.6, -4.4, 2.7) * s, b + vec(2.2, -6.0, 2.3) * s, b + vec(2.4, -6.7, 1.5) * s]
        for c in lock(pts, 0.95 * s, strands=3, thin=(0.85, 0.15, 0.5), per=5, frame=H, mirror=True):
            m.add(c, k=0.18, group="hair")
    # The nostrils' curling rims.
    scroll = catmull([(0.95, 19.2, 3.75), (1.3, 20.35, 3.75), (2.05, 20.4, 3.55), (2.5, 19.7, 3.3), (2.4, 18.9, 3.2), (2.0, 18.7, 3.35)], 4)
    m.add(Chain(scroll, taper(len(scroll), 0.26, 0.2, swell=0.3), frame=H, mirror=True), k=0.2)

    # ----- Teeth and tongue -----
    # Upper: two great fangs behind the nose, small front teeth, a row along each side.
    m.add(Chain(catmull([(2.2, 17.8, -0.3), (2.2, 17.7, -1.9), (1.95, 17.1, -3.3)], 4), taper(9, 0.55, 0.05), frame=H, mirror=True), k=0.15, group="tooth")
    for x, y in ((0.45, 20.1), (1.3, 19.7)):
        m.add(Chain([(x, y, 0.1), (x, y - 0.1, -1.3)], [0.28, 0.06], frame=H, mirror=True), k=0.1, group="tooth")
    for y in np.arange(8.6, 16.6, 1.15):
        x = 2.95 - 0.045 * (y - 8.6)
        m.add(Chain([(x, y, -0.5), (x, y + 0.05, -1.45)], [0.25, 0.05], frame=H, mirror=True), k=0.1, group="tooth")
    # Lower: two fangs at the chin, a row along each side.
    m.add(Chain(catmull([(1.8, 13.4, 0.1), (1.85, 13.6, 1.4), (1.65, 14.0, 2.8)], 4), taper(9, 0.48, 0.05), frame=J, mirror=True), k=0.15, group="tooth")
    for y in np.arange(2.4, 12.4, 1.15):
        x = 2.75 - 0.07 * y
        m.add(Chain([(x, y, 0.1), (x, y + 0.05, 0.95)], [0.23, 0.05], frame=J, mirror=True), k=0.1, group="tooth")
    # The tongue: out over the lower teeth and curling up.
    tongue = catmull([(0, 4.0, -0.3), (0, 8.0, -0.1), (0, 12.0, 0.3), (0, 15.2, 1.1), (0, 17.0, 2.3), (0, 17.5, 3.6), (0, 17.0, 4.4), (0, 16.2, 4.3)], 5)
    m.add(Chain(tongue, taper(len(tongue), 1.05, 0.36), frame=J, flat=0.42, thin=(0, 0, 1)), k=0.5, group="mouth")

    # ----- Horns: deer antlers sweeping back and out, with tines -----
    horn = catmull([(2.0, 5.0, 6.2), (2.5, 3.8, 8.4), (3.3, 1.9, 10.2), (4.3, -0.8, 11.6), (5.3, -4.0, 12.4), (5.9, -7.4, 12.5), (6.0, -10.6, 13.3), (5.6, -12.6, 14.6)], 5)
    m.add(Chain(horn, taper(len(horn), 1.3, 0.2, 0.7), frame=H, mirror=True), k=0.8, group="horn")
    for pts, r0 in (
        ([(3.3, 1.9, 10.2), (3.5, 2.8, 11.8), (3.6, 3.8, 13.2), (3.4, 4.5, 14.3)], 0.65),
        ([(5.3, -4.0, 12.4), (6.0, -3.6, 14.0), (6.4, -2.8, 15.6), (6.3, -2.1, 16.7)], 0.55),
        ([(5.9, -8.6, 12.7), (6.9, -8.8, 14.0), (7.6, -8.5, 15.2)], 0.4),
    ):
        c = catmull(pts, 5)
        m.add(Chain(c, taper(len(c), r0, 0.12), frame=H, mirror=True), k=0.35, group="horn")
    # The burr at each antler's root.
    m.add(Torus(1.15, 0.36, at((2.25, 4.35, 7.2), rx=-30, ry=12), H, mirror=True), k=0.3, group="horn")

    # ----- Ears: a cow's, cupped, pointing back -----
    ear = catmull([(3.5, 3.6, 5.2), (4.6, 2.5, 6.0), (5.6, 1.1, 6.4), (6.2, -0.1, 6.2)], 4)
    m.add(Chain(ear, np.array([0.8, 0.95, 1.0, 0.95, 0.85, 0.7, 0.55, 0.4, 0.28, 0.2, 0.15, 0.12, 0.1], dtype=np.float32), frame=H, mirror=True, flat=0.38, thin=(0.25, 0.35, 0.9)), k=0.6)

    # ----- The mane: a fan of flames round the back of the face, sweeping back -----
    for layer, (y0, ring, length, r0, count) in enumerate(((5.6, 4.1, 1.0, 1.15, 7), (7.4, 3.6, 0.7, 0.85, 6))):
        for i, theta in enumerate(np.radians(np.linspace(-62, 78, count))):
            out = vec(math.cos(theta), 0, math.sin(theta))
            swirl = vec(-math.sin(theta), 0, math.cos(theta)) * (0.5 if i % 2 else -0.5)
            root = vec(0, y0, 1.3) + vec(ring * math.cos(theta), 0, ring * 0.9 * math.sin(theta))
            back = vec(0, -1, 0)
            L = length * (1.0 + 0.12 * math.sin(i * 2.3 + layer))
            pts = [
                root,
                root + out * 1.5 * L + back * 1.0 * L,
                root + out * 3.0 * L + back * 3.0 * L + swirl * 0.6 * L,
                root + out * 4.2 * L + back * 5.4 * L - swirl * 0.3 * L,
                root + out * 4.7 * L + back * 7.4 * L + swirl * 0.5 * L,
                root + out * 4.3 * L + back * 8.4 * L + swirl * 1.2 * L,
            ]
            # Each lock grows from a root that melts into the skin; its strands stay crisp.
            m.add(Ellipsoid((r0 * 0.9, r0 * 1.3, r0 * 0.9), at(tuple(root + out * 0.4)), H, mirror=True), k=0.5, group="hair")
            for c in lock(pts, r0 * 1.15, strands=4 if layer == 0 else 3, thin=out, frame=H, mirror=True):
                m.add(c, k=0.16, group="hair")

    # ----- The beard: locks down from the chin, swept back -----
    for pts, r0, mirror in (
        ([(0.0, 13.3, -1.9), (0.0, 12.5, -3.7), (0.0, 11.0, -5.4), (0.0, 9.2, -6.5), (0.0, 7.8, -6.7), (0.0, 7.0, -6.1)], 0.85, False),
        ([(1.2, 12.8, -1.8), (1.7, 11.8, -3.6), (2.1, 10.0, -5.0), (2.3, 8.2, -5.7), (2.1, 7.0, -5.4)], 0.75, True),
        ([(2.3, 11.0, -1.9), (2.9, 9.8, -3.3), (3.3, 8.0, -4.2), (3.4, 6.4, -4.4)], 0.65, True),
    ):
        for c in lock(pts, r0 * 1.1, strands=3, thin=(1.0, 0.0, 0.0), frame=J, mirror=mirror):
            m.add(c, k=0.16, group="hair")

    # ----- Whiskers: long barbels from the upper lip, trailing back past the cheeks and curling -----
    whisker = catmull(
        [(2.3, 17.8, 0.9), (4.6, 18.6, 1.4), (7.0, 18.0, 1.2), (9.6, 15.6, 0.2), (11.6, 12.0, -1.2), (12.6, 8.0, -2.0), (12.8, 4.0, -1.8), (12.0, 1.2, -0.6), (10.8, 0.4, 0.6), (10.2, 1.4, 1.4), (10.6, 2.4, 1.6)],
        5,
    )
    m.add(Chain(whisker, taper(len(whisker), 0.52, 0.14, 0.7), frame=H, mirror=True), k=0.35, group="hair")

    # ----- The mane down the neck's back, and a collar of it where the neck leaves the body -----
    n = len(neck_pts)
    for i in range(6, n - 8, 3):
        c, t, s, u, r = neck_pts[i], tangents[i], sides[i], ups[i], neck_r[i]
        for side in (-1, 1):
            root = c + u * (r * 0.8) + s * (side * r * 0.32)
            out = norm(u * 0.8 + s * side * 0.6)
            pts = [root, root + out * 1.6 - t * 1.2, root + out * 3.0 - t * 3.0, root + out * 3.6 - t * 5.0, root + out * 3.2 - t * 6.4]
            for ch in lock(pts, 1.05, strands=3, thin=s * side, per=5):
                m.add(ch, k=0.16, group="hair")
    for a in np.radians(np.arange(-110, 111, 22)):
        c, t, s, u, r = neck_pts[4], tangents[4], sides[4], ups[4], neck_r[4]
        out = norm(u * math.cos(a) + s * math.sin(a))
        root = c + out * (r * 0.95)
        pts = [root, root + out * 1.4 - t * 1.2, root + out * 2.0 - t * 3.0, root + out * 1.8 - t * 4.6]
        for ch in lock(pts, 0.95, strands=3, thin=out, per=4):
            m.add(ch, k=0.16, group="hair")
    return m


def eye_centres():
    """The eyes' centres in the model, right then left."""
    h = head_frame()
    return [h.world(EYE), h.world(EYE * vec(-1, 1, 1))]


# ---------- Blender ----------


def to_mesh(points, quads, name):
    """A Blender mesh from numpy points and quads, faces turned outward."""
    p = points.astype(np.float32)
    q = quads.astype(np.int32)
    # Signed volume: if negative, the quads wind inward; turn them round.
    a, b, c = p[q[:, 0]], p[q[:, 1]], p[q[:, 2]]
    if np.einsum("ij,ij->i", a, np.cross(b, c)).sum() < 0:
        q = q[:, ::-1].copy()
    me = bpy.data.meshes.new(name)
    me.vertices.add(len(p))
    me.vertices.foreach_set("co", p.ravel())
    me.loops.add(len(q) * 4)
    me.loops.foreach_set("vertex_index", q.ravel())
    me.polygons.add(len(q))
    me.polygons.foreach_set("loop_start", np.arange(0, len(q) * 4, 4, dtype=np.int32))
    me.update(calc_edges=True)
    me.shade_smooth()
    obj = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(obj)
    return obj


def colour_groups(obj, model):
    """A colour per group on the vertices, to see the parts in the preview."""
    me = obj.data
    co = np.empty(len(me.vertices) * 3, dtype=np.float32)
    me.vertices.foreach_get("co", co)
    which = model.groups(co.reshape(-1, 3), GROUPS)
    palette = np.array(
        [(0.55, 0.55, 0.52), (0.75, 0.7, 0.55), (0.45, 0.6, 0.45), (0.6, 0.45, 0.3), (0.95, 0.92, 0.85), (0.5, 0.15, 0.15), (0.35, 0.3, 0.25)],
        dtype=np.float32,
    )
    col = np.concatenate([palette[which], np.ones((len(which), 1), np.float32)], axis=1)
    attr = me.color_attributes.new("group", "FLOAT_COLOR", "POINT")
    attr.data.foreach_set("color", col.ravel())
    return which


def body_stub():
    """A plain stand-in for the end of the body, for the preview: a tube of the body's radius along y, and a road."""
    bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=BODY_R, depth=90, location=(0, -45, 0), rotation=(math.pi / 2, 0, 0))
    return bpy.context.active_object


def render_views(folder, target, only=None, workbench=True):
    """Pictures from a few places round the statue: shape views (the parts coloured), or with its own materials."""
    scene = bpy.context.scene
    if workbench:
        scene.render.engine = "BLENDER_WORKBENCH"
        scene.display.shading.light = "STUDIO"
        scene.display.shading.color_type = "VERTEX"
        scene.display.shading.show_cavity = True
        scene.display.shading.cavity_type = "BOTH"
        scene.display.shading.show_shadows = True
    scene.render.resolution_x = 1280
    scene.render.resolution_y = 720
    cam = bpy.data.cameras.new("cam")
    cam_obj = bpy.data.objects.new("cam", cam)
    bpy.context.collection.objects.link(cam_obj)
    scene.camera = cam_obj
    h = head_frame()
    face = h.world((0, 12, 3))
    views = {
        # Where the runner stops, looking at the face (the game's field of view is 70 degrees up and down).
        "runner": (GAZE, target, 70, True),
        # In front of the face, close.
        "face": (h.world((0, 42, 6)), face, 40, True),
        # Three-quarter, from the runner's right.
        "three_quarter": (h.world((26, 30, 8)), h.world((0, 8, 1)), 45, True),
        # The head side on.
        "profile": (h.world((44, 8, 4)), h.world((0, 6, 2)), 40, True),
        # The whole statue from off to the side, as from the loop.
        "overview": (vec(70, -55, 30), vec(6, 2, 8), 45, True),
        # Straight from the right side, and from far down the road.
        "side": (vec(110, 0, 14), vec(0, 0, 14), 30, True),
        "approach": (vec(0, -160, BODY_R + EYE_HEIGHT), vec(6, 0, 16), 30, True),
    }
    for name, (pos, look, fov, _) in views.items():
        if only and name not in only:
            continue
        cam_obj.location = tuple(float(v) for v in pos)
        d = norm(np.asarray(look) - np.asarray(pos))
        cam_obj.rotation_euler = (math.atan2(math.hypot(d[0], d[1]), -d[2]), 0, math.atan2(d[1], d[0]) - math.pi / 2)
        cam.angle = math.radians(fov) if name != "runner" else math.radians(fov) * 1280 / 720
        cam.sensor_fit = "VERTICAL" if name == "runner" else "AUTO"
        if name == "runner":
            cam.angle = math.radians(fov)
        scene.render.filepath = os.path.join(folder, f"{name}.png")
        bpy.ops.render.render(write_still=True)
        print("rendered", scene.render.filepath, flush=True)


# ---------- Export: the stone, baked ----------

# The body's stone and moss (tools/blender/serpent.py), so the head is the same statue.
STONE = (0.27, 0.25, 0.22)
STONE_COOL = (0.21, 0.205, 0.195)
STONE_WARM = (0.32, 0.27, 0.2)
STONE_PALE = (0.4, 0.38, 0.34)
ROCK = (0.17, 0.155, 0.135)
MOSS_DARK = (0.03, 0.055, 0.01)
MOSS = (0.085, 0.13, 0.018)
GRASS = (0.16, 0.21, 0.03)

# Each group's stone: colour, roughness, and whether it is carved with scales.
LOOK = {
    "skin": (STONE, 0.86, 1.0),
    "belly": (STONE_PALE, 0.8, 0.0),
    "hair": (STONE_COOL, 0.9, 0.0),
    "horn": (STONE_WARM, 0.78, 0.0),
    "tooth": ((0.5, 0.47, 0.41), 0.6, 0.0),
    "mouth": ((0.075, 0.06, 0.055), 0.9, 0.0),
    "rock": (ROCK, 0.95, 0.0),
}

# Voxel size of the carved surface baked from, and the game mesh's triangles (near, and far off).
HIGH_VOXEL = float(os.environ.get("HEAD_VOXEL", "0.07"))
NEAR_TRIANGLES = int(os.environ.get("HEAD_NEAR_TRIANGLES", "150000"))
FAR_TRIANGLES = 18000
# Textures: colour and normals (the roughness is half this, see stone_bake.py), and the eyes'.
TEXTURE = int(os.environ.get("HEAD_TEXTURE", "4096"))
EYE_TEXTURE = 512
# The eyes: amber inlays with a slit pupil.
IRIS = (0.85, 0.42, 0.06)
IRIS_DEEP = (0.35, 0.09, 0.02)


def select_only(obj):
    for o in bpy.context.selected_objects:
        o.select_set(False)
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj


def apply_modifier(obj, kind, **settings):
    mod = obj.modifiers.new(kind.lower(), kind)
    for key, value in settings.items():
        setattr(mod, key, value)
    select_only(obj)
    bpy.ops.object.modifier_apply(modifier=mod.name)


def triangles(obj):
    return sum(len(p.vertices) - 2 for p in obj.data.polygons)


def weather(obj):
    """The stone's surface worn uneven: a gentle, broad lumpiness pushed in and out along the normals."""
    tex = bpy.data.textures.new("weather", "CLOUDS")
    tex.noise_scale = 1.6
    tex.noise_depth = 3
    apply_modifier(obj, "DISPLACE", texture=tex, strength=0.07, mid_level=0.5, texture_coords="GLOBAL")


def paint(obj, model):
    """Each vertex's stone (colour, roughness) and whether it is scaled, from the group it belongs to."""
    me = obj.data
    co = np.empty(len(me.vertices) * 3, dtype=np.float32)
    me.vertices.foreach_get("co", co)
    which = model.groups(co.reshape(-1, 3), GROUPS)
    colours = np.array([LOOK[g][0] for g in GROUPS], dtype=np.float32)
    rough = np.array([LOOK[g][1] for g in GROUPS], dtype=np.float32)
    scaly = np.array([LOOK[g][2] for g in GROUPS], dtype=np.float32)
    col = np.concatenate([colours[which], np.ones((len(which), 1), np.float32)], axis=1)
    me.color_attributes.new("colour", "FLOAT_COLOR", "POINT").data.foreach_set("color", col.ravel())
    me.attributes.new("rough", "FLOAT", "POINT").data.foreach_set("value", rough[which])
    me.attributes.new("scaly", "FLOAT", "POINT").data.foreach_set("value", scaly[which])


class Nodes:
    """A little help building a node tree."""

    def __init__(self, mat):
        self.nodes, self.links = mat.node_tree.nodes, mat.node_tree.links

    def new(self, kind, **inputs):
        n = self.nodes.new(kind)
        for k, v in inputs.items():
            self.set(n.inputs[k], v)
        return n

    def set(self, sock, v):
        if hasattr(v, "bl_idname") or hasattr(v, "is_output"):
            self.links.new(v, sock)
        else:
            sock.default_value = v

    def math(self, op, a, b=0.0, clamp=False):
        n = self.nodes.new("ShaderNodeMath")
        n.operation = op
        n.use_clamp = clamp
        self.set(n.inputs[0], a)
        self.set(n.inputs[1], b)
        return n.outputs[0]

    def ramp(self, v, lo, hi, out_lo=0.0, out_hi=1.0):
        n = self.nodes.new("ShaderNodeMapRange")
        n.clamp = True
        n.interpolation_type = "SMOOTHSTEP"
        self.set(n.inputs["Value"], v)
        n.inputs["From Min"].default_value = lo
        n.inputs["From Max"].default_value = hi
        n.inputs["To Min"].default_value = out_lo
        n.inputs["To Max"].default_value = out_hi
        return n.outputs[0]

    def mix(self, a, b, fac):
        n = self.nodes.new("ShaderNodeMix")
        n.data_type = "RGBA"
        self.set(n.inputs[0], fac)
        self.set(n.inputs[6], a if not isinstance(a, tuple) else (*a, 1.0))
        self.set(n.inputs[7], b if not isinstance(b, tuple) else (*b, 1.0))
        return n.outputs[2]

    def noise(self, vec, scale, detail=4.0):
        n = self.nodes.new("ShaderNodeTexNoise")
        n.inputs["Scale"].default_value = scale
        n.inputs["Detail"].default_value = detail
        self.set(n.inputs["Vector"], vec)
        return n.outputs["Fac"]

    def voronoi(self, vec, scale, feature="F1", output="Distance"):
        n = self.nodes.new("ShaderNodeTexVoronoi")
        n.feature = feature
        n.inputs["Scale"].default_value = scale
        self.set(n.inputs["Vector"], vec)
        return n.outputs[output]


def stone_material():
    """
    The look baked into the head: each part's stone, a grain over it, scales carved on the skin, dark in the
    crevices, moss on what faces the sky and in its hollows, pale lichen spots; and the relief of the scales and of
    pitted stone.
    """
    mat = bpy.data.materials.new("head_stone")
    mat.use_nodes = True
    mat.node_tree.nodes.clear()
    n = Nodes(mat)
    out = n.new("ShaderNodeOutputMaterial")
    bsdf = n.new("ShaderNodeBsdfPrincipled")
    n.links.new(bsdf.outputs[0], out.inputs[0])
    coord = n.new("ShaderNodeTexCoord").outputs["Object"]
    geo = n.new("ShaderNodeNewGeometry")
    up = n.new("ShaderNodeSeparateXYZ")
    n.links.new(geo.outputs["Normal"], up.inputs[0])
    colour = n.new("ShaderNodeAttribute")
    colour.attribute_name = "colour"
    rough = n.new("ShaderNodeAttribute")
    rough.attribute_name = "rough"
    scaly = n.new("ShaderNodeAttribute")
    scaly.attribute_name = "scaly"

    # Grain: each patch of stone a little lighter or darker, cooler or warmer.
    grain = n.noise(coord, 0.45, 3.0)
    base = n.mix(colour.outputs["Color"], STONE_WARM, n.ramp(grain, 0.4, 0.7, 0.0, 0.3))
    base = n.mix(base, STONE_COOL, n.ramp(n.noise(coord, 1.4, 3.0), 0.45, 0.7, 0.0, 0.25))

    # Scales: domed plates with sunken seams, on the skin only.
    edge = n.voronoi(coord, 1.7, "DISTANCE_TO_EDGE")
    seam = n.math("MULTIPLY", n.ramp(edge, 0.0, 0.07, 1.0, 0.0), scaly.outputs["Fac"])
    base = n.mix(base, STONE_PALE, n.math("MULTIPLY", n.ramp(edge, 0.06, 0.25), n.math("MULTIPLY", scaly.outputs["Fac"], 0.25)))
    base = n.mix(base, (0.09, 0.085, 0.075), n.math("MULTIPLY", seam, 0.45))

    # Moss: on what faces the sky, in patches, and creeping into the hollows.
    patches = n.noise(coord, 0.35, 6.0)
    sky = n.ramp(up.outputs["Z"], 0.25, 0.85)
    moss_amount = n.math("MULTIPLY", sky, n.ramp(patches, 0.42, 0.6))
    moss = n.mix(MOSS_DARK, MOSS, n.noise(coord, 1.3, 4.0))
    moss = n.mix(moss, GRASS, n.ramp(n.noise(coord, 3.1, 3.0), 0.55, 0.75))
    base = n.mix(base, moss, moss_amount)

    # Lichen: pale spots here and there.
    spots = n.ramp(n.voronoi(coord, 2.6), 0.18, 0.1)
    lichen = n.math("MULTIPLY", spots, n.ramp(n.noise(coord, 0.6, 2.0), 0.55, 0.7))
    base = n.mix(base, (0.48, 0.46, 0.36), n.math("MULTIPLY", lichen, 0.5))
    n.links.new(base, bsdf.inputs["Base Color"])

    n.links.new(n.math("ADD", rough.outputs["Fac"], n.math("MULTIPLY", moss_amount, 0.1), clamp=True), bsdf.inputs["Roughness"])

    # Relief: the scales domed, their seams sunk; the stone pitted all over.
    dome = n.math("MULTIPLY", n.ramp(edge, 0.0, 0.3), scaly.outputs["Fac"])
    pits = n.math("MULTIPLY", n.ramp(n.voronoi(coord, 9.0), 0.0, 0.25), 0.25)
    height = n.math("ADD", n.math("ADD", dome, pits), n.math("MULTIPLY", n.noise(coord, 6.0, 8.0), 0.25))
    bump = n.new("ShaderNodeBump", Strength=0.55, Distance=0.1)
    n.links.new(height, bump.inputs["Height"])
    n.links.new(bump.outputs[0], bsdf.inputs["Normal"])
    return mat


def game_mesh(high, name, tris):
    """A lighter copy of the carved surface for the game, unwrapped for its textures."""
    me = high.data.copy()
    obj = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(obj)
    for attr in ("colour", "rough", "scaly"):
        if attr in me.attributes:
            me.attributes.remove(me.attributes[attr])
    apply_modifier(obj, "DECIMATE", ratio=min(1.0, tris / max(1, triangles(obj))))
    me.validate()
    me.shade_smooth()
    print(f"{name}: {triangles(obj)} triangles", flush=True)
    return obj


def bake_ao_into(low, size):
    """Ambient occlusion on the game mesh, multiplied into its baked colour, so hollows stay dark in any light."""
    scene = bpy.context.scene
    scene.world = scene.world or bpy.data.worlds.new("world")
    scene.world.light_settings.distance = 4.0
    scene.cycles.samples = 96
    mat = low.data.materials[0]
    img = bpy.data.images.new("head_ao", size, size)
    img.colorspace_settings.name = "Non-Color"
    node = mat.node_tree.nodes.new("ShaderNodeTexImage")
    node.image = img
    mat.node_tree.nodes.active = node
    select_only(low)
    bpy.ops.object.bake(type="AO", margin=8, use_clear=True)
    mat.node_tree.nodes.remove(node)
    colour = bpy.data.images["head_base_color"]
    w, h = colour.size
    ao = np.array(img.pixels[:], dtype=np.float32).reshape(size, size, 4)[:, :, 0]
    # Smooth away the bake's sampling noise (occlusion is soft anyway): a few box blurs, then up to the colour's size.
    for _ in range(3):
        for axis in (0, 1):
            ao = (np.roll(ao, -2, axis) + np.roll(ao, -1, axis) + ao + np.roll(ao, 1, axis) + np.roll(ao, 2, axis)) / 5
    ao = np.repeat(np.repeat(ao, w // size, axis=0), h // size, axis=1)
    px = np.array(colour.pixels[:], dtype=np.float32).reshape(h, w, 4)
    px[:, :, :3] *= (0.35 + 0.65 * ao)[:, :, None]
    colour.pixels[:] = px.ravel()
    colour.pack()
    bpy.data.images.remove(img)
    print("baked ao", flush=True)


def eye_material():
    """The eyes: polished amber inlays, a slit pupil, glowing faintly (the game sets how much)."""
    size = EYE_TEXTURE
    # Each eye is a UV sphere whose pole looks out: v runs from the back (0) to the front (1).
    u = (np.arange(size) + 0.5) / size
    v = (np.arange(size // 2) + 0.5) / (size // 2)
    uu, vv = np.meshgrid(u, v)
    theta = np.pi * (1 - vv)  # angle from the front
    phi = 2 * np.pi * uu
    across = np.sin(theta) * np.cos(phi)
    r = np.sin(theta) * (vv > 0.5)
    iris = (theta < 1.15).astype(np.float32)
    ring = np.clip((theta - 0.35) / 0.8, 0, 1)
    rgb = np.zeros((size // 2, size, 3), np.float32)
    deep, bright = np.array(IRIS_DEEP), np.array(IRIS)
    rgb[:] = np.array((0.05, 0.045, 0.04))
    iris_rgb = bright[None, None, :] * (1 - ring[..., None]) + deep[None, None, :] * ring[..., None]
    rgb = rgb * (1 - iris[..., None]) + iris_rgb * iris[..., None]
    pupil = ((np.abs(across) < 0.09 * np.clip(1 - r / 0.75, 0.15, 1)) & (r < 0.7) & (vv > 0.5)).astype(np.float32)
    rgb = rgb * (1 - pupil[..., None]) + 0.01 * pupil[..., None]
    glow = rgb * iris[..., None] * (1 - pupil[..., None])

    def image(name, px):
        img = bpy.data.images.new(name, size, size // 2)
        img.pixels[:] = np.concatenate([px, np.ones(px.shape[:2] + (1,), np.float32)], axis=2).ravel()
        img.pack()
        return img

    mat = bpy.data.materials.new("head_eyes")
    mat.use_nodes = True
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    bsdf = nodes["Principled BSDF"]
    base = nodes.new("ShaderNodeTexImage")
    base.image = image("head_eyes_color", rgb)
    links.new(base.outputs[0], bsdf.inputs["Base Color"])
    emit = nodes.new("ShaderNodeTexImage")
    emit.image = image("head_eyes_glow", glow)
    links.new(emit.outputs[0], bsdf.inputs["Emission Color"])
    bsdf.inputs["Emission Strength"].default_value = 1.0
    bsdf.inputs["Roughness"].default_value = 0.22
    return mat


def make_eyes():
    """Two inlaid eyes, each turned to look at where the runner stops."""
    mat = eye_material()
    h = head_frame()
    right = h.axes[:, 0]
    eyes = []
    for name, centre in zip(("eye_r", "eye_l"), eye_centres()):
        bpy.ops.mesh.primitive_uv_sphere_add(radius=EYE_R, segments=48, ring_count=24)
        obj = bpy.context.active_object
        obj.name = name
        obj.data.name = name
        obj.data.materials.append(mat)
        obj.data.shade_smooth()
        look = norm(GAZE - centre)
        x = norm(right - look * float(right @ look))
        y = np.cross(look, x)
        m = np.eye(4)
        m[:3, 0], m[:3, 1], m[:3, 2], m[:3, 3] = x, y, look, centre
        from mathutils import Matrix

        obj.matrix_world = Matrix(m.tolist())
        eyes.append(obj)
    return eyes


def export(out_path, model):
    t0 = time.time()
    points, quads = model.mesh(HIGH_VOXEL)
    high = to_mesh(points, quads, "head_high")
    del points, quads
    print(f"carved: {len(high.data.polygons)} faces ({time.time() - t0:.0f}s)", flush=True)
    weather(high)
    paint(high, model)
    print(f"painted ({time.time() - t0:.0f}s)", flush=True)
    high.data.materials.append(stone_material())

    low = game_mesh(high, "head", NEAR_TRIANGLES)
    low.data.materials.append(bpy.data.materials.new("head"))
    low.data.materials[0].use_nodes = True
    smart_unwrap(low)
    print(f"unwrapped ({time.time() - t0:.0f}s)", flush=True)
    bake(low, low.data.materials[0], (TEXTURE, TEXTURE), "head", sources=(high,))
    bake_ao_into(low, TEXTURE // 2)
    print(f"baked ({time.time() - t0:.0f}s)", flush=True)

    far = game_mesh(low, "head_far", FAR_TRIANGLES)
    far.data.materials.clear()
    far.data.materials.append(low.data.materials[0])
    eyes = make_eyes()
    gaze = bpy.data.objects.new("gaze", None)
    bpy.context.collection.objects.link(gaze)
    gaze.location = tuple(float(v) for v in (eye_centres()[0] + eye_centres()[1]) / 2)

    bpy.data.objects.remove(high)
    for o in bpy.context.selected_objects:
        o.select_set(False)
    for o in [low, far, gaze, *eyes]:
        o.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_extras=True,
        export_tangents=True,
        export_image_format="JPEG",
        export_jpeg_quality=88,
        export_apply=False,
    )
    print(f"exported {out_path} ({time.time() - t0:.0f}s)", flush=True)
    return low, eyes


def render_look(folder, objs):
    """The baked statue in a low, warm sun and a dusk sky, from where the runner stops and from the side."""
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 64
    scene.cycles.use_denoising = True
    scene.world.use_nodes = True
    bg = scene.world.node_tree.nodes["Background"]
    bg.inputs["Color"].default_value = (0.45, 0.4, 0.55, 1)
    bg.inputs["Strength"].default_value = 0.8
    sun = bpy.data.lights.new("sun", "SUN")
    sun.energy = 3.0
    sun.color = (1.0, 0.72, 0.5)
    sun_obj = bpy.data.objects.new("sun", sun)
    bpy.context.collection.objects.link(sun_obj)
    sun_obj.rotation_euler = (math.radians(75), 0, math.radians(150))
    body_stub()
    render_views(folder, head_frame().world((0, 10, 3)), only=("runner", "face", "three_quarter", "overview", "approach"), workbench=False)


def main():
    args = sys.argv[sys.argv.index("--") + 1 :]
    mode = args[0]
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete()
    t0 = time.time()
    model = build()
    print(f"built {len(model.steps)} steps in {time.time() - t0:.1f}s", flush=True)
    if mode == "preview":
        folder = args[1]
        voxel = float(args[2]) if len(args) > 2 else 0.14
        points, quads = model.mesh(voxel)
        print(f"meshed in {time.time() - t0:.1f}s", flush=True)
        obj = to_mesh(points, quads, "head")
        colour_groups(obj, model)
        print(f"coloured in {time.time() - t0:.1f}s", flush=True)
        for c in eye_centres():
            bpy.ops.mesh.primitive_uv_sphere_add(radius=EYE_R, location=tuple(float(v) for v in c), segments=32, ring_count=16)
            bpy.context.active_object.data.color_attributes.new("group", "FLOAT_COLOR", "POINT")
        stub = body_stub()
        stub.data.color_attributes.new("group", "FLOAT_COLOR", "POINT")
        h = head_frame()
        render_views(folder, h.world((0, 10, 3)))
    elif mode == "export":
        export(args[1], model)
        if len(args) > 2:
            render_look(args[2], None)


main()
