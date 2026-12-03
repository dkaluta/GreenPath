"""
Draws the map's icons (client/public/map/): the street trees' crowns,
irregular polygons, as the final map design in Figma has the crowns, and
the pale notches on them. Signed distance fields, so the map colours them
from the --map-* tokens (MapLibre's SDF icons: the edge at 192 of 255,
8 px of falloff). 128 px, drawn at a pixel ratio of 2. And the speckles
the land is strewn with (speckles(), at the end).

    python3 scripts/map-icons.py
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


def tick(cx, cy, length, width, angle, steps=6):
    """A short stroke with round ends, centred on (cx, cy): a capsule."""
    ux, uy = math.cos(angle), math.sin(angle)
    half = length / 2 - width / 2
    r = width / 2
    points = []
    for end, sign in ((1, 1), (-1, -1)):
        ex, ey = cx + ux * half * end, cy + uy * half * end
        for k in range(steps + 1):
            a = angle - sign * math.pi / 2 + sign * math.pi * k / steps
            points.append((ex + r * math.cos(a), ey + r * math.sin(a)))
    return points


# The notches as the Figma draws them ("trees · חריצים קטנים"): a loose
# group of short, thin, round-ended ticks on the crown's upper left, each at
# its own slant - not wedges. (offset along x and y as shares of CROWN_R,
# length as a share of it, slant in degrees), per crown shape.
NOTCHES = {
    "a": [(-0.42, -0.38, 0.30, 70), (-0.14, -0.46, 0.24, 115), (-0.30, -0.12, 0.22, 35)],
    "b": [(-0.36, -0.44, 0.26, 100), (-0.08, -0.36, 0.30, 60), (-0.46, -0.16, 0.22, 140), (-0.20, -0.18, 0.18, 80)],
    "c": [(-0.28, -0.50, 0.24, 50), (-0.44, -0.26, 0.28, 95), (-0.10, -0.30, 0.22, 130)],
    "d": [(-0.40, -0.34, 0.26, 120), (-0.18, -0.52, 0.22, 75), (-0.24, -0.20, 0.28, 40), (-0.50, -0.06, 0.18, 100)],
}
NOTCH_W = 4.5  # a tick's width in the image, px (about 1 px on the map at 1x)


def notches(key):
    """The crown's notches: NOTCHES[key] as ticks."""
    c = SIZE / 2
    return [
        tick(c + dx * CROWN_R, c + dy * CROWN_R, length * CROWN_R, NOTCH_W, math.radians(slant))
        for dx, dy, length, slant in NOTCHES[key]
    ]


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


# The paper's speckles: the Figma scatters tiny round-ended dashes over the
# whole map ("speckle light", #f5f5f5 at 45%, and "speckle dark", the brown at
# 35%), under the streets. Here a tile of them the map repeats. Their size and
# density are the Figma's half a zoom in from frame 1 (zoom 15.5), so they
# read the same in between MapLibre's whole zooms. Not a distance field: the
# colours are the same in both themes.
TILE = 256  # css px; drawn at 2x, through a 4x supersample
SPECKLES = [  # (rgb, opacity, count per 1000 css px², length px, width px)
    ((0xF5, 0xF5, 0xF5), 0.45, 23.6, 1.27, 0.85),
    ((0x58, 0x45, 0x37), 0.35, 13.0, 1.15, 0.85),
]


def speckles():
    from PIL import ImageDraw

    k = 8  # supersample: 2x for the screen, 4x for smooth edges
    rng = np.random.default_rng(15)
    out = Image.new("RGBA", (TILE * 2, TILE * 2), (0, 0, 0, 0))
    for rgb, opacity, density, length, width in SPECKLES:
        layer = Image.new("L", (TILE * k, TILE * k), 0)
        draw = ImageDraw.Draw(layer)
        n = int(TILE * TILE * density / 1000)
        for _ in range(n):
            x, y = rng.uniform(0, TILE, 2)
            a = rng.uniform(0, math.pi)
            half = rng.uniform(0.6, 1.4) * length / 2
            w = width * k
            for dx in (-TILE, 0, TILE):  # wrap at the edges, so tiles join
                for dy in (-TILE, 0, TILE):
                    x1 = (x + dx - half * math.cos(a)) * k
                    y1 = (y + dy - half * math.sin(a)) * k
                    x2 = (x + dx + half * math.cos(a)) * k
                    y2 = (y + dy + half * math.sin(a)) * k
                    draw.line([(x1, y1), (x2, y2)], fill=255, width=round(w))
                    for cx, cy in ((x1, y1), (x2, y2)):
                        draw.ellipse([cx - w / 2, cy - w / 2, cx + w / 2, cy + w / 2], fill=255)
        alpha = layer.resize((TILE * 2, TILE * 2), Image.LANCZOS)
        alpha = alpha.point(lambda v: round(v * opacity))
        colour = Image.new("RGBA", out.size, rgb + (0,))
        colour.putalpha(alpha)
        out = Image.alpha_composite(out, colour)
    out.save(OUT / "land-speckles@2x.png", optimize=True)
    out.resize((TILE, TILE), Image.LANCZOS).save(OUT / "land-speckles.png", optimize=True)


speckles()
