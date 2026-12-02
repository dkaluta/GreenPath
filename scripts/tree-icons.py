"""
Draws the street trees' crown icons for the map (client/public/map/):
irregular polygons, as the final map design in Figma has the crowns, and
the pale notches on them. Signed distance fields, so the map colours them
from the --map-* tokens (MapLibre's SDF icons: the edge at 192 of 255,
8 px of falloff). 128 px, drawn at a pixel ratio of 2.

    python3 scripts/tree-icons.py
"""
import math
from pathlib import Path

import numpy as np
from PIL import Image

SIZE = 128
CROWN_R = 48  # a crown's radius in the image, px
FALLOFF = 8
OUT = Path(__file__).resolve().parent.parent / "client" / "public" / "map"

# Four crowns: (sides, radius of each corner as a share of CROWN_R, turn).
CROWNS = {
    "a": (7, [1.0, 0.93, 0.98, 0.9, 1.0, 0.95, 0.88], 0.1),
    "b": (8, [0.95, 1.0, 0.9, 0.97, 0.92, 1.0, 0.9, 0.96], 0.3),
    "c": (7, [0.9, 1.0, 0.94, 1.0, 0.86, 0.97, 0.93], 0.6),
    "d": (6, [1.0, 0.9, 0.98, 0.92, 1.0, 0.9], 0.2),
}


def polygon(sides, radii, turn):
    c = SIZE / 2
    return [
        (
            c + CROWN_R * r * math.cos(2 * math.pi * (i + turn) / sides),
            c + CROWN_R * r * math.sin(2 * math.pi * (i + turn) / sides),
        )
        for i, r in enumerate(radii)
    ]


def notches(key):
    """Three to four thin wedges at the crown's upper left, as the Figma's."""
    c = SIZE / 2
    seed = ord(key)
    wedges = []
    for i in range(3 + seed % 2):
        angle = math.radians(200 + i * 26 + (seed * 7 % 11))
        tip = (c + 0.78 * CROWN_R * math.cos(angle), c + 0.78 * CROWN_R * math.sin(angle))
        base = 0.45 * CROWN_R + (i % 2) * 6
        mid = (c + base * math.cos(angle), c + base * math.sin(angle))
        nx, ny = -math.sin(angle), math.cos(angle)
        w = 5
        wedges.append([tip, (mid[0] + nx * w, mid[1] + ny * w), (mid[0] - nx * w, mid[1] - ny * w)])
    return wedges


def signed_distance(polys):
    """Distance in px to the union of polygons: negative inside."""
    ys, xs = np.mgrid[0:SIZE, 0:SIZE] + 0.5
    best = np.full((SIZE, SIZE), np.inf)
    inside = np.zeros((SIZE, SIZE), bool)
    for poly in polys:
        n = len(poly)
        d = np.full((SIZE, SIZE), np.inf)
        crossing = np.zeros((SIZE, SIZE), bool)
        for i in range(n):
            (x1, y1), (x2, y2) = poly[i], poly[(i + 1) % n]
            dx, dy = x2 - x1, y2 - y1
            t = np.clip(((xs - x1) * dx + (ys - y1) * dy) / (dx * dx + dy * dy), 0, 1)
            d = np.minimum(d, np.hypot(xs - (x1 + t * dx), ys - (y1 + t * dy)))
            if y1 != y2:
                hit = ((y1 > ys) != (y2 > ys)) & (xs < x1 + (ys - y1) * dx / dy)
                crossing ^= hit
        inside |= crossing
        best = np.minimum(best, d)
    return np.where(inside, -best, best)


def save(name, polys):
    d = signed_distance(polys)
    alpha = np.clip(255 - 255 * (d / FALLOFF + 0.25), 0, 255).astype(np.uint8)
    rgba = np.zeros((SIZE, SIZE, 4), np.uint8)
    rgba[..., :3] = 255
    rgba[..., 3] = alpha
    image = Image.fromarray(rgba, "RGBA")
    image.save(OUT / f"{name}@2x.png", optimize=True)
    # The phone picks the @2x or this one by the screen; the field halves
    # as it shrinks, which keeps its edge in place.
    image.resize((SIZE // 2, SIZE // 2), Image.LANCZOS).save(
        OUT / f"{name}.png", optimize=True
    )


for key, (sides, radii, turn) in CROWNS.items():
    save(f"tree-crown-{key}", [polygon(sides, radii, turn)])
    save(f"tree-notch-{key}", notches(key))
