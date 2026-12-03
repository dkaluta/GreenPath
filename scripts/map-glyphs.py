# /// script
# requires-python = ">=3.11"
# dependencies = ["fonttools", "brotli", "freetype-py", "numpy", "scipy"]
# ///
"""
The map labels' glyphs: font files made into MapLibre glyph PBFs, in
client/public/glyphs/<fontstack>/<range>.pbf. One run makes one fontstack:

    uv run scripts/map-glyphs.py <fontstack> <font> [<font>...]
        [--hebrew <font>] [--arabic <font>]

Each character comes from the first font that has it, except that Hebrew
and Arabic (with the presentation forms MapLibre's right-to-left shaping asks
for) come from --hebrew and --arabic first when given. Fonts may be .ttf,
.otf, .woff or .woff2. All 256 ranges are written, empty ones included, so a
label never asks for a file that is not there.

The labels use two fontstacks, labels-regular and labels-bold (LABEL_FONTS
in client/features/map/style.ts). The names say nothing of the font, so a
new font only needs these files made again. Today they are IBM Plex (OFL),
a stand-in until HaGilda's TheBasics is licensed:

    npm pack @ibm/plex-sans @ibm/plex-sans-hebrew @ibm/plex-sans-arabic
    (untar each; the .woff2 files are in package/fonts/complete/woff2)
    uv run scripts/map-glyphs.py labels-regular IBMPlexSans-Regular.woff2 \
        --hebrew IBMPlexSansHebrew-Regular.woff2 \
        --arabic IBMPlexSansArabic-Regular.woff2
    (and the same with Bold for labels-bold)

Plex's licence is client/public/glyphs/LICENSE.txt; replace it with the new
font's along with the files. "Plex" is a Reserved Font Name, which a converted
font may not carry, one more reason the fontstacks have names of their own.

The glyphs are signed distance fields as node-fontnik makes them: 24 px, a
3 px buffer, radius 8, cutoff 0.25 (the edge at 191/255), with `top` from
the same 26 px line as OpenFreeMap's Noto Sans, so labels sit where they did.
"""

import argparse
import io
from pathlib import Path

import freetype
import numpy as np
from fontTools.ttLib import TTFont
from scipy.ndimage import distance_transform_edt

OUT = Path(__file__).resolve().parent.parent / "client" / "public" / "glyphs"
SIZE = 24  # px, MapLibre's ONE_EM
BUFFER = 3
RADIUS = 8
CUTOFF = 0.25
BASELINE = 26  # px from the top of the line to the baseline, as Noto's
SCALE = 8  # oversampling for the distance field

HEBREW = [(0x0590, 0x05FF), (0xFB1D, 0xFB4F)]
ARABIC = [
    (0x0600, 0x06FF),
    (0x0750, 0x077F),
    (0x08A0, 0x08FF),
    (0xFB50, 0xFDFF),
    (0xFE70, 0xFEFF),
]


def in_blocks(code, blocks):
    return any(lo <= code <= hi for lo, hi in blocks)


def load(path):
    """A woff2 as a FreeType face and its character map."""
    font = TTFont(path)
    font.flavor = None
    data = io.BytesIO()
    font.save(data)
    face = freetype.Face(io.BytesIO(data.getvalue()))
    face.set_char_size(SIZE * SCALE * 64)
    return face, font.getBestCmap()


