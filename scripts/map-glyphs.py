# /// script
# requires-python = ">=3.11"
# dependencies = ["fonttools", "brotli", "freetype-py", "numpy", "scipy", "uharfbuzz"]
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

Arabic's joined shapes: MapLibre asks for them by their presentation form
codes (U+FE8E and the like), which newer fonts leave out, TheBasics among
them. For a font without the code, HarfBuzz joins the letter as in a word, so
its own shapes are used.

The labels use two fontstacks, labels-regular and labels-bold (LABEL_FONTS
in client/features/map/style.ts). The names say nothing of the font, so a
new font only needs these files made again. They are HaGilda's TheBasics,
Regular and Medium (its heaviest here), with IBM Plex (OFL) for what it does
not have, such as Cyrillic street names. The fonts are the phone's copies,
which FONTS_KEY unlocks (scripts/fonts.mjs), and never go in git:

    P=client/public/fonts/greenpath-trilingual/IBMPlexSans
    T=mobile/assets/fonts/TheBasics
    uv run scripts/map-glyphs.py labels-regular $T-Regular.otf \\
        $P-Regular.woff2 ${P}Hebrew-Regular.woff2 ${P}Arabic-Regular.woff2
    uv run scripts/map-glyphs.py labels-bold $T-Medium.otf \\
        $P-Bold.woff2 ${P}Hebrew-Bold.woff2 ${P}Arabic-Bold.woff2

Whose glyphs they are, and Plex's licence: client/public/glyphs/LICENSE.txt.
"Plex" is a Reserved Font Name, which a converted font may not carry, one
more reason the fontstacks have names of their own.

The glyphs are signed distance fields as node-fontnik makes them: 24 px, a
3 px buffer, radius 8, cutoff 0.25 (the edge at 191/255), with `top` from
the same 26 px line as OpenFreeMap's Noto Sans, so labels sit where they did.
"""

import argparse
import io
import unicodedata
from pathlib import Path

import freetype
import numpy as np
import uharfbuzz as hb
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

# Where the joined shapes are, and what to write around a letter to get each.
FORMS = [(0xFB50, 0xFBFF), (0xFE80, 0xFEFC)]
JOINER = "\u200d"
JOINS = {
    "<isolated>": ("", ""),
    "<initial>": ("", JOINER),
    "<medial>": (JOINER, JOINER),
    "<final>": (JOINER, ""),
}


def in_blocks(code, blocks):
    return any(lo <= code <= hi for lo, hi in blocks)


class Font:
    """A font file, ready to draw."""

    def __init__(self, path):
        font = TTFont(path)
        font.flavor = None
        data = io.BytesIO()
        font.save(data)
        self.face = freetype.Face(io.BytesIO(data.getvalue()))
        self.face.set_char_size(SIZE * SCALE * 64)
        self.cmap = font.getBestCmap()
        self.order = font.getReverseGlyphMap()
        self.hb = hb.Font(hb.Face(data.getvalue()))
        self.hb.scale = (SIZE * SCALE * 64, SIZE * SCALE * 64)
        self.codes = set(self.cmap) | {
            code for lo, hi in FORMS for code in range(lo, hi + 1) if self.form(code)
        }

    def form(self, code):
        """The text that draws a joined Arabic shape, if the font can."""
        kind, *letters = unicodedata.decomposition(chr(code)).split() or [""]
        if kind not in JOINS:
            return None
        letters = [int(letter, 16) for letter in letters]
        # Marks on their own, which are written over a space.
        if 0x20 in letters or not all(letter in self.cmap for letter in letters):
            return None
        before, after = JOINS[kind]
        return before + "".join(map(chr, letters)) + after

    def glyphs(self, code):
        """The glyphs that draw a character, each with where it goes, and
        how far the next one is; in oversampled px / 64."""
        if code in self.cmap:
            index = self.order[self.cmap[code]]
            self.face.load_glyph(index, freetype.FT_LOAD_NO_HINTING)
            return [(index, 0, 0)], self.face.glyph.advance.x
        text = hb.Buffer()
        text.add_str(self.form(code))
        text.guess_segment_properties()
        hb.shape(self.hb, text)
        x, placed = 0, []
        for info, pos in zip(text.glyph_infos, text.glyph_positions):
            placed.append((info.codepoint, x + pos.x_offset, pos.y_offset))
            x += pos.x_advance
        return placed, x


def ink(font, placed):
    """The glyphs drawn together: what they cover, and its left and top."""
    parts = []
    for index, x, y in placed:
        font.face.load_glyph(
            index, freetype.FT_LOAD_RENDER | freetype.FT_LOAD_NO_HINTING
        )
        g, bm = font.face.glyph, font.face.glyph.bitmap
        if bm.width == 0 or bm.rows == 0:
            continue
        cov = np.array(bm.buffer, dtype=np.uint8).reshape(bm.rows, bm.pitch)
        parts.append(
            (
                cov[:, : bm.width],
                g.bitmap_left + round(x / 64),
                g.bitmap_top + round(y / 64),
            )
        )
    if not parts:
        return None, 0, 0
    left = min(l for _, l, _ in parts)
    top = max(t for _, _, t in parts)
    right = max(l + c.shape[1] for c, l, _ in parts)
    bottom = min(t - c.shape[0] for c, _, t in parts)
    whole = np.zeros((top - bottom, right - left), dtype=np.uint8)
    for c, l, t in parts:
        at = whole[top - t : top - t + c.shape[0], l - left : l - left + c.shape[1]]
        np.maximum(at, c, out=at)
    return whole, left, top


def sdf_glyph(font, code):
    placed, advance = font.glyphs(code)
    advance = round(advance / 64 / SCALE)
    cov, bl, bt = ink(font, placed)  # in oversampled px
    if cov is None:
        return dict(width=0, height=0, left=0, top=-BASELINE, advance=advance, bitmap=b"")
    rows, cols = cov.shape
    left = int(np.floor(bl / SCALE))
    right = int(np.ceil((bl + cols) / SCALE))
    top = int(np.ceil(bt / SCALE))
    bottom = int(np.floor((bt - rows) / SCALE))
    width, height = right - left, top - bottom

    # A canvas around the glyph wide enough for every sample point.
    pad = (BUFFER + 2) * SCALE
    canvas = np.zeros((rows + 2 * pad, cols + 2 * pad), dtype=bool)
    canvas[pad : pad + rows, pad : pad + cols] = cov >= 128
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
    general = [Font(path) for path in fonts]
    by_script = {
        "hebrew": [Font(hebrew)] if hebrew else [],
        "arabic": [Font(arabic)] if arabic else [],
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
        for font in first + general + rest:
            if code in font.codes:
                return font
        return None

    every = general + by_script["hebrew"] + by_script["arabic"]
    codes = sorted(set().union(*(font.codes for font in every)))
    codes = [c for c in codes if c <= 0xFFFF]
    out = OUT / name
    out.mkdir(parents=True, exist_ok=True)
    total = 0
    for start in range(0, 65536, 256):
        glyphs = []
        for code in (c for c in codes if start <= c < start + 256):
            font = pick(code)
            if font is not None:
                glyphs.append((code, sdf_glyph(font, code)))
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
