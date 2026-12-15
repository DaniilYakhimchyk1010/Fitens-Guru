"""Иконки и заставка Android из public/logo-fitnes-guru.jpg.

Запуск из папки frontend:  python scripts/make-android-assets.py
Нужен Pillow. Повторить после замены логотипа, затем `npx cap sync android`.
"""
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
RES = ROOT / "android" / "app" / "src" / "main" / "res"
BG = (25, 25, 25)  # --bg #191919

logo = Image.open(ROOT / "public" / "logo-fitnes-guru.jpg").convert("RGB")
w, h = logo.size
# Эмблема без надписи: на иконке 48 px текст не читается.
emblem = logo.crop((int(w * 0.285), int(h * 0.09), int(w * 0.765), int(h * 0.57)))

DENSITIES = {"mdpi": 1, "hdpi": 1.5, "xhdpi": 2, "xxhdpi": 3, "xxxhdpi": 4}


def square(img, size, pad):
    canvas = Image.new("RGB", (size, size), BG)
    inner = int(size * (1 - 2 * pad))
    canvas.paste(img.resize((inner, inner), Image.LANCZOS), ((size - inner) // 2, (size - inner) // 2))
    return canvas


for name, k in DENSITIES.items():
    d = RES / f"mipmap-{name}"
    legacy = square(emblem, int(48 * k), 0.08)
    legacy.save(d / "ic_launcher.png")
    mask = Image.new("L", legacy.size, 0)
    ImageDraw.Draw(mask).ellipse((0, 0, *legacy.size), fill=255)
    rnd = Image.new("RGBA", legacy.size, (0, 0, 0, 0))
    rnd.paste(legacy, (0, 0), mask)
    rnd.save(d / "ic_launcher_round.png")
    # Адаптивная иконка: 108 dp, безопасная зона — центральные 66 dp.
    square(emblem, int(108 * k), 0.2).save(d / "ic_launcher_foreground.png")

(RES / "values" / "ic_launcher_background.xml").write_text(
    '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n'
    '    <color name="ic_launcher_background">#191919</color>\n</resources>\n',
    encoding="utf-8",
)

for splash in RES.glob("drawable*/splash.png"):
    sw, sh = Image.open(splash).size
    side = int(min(sw, sh) * 0.45)
    canvas = Image.new("RGB", (sw, sh), BG)
    canvas.paste(logo.resize((side, side), Image.LANCZOS), ((sw - side) // 2, (sh - side) // 2))
    canvas.save(splash)

print("Готово:", RES)
