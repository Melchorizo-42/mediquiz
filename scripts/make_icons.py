"""Genera los iconos de la PWA de MEDIQUIZ sin dependencias externas de diseño."""
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "public" / "icons"
OUT.mkdir(parents=True, exist_ok=True)
SIZE = 1024


def gradient_canvas(size: int) -> Image.Image:
    y = np.linspace(0, 1, size)[:, None]
    x = np.linspace(0, 1, size)[None, :]
    top = np.array([11, 42, 82], dtype=float)
    bottom = np.array([6, 21, 40], dtype=float)
    base = top[None, None, :] * (1 - y[:, :, None]) + bottom[None, None, :] * y[:, :, None]
    glow = np.exp(-(((x - 0.78) ** 2) / 0.10 + ((y - 0.16) ** 2) / 0.12))[:, :, None] * np.array([18, 70, 130])
    data = np.clip(base + glow, 0, 255).astype(np.uint8)
    return Image.fromarray(data, "RGB").convert("RGBA")


def draw_mark(image: Image.Image, scale: float = 1.0) -> Image.Image:
    draw = ImageDraw.Draw(image)
    cx, cy = SIZE / 2, SIZE / 2
    arm = int(250 * scale)
    thick = int(92 * scale)
    radius = int(28 * scale)
    for box in [
        (cx - thick / 2, cy - arm, cx + thick / 2, cy + arm),
        (cx - arm, cy - thick / 2, cx + arm, cy + thick / 2),
    ]:
        draw.rounded_rectangle(box, radius=radius, fill=(255, 255, 255, 255))

    badge_r = int(102 * scale)
    bx, by = cx + int(238 * scale), cy - int(238 * scale)
    draw.ellipse((bx - badge_r, by - badge_r, bx + badge_r, by + badge_r), fill=(167, 243, 208, 255), outline=(6, 21, 40, 255), width=int(20 * scale))
    check = [
        (bx - int(48 * scale), by + int(2 * scale)),
        (bx - int(12 * scale), by + int(38 * scale)),
        (bx + int(55 * scale), by - int(38 * scale)),
    ]
    draw.line(check, fill=(6, 21, 40, 255), width=int(22 * scale), joint="curve")
    return image


def rounded(image: Image.Image, radius: int) -> Image.Image:
    mask = Image.new("L", (SIZE, SIZE), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, SIZE, SIZE), radius=radius, fill=255)
    image.putalpha(mask)
    return image


def save(image: Image.Image, name: str, size: int) -> None:
    image.resize((size, size), Image.LANCZOS).save(OUT / name, optimize=True)


base = draw_mark(gradient_canvas(SIZE))
save(rounded(base.copy(), 230), "icon-192.png", 192)
save(rounded(base.copy(), 230), "icon-512.png", 512)
save(rounded(base.copy(), 230), "apple-touch-icon.png", 180)

maskable = gradient_canvas(SIZE)
maskable = draw_mark(maskable, scale=0.68)
save(maskable, "icon-maskable-512.png", 512)

favicon = """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48">
<defs><linearGradient id="g" x1="4" y1="2" x2="44" y2="46" gradientUnits="userSpaceOnUse">
<stop stop-color="#2D8CFF"/><stop offset=".55" stop-color="#1768E5"/><stop offset="1" stop-color="#10B981"/>
</linearGradient></defs>
<rect x="1" y="1" width="46" height="46" rx="12" fill="url(#g)"/>
<path d="M24 12.5V35.5M12.5 24H35.5" stroke="#fff" stroke-width="6.4" stroke-linecap="round"/>
<circle cx="37.5" cy="10.5" r="5.6" fill="#A7F3D0" stroke="#071A33" stroke-width="2"/>
<path d="m35.2 10.6 1.6 1.6 3-3.2" stroke="#071A33" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>
</svg>
"""
(ROOT / "public" / "favicon.svg").write_text(favicon, encoding="utf-8")
print("Iconos generados en", OUT)