def sdf_glyph(face, code):
    face.load_char(
        code, freetype.FT_LOAD_RENDER | freetype.FT_LOAD_NO_HINTING
    )
    g = face.glyph
    advance = round(g.advance.x / 64 / SCALE)
    bm = g.bitmap
    if bm.width == 0 or bm.rows == 0:
        return dict(width=0, height=0, left=0, top=-BASELINE, advance=advance, bitmap=b"")
    cov = np.array(bm.buffer, dtype=np.uint8).reshape(bm.rows, bm.pitch)[:, : bm.width]
    bl, bt = g.bitmap_left, g.bitmap_top  # in oversampled px
    left = int(np.floor(bl / SCALE))
    right = int(np.ceil((bl + bm.width) / SCALE))
    top = int(np.ceil(bt / SCALE))
    bottom = int(np.floor((bt - bm.rows) / SCALE))
    width, height = right - left, top - bottom

    # A canvas around the glyph wide enough for every sample point.
    pad = (BUFFER + 2) * SCALE
    canvas = np.zeros((bm.rows + 2 * pad, bm.width + 2 * pad), dtype=bool)
    canvas[pad : pad + bm.rows, pad : pad + bm.width] = cov >= 128
    outside = distance_transform_edt(~canvas)
    inside = distance_transform_edt(canvas)
    signed = (outside - inside) / SCALE  # px at 24, positive outside

    w, h = width + 2 * BUFFER, height + 2 * BUFFER
    xs = (left - BUFFER + np.arange(w) + 0.5) * SCALE - bl + pad
    ys = bt - (top + BUFFER - np.arange(h) - 0.5) * SCALE + pad
    xi = np.clip(xs.astype(int), 0, canvas.shape[1] - 1)
    yi = np.clip(ys.astype(int), 0, canvas.shape[0] - 1)
    d = signed[np.ix_(yi, xi)]
    alpha = np.clip(255 - 255 * (d / RADIUS + CUTOFF), 0, 255).round()
    return dict(
        width=width,
        height=height,
        left=left,
        top=top - BASELINE,
        advance=advance,
        bitmap=alpha.astype(np.uint8).tobytes(),
    )


def varint(n):
    out = bytearray()
    while True:
        b = n & 0x7F
        n >>= 7
        if n:
            out.append(b | 0x80)
        else:
            out.append(b)
            return bytes(out)


def field(number, value):
    if isinstance(value, bytes):
        return varint(number << 3 | 2) + varint(len(value)) + value
    return varint(number << 3) + varint(value)


def zigzag(n):
    return (n << 1) ^ (n >> 31)


def encode(name, start, glyphs):
    stack = field(1, name.encode()) + field(2, f"{start}-{start + 255}".encode())
    for code, g in glyphs:
        body = field(1, code)
        if g["bitmap"]:
            body += field(2, g["bitmap"])
        body += (
            field(3, g["width"])
            + field(4, g["height"])
            + field(5, zigzag(g["left"]))
            + field(6, zigzag(g["top"]))
            + field(7, g["advance"])
        )
        stack += field(3, body)
    return field(1, stack)


def build(name, fonts, hebrew=None, arabic=None):
    general = [load(path) for path in fonts]
    by_script = {
        "hebrew": [load(hebrew)] if hebrew else [],
        "arabic": [load(arabic)] if arabic else [],
    }

    def pick(code):
        first = (
            by_script["hebrew"]
            if in_blocks(code, HEBREW)
            else by_script["arabic"]
            if in_blocks(code, ARABIC)
            else []
        )
        rest = by_script["hebrew"] + by_script["arabic"]
        for face, cmap in first + general + rest:
            if code in cmap:
                return face
        return None

    every = general + by_script["hebrew"] + by_script["arabic"]
    codes = sorted(set().union(*(cmap.keys() for _, cmap in every)))
    codes = [c for c in codes if c <= 0xFFFF]
    out = OUT / name
    out.mkdir(parents=True, exist_ok=True)
    total = 0
    for start in range(0, 65536, 256):
        glyphs = []
        for code in (c for c in codes if start <= c < start + 256):
            face = pick(code)
            if face is not None:
                glyphs.append((code, sdf_glyph(face, code)))
        data = encode(name, start, glyphs)
        (out / f"{start}-{start + 255}.pbf").write_bytes(data)
        total += len(data)
    print(f"{name}: {len(codes)} characters, {total / 1024:.0f} KiB")


if __name__ == "__main__":
    args = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    args.add_argument("fontstack", help="e.g. labels-regular")
    args.add_argument("fonts", nargs="+", help="fonts, first wins")
    args.add_argument("--hebrew", help="the font for Hebrew, before the rest")
    args.add_argument("--arabic", help="the font for Arabic, before the rest")
    a = args.parse_args()
    build(a.fontstack, a.fonts, a.hebrew, a.arabic)
