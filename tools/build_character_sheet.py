"""Build a clean, uniformly aligned explorer sprite sheet from the supplied 4x4 source.

Source (kept unchanged): public/assets/characters/explorer-source.png
  rows: 0 front/down, 1 facing left, 2 facing right, 3 back/up; 4 walk frames per row.
Output: public/assets/characters/explorer-sheet.png  (4x4 frames of FRAME_W x FRAME_H)

Cleanup: alpha < 128 -> transparent (removes the dark halo and red fringe left by background
removal), remaining pixels fully opaque (crisp pixel-art edges). Each frame is placed with its
feet on a common baseline and horizontally centred, so the character does not jitter.

Usage: python tools/build_character_sheet.py   (needs Pillow)
"""
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / 'public/assets/characters/explorer-source.png'
OUT = ROOT / 'public/assets/characters/explorer-sheet.png'
COLS, ROWS = 4, 4
FRAME_W, FRAME_H = 224, 336
BASELINE_PAD = 4

src = Image.open(SRC).convert('RGBA')
cw, ch = src.width / COLS, src.height / ROWS
sheet = Image.new('RGBA', (FRAME_W * COLS, FRAME_H * ROWS), (0, 0, 0, 0))
for r in range(ROWS):
    for c in range(COLS):
        cell = src.crop((round(c * cw), round(r * ch), round((c + 1) * cw), round((r + 1) * ch)))
        px = cell.load()
        for y in range(cell.height):
            for x in range(cell.width):
                R, G, B, A = px[x, y]
                px[x, y] = (R, G, B, 255) if A >= 128 else (0, 0, 0, 0)
        bbox = cell.getbbox()
        if not bbox:
            raise SystemExit(f'empty frame at row {r} col {c}')
        sprite = cell.crop(bbox)
        if sprite.width > FRAME_W or sprite.height > FRAME_H - BASELINE_PAD:
            raise SystemExit(f'frame r{r}c{c} {sprite.size} exceeds {FRAME_W}x{FRAME_H}')
        x = c * FRAME_W + (FRAME_W - sprite.width) // 2
        y = r * FRAME_H + FRAME_H - BASELINE_PAD - sprite.height
        sheet.alpha_composite(sprite, (x, y))
OUT.parent.mkdir(parents=True, exist_ok=True)
sheet.save(OUT, optimize=True)
print(f'wrote {OUT.relative_to(ROOT)} {sheet.size}, frame {FRAME_W}x{FRAME_H}')
