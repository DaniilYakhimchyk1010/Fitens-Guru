"""
Генерирует анимированные GIF с фазами техники для инструкций упражнений.
Сохраняет в backend/uploads/exercises/gif-*.gif
"""

from __future__ import annotations

import math
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "backend" / "uploads" / "exercises"

W, H = 480, 480
BG = (23, 33, 43)
INK = (234, 243, 251)
ACCENT = (46, 166, 255)
MUTED = (159, 179, 199)
GROUND = (48, 70, 88)

N_FRAMES = 16
DURATION_MS = 90


def lerp(a: float, b: float, t: float) -> float:
    return a + (b - a) * t


def ease_in_out(t: float) -> float:
    return 0.5 - 0.5 * math.cos(math.pi * t)


def pingpong(i: int, n: int) -> float:
    """0→1→0 over n frames."""
    half = (n - 1) / 2
    if i <= half:
        return ease_in_out(i / half if half else 0)
    return ease_in_out(2 - i / half if half else 0)


def new_canvas() -> tuple[Image.Image, ImageDraw.ImageDraw]:
    img = Image.new("RGB", (W, H), BG)
    draw = ImageDraw.Draw(img)
    draw.rectangle((40, H - 56, W - 40, H - 48), fill=GROUND)
    return img, draw


def limb(draw: ImageDraw.ImageDraw, a, b, width=10, color=INK):
    draw.line([a, b], fill=color, width=width)


def joint(draw: ImageDraw.ImageDraw, p, r=8, color=ACCENT):
    x, y = p
    draw.ellipse((x - r, y - r, x + r, y + r), fill=color)


def head(draw: ImageDraw.ImageDraw, p, r=18):
    x, y = p
    draw.ellipse((x - r, y - r, x + r, y + r), outline=INK, width=4)


def caption(draw: ImageDraw.ImageDraw, text: str):
    # Pillow default font; keep short labels
    draw.text((24, 20), text, fill=MUTED)


def stick(draw, parts: dict, label: str):
    caption(draw, label)
    # torso
    limb(draw, parts["neck"], parts["hip"], 12)
    # arms
    limb(draw, parts["neck"], parts["l_elbow"], 9)
    limb(draw, parts["l_elbow"], parts["l_hand"], 9)
    limb(draw, parts["neck"], parts["r_elbow"], 9)
    limb(draw, parts["r_elbow"], parts["r_hand"], 9)
    # legs
    limb(draw, parts["hip"], parts["l_knee"], 10)
    limb(draw, parts["l_knee"], parts["l_foot"], 10)
    limb(draw, parts["hip"], parts["r_knee"], 10)
    limb(draw, parts["r_knee"], parts["r_foot"], 10)
    head(draw, parts["head"])
    for key in ("neck", "hip", "l_elbow", "r_elbow", "l_hand", "r_hand", "l_knee", "r_knee"):
        joint(draw, parts[key], 6 if "elbow" in key or "knee" in key else 7)


def save_gif(frames: list[Image.Image], path: Path):
    path.parent.mkdir(parents=True, exist_ok=True)
    frames[0].save(
        path,
        save_all=True,
        append_images=frames[1:],
        duration=DURATION_MS,
        loop=0,
        optimize=True,
    )
    print("wrote", path, f"({path.stat().st_size} bytes)")


# —— exercise animations ——


def anim_pushups(label="Отжимания"):
    frames = []
    for i in range(N_FRAMES):
        t = pingpong(i, N_FRAMES)
        img, draw = new_canvas()
        # horizontal body; elbows bend as t increases (down)
        y_body = 220 + 40 * t
        neck = (180, y_body)
        hip = (340, y_body + 8)
        head_p = (140, y_body - 6)
        l_elbow = (210, y_body + 55 * t + 10)
        r_elbow = (210, y_body + 55 * t + 10)
        l_hand = (160, 320)
        r_hand = (200, 320)
        l_knee = (380, y_body + 10)
        r_knee = (400, y_body + 10)
        l_foot = (420, 320)
        r_foot = (440, 320)
        stick(
            draw,
            {
                "head": head_p,
                "neck": neck,
                "hip": hip,
                "l_elbow": l_elbow,
                "r_elbow": r_elbow,
                "l_hand": l_hand,
                "r_hand": r_hand,
                "l_knee": l_knee,
                "r_knee": r_knee,
                "l_foot": l_foot,
                "r_foot": r_foot,
            },
            label,
        )
        frames.append(img)
    return frames


def anim_bench(label="Жим лёжа"):
    frames = []
    for i in range(N_FRAMES):
        t = pingpong(i, N_FRAMES)
        img, draw = new_canvas()
        # bench
        draw.rectangle((100, 260, 380, 290), fill=GROUND)
        neck = (240, 250)
        hip = (320, 255)
        head_p = (180, 245)
        arm_y = lerp(120, 230, t)
        l_elbow = (200, (250 + arm_y) / 2)
        r_elbow = (280, (250 + arm_y) / 2)
        l_hand = (190, arm_y)
        r_hand = (290, arm_y)
        # bar
        draw.line([(l_hand[0] - 20, arm_y), (r_hand[0] + 20, arm_y)], fill=ACCENT, width=6)
        stick(
            draw,
            {
                "head": head_p,
                "neck": neck,
                "hip": hip,
                "l_elbow": l_elbow,
                "r_elbow": r_elbow,
                "l_hand": l_hand,
                "r_hand": r_hand,
                "l_knee": (340, 310),
                "r_knee": (360, 310),
                "l_foot": (350, 360),
                "r_foot": (370, 360),
            },
            label,
        )
        frames.append(img)
    return frames


def anim_pullups(label="Подтягивания"):
    frames = []
    for i in range(N_FRAMES):
        t = pingpong(i, N_FRAMES)
        img, draw = new_canvas()
        draw.line([(80, 90), (400, 90)], fill=GROUND, width=8)
        bar_y = 90
        rise = 90 * t
        hands = (240, bar_y + 4)
        neck = (240, 130 + 80 - rise)
        hip = (240, 250 + 80 - rise)
        head_p = (240, neck[1] - 28)
        stick(
            draw,
            {
                "head": head_p,
                "neck": neck,
                "hip": hip,
                "l_elbow": (200, (hands[1] + neck[1]) / 2),
                "r_elbow": (280, (hands[1] + neck[1]) / 2),
                "l_hand": (200, hands[1]),
                "r_hand": (280, hands[1]),
                "l_knee": (220, hip[1] + 70),
                "r_knee": (260, hip[1] + 70),
                "l_foot": (215, hip[1] + 120),
                "r_foot": (265, hip[1] + 120),
            },
            label,
        )
        frames.append(img)
    return frames


def anim_rows(label="Тяга в наклоне"):
    frames = []
    for i in range(N_FRAMES):
        t = pingpong(i, N_FRAMES)
        img, draw = new_canvas()
        neck = (220, 180)
        hip = (300, 260)
        head_p = (190, 160)
        pull = 70 * t
        hands_y = 300 - pull
        stick(
            draw,
            {
                "head": head_p,
                "neck": neck,
                "hip": hip,
                "l_elbow": (230, hands_y + 20),
                "r_elbow": (250, hands_y + 20),
                "l_hand": (220, hands_y),
                "r_hand": (260, hands_y),
                "l_knee": (310, 340),
                "r_knee": (340, 340),
                "l_foot": (300, 400),
                "r_foot": (360, 400),
            },
            label,
        )
        draw.line([(210, hands_y), (270, hands_y)], fill=ACCENT, width=5)
        frames.append(img)
    return frames


def anim_squats(label="Приседания"):
    frames = []
    for i in range(N_FRAMES):
        t = pingpong(i, N_FRAMES)
        img, draw = new_canvas()
        drop = 90 * t
        neck = (240, 140 + drop)
        hip = (240, 240 + drop)
        head_p = (240, neck[1] - 30)
        knee_y = 320 + drop * 0.35
        stick(
            draw,
            {
                "head": head_p,
                "neck": neck,
                "hip": hip,
                "l_elbow": (200, neck[1] + 40),
                "r_elbow": (280, neck[1] + 40),
                "l_hand": (180, neck[1] + 80),
                "r_hand": (300, neck[1] + 80),
                "l_knee": (210, knee_y),
                "r_knee": (270, knee_y),
                "l_foot": (200, 400),
                "r_foot": (280, 400),
            },
            label,
        )
        frames.append(img)
    return frames


def anim_lunges(label="Выпады"):
    frames = []
    for i in range(N_FRAMES):
        t = pingpong(i, N_FRAMES)
        img, draw = new_canvas()
        drop = 50 * t
        neck = (240, 150 + drop)
        hip = (240, 240 + drop)
        head_p = (240, neck[1] - 28)
        stick(
            draw,
            {
                "head": head_p,
                "neck": neck,
                "hip": hip,
                "l_elbow": (210, neck[1] + 35),
                "r_elbow": (270, neck[1] + 35),
                "l_hand": (200, neck[1] + 70),
                "r_hand": (280, neck[1] + 70),
                "l_knee": (180, 320 + drop * 0.2),
                "r_knee": (300, 300 + drop * 0.3),
                "l_foot": (150, 400),
                "r_foot": (330, 400),
            },
            label,
        )
        frames.append(img)
    return frames


def anim_ohp(label="Жим стоя"):
    frames = []
    for i in range(N_FRAMES):
        t = pingpong(i, N_FRAMES)
        img, draw = new_canvas()
        neck = (240, 160)
        hip = (240, 280)
        head_p = (240, 128)
        hands_y = lerp(150, 70, t)
        stick(
            draw,
            {
                "head": head_p,
                "neck": neck,
                "hip": hip,
                "l_elbow": (200, (neck[1] + hands_y) / 2),
                "r_elbow": (280, (neck[1] + hands_y) / 2),
                "l_hand": (200, hands_y),
                "r_hand": (280, hands_y),
                "l_knee": (220, 340),
                "r_knee": (260, 340),
                "l_foot": (210, 400),
                "r_foot": (270, 400),
            },
            label,
        )
        draw.line([(185, hands_y), (295, hands_y)], fill=ACCENT, width=5)
        frames.append(img)
    return frames


def anim_lateral(label="Разведение гантелей"):
    frames = []
    for i in range(N_FRAMES):
        t = pingpong(i, N_FRAMES)
        img, draw = new_canvas()
        neck = (240, 160)
        hip = (240, 280)
        head_p = (240, 128)
        # arms rise to sides
        ang = lerp(math.radians(-80), math.radians(0), t)
        arm_len = 90
        lx = 240 - math.cos(ang) * arm_len
        ly = 170 - math.sin(ang) * arm_len
        rx = 240 + math.cos(ang) * arm_len
        ry = 170 - math.sin(ang) * arm_len
        stick(
            draw,
            {
                "head": head_p,
                "neck": neck,
                "hip": hip,
                "l_elbow": ((240 + lx) / 2, (170 + ly) / 2),
                "r_elbow": ((240 + rx) / 2, (170 + ry) / 2),
                "l_hand": (lx, ly),
                "r_hand": (rx, ry),
                "l_knee": (220, 340),
                "r_knee": (260, 340),
                "l_foot": (210, 400),
                "r_foot": (270, 400),
            },
            label,
        )
        frames.append(img)
    return frames


def anim_curl(label="Сгибания на бицепс"):
    frames = []
    for i in range(N_FRAMES):
        t = pingpong(i, N_FRAMES)
        img, draw = new_canvas()
        neck = (240, 160)
        hip = (240, 280)
        head_p = (240, 128)
        hand_y = lerp(280, 150, t)
        stick(
            draw,
            {
                "head": head_p,
                "neck": neck,
                "hip": hip,
                "l_elbow": (210, 220),
                "r_elbow": (270, 220),
                "l_hand": (205, hand_y),
                "r_hand": (275, hand_y),
                "l_knee": (220, 340),
                "r_knee": (260, 340),
                "l_foot": (210, 400),
                "r_foot": (270, 400),
            },
            label,
        )
        frames.append(img)
    return frames


def anim_plank(label="Планка"):
    frames = []
    for i in range(N_FRAMES):
        t = 0.5 + 0.5 * math.sin(i / N_FRAMES * math.pi * 2)
        img, draw = new_canvas()
        y = 240 + 4 * (t - 0.5)
        stick(
            draw,
            {
                "head": (130, y - 4),
                "neck": (170, y),
                "hip": (330, y + 4),
                "l_elbow": (150, y + 40),
                "r_elbow": (170, y + 40),
                "l_hand": (145, 320),
                "r_hand": (175, 320),
                "l_knee": (370, y + 8),
                "r_knee": (390, y + 8),
                "l_foot": (410, 320),
                "r_foot": (430, 320),
            },
            label,
        )
        frames.append(img)
    return frames


def anim_deadlift(label="Становая тяга"):
    frames = []
    for i in range(N_FRAMES):
        t = pingpong(i, N_FRAMES)
        img, draw = new_canvas()
        # t=0 bottom, t=1 lockout
        hip_y = lerp(300, 240, t)
        neck_y = lerp(220, 150, t)
        hands_y = lerp(340, 240, t)
        stick(
            draw,
            {
                "head": (240, neck_y - 28),
                "neck": (240, neck_y),
                "hip": (240, hip_y),
                "l_elbow": (210, (neck_y + hands_y) / 2),
                "r_elbow": (270, (neck_y + hands_y) / 2),
                "l_hand": (210, hands_y),
                "r_hand": (270, hands_y),
                "l_knee": (215, 340),
                "r_knee": (265, 340),
                "l_foot": (200, 400),
                "r_foot": (280, 400),
            },
            label,
        )
        draw.line([(190, hands_y), (290, hands_y)], fill=ACCENT, width=6)
        frames.append(img)
    return frames


# Map: gif filename -> (factory, db name match fragments)
GIF_SPECS = [
    ("gif-pushups.gif", anim_pushups, ["Отжимания"]),
    ("gif-bench-press.gif", lambda: anim_bench("Жим гантелей"), ["Жим гантелей"]),
    ("gif-barbell-bench.gif", lambda: anim_bench("Жим штанги лёжа"), ["Жим штанги"]),
    ("gif-pullups.gif", anim_pullups, ["Подтягивания"]),
    ("gif-rows.gif", lambda: anim_rows("Тяга в наклоне"), ["Тяга в наклоне", "спина"]),
    ("gif-squats.gif", anim_squats, ["Приседания"]),
    ("gif-lunges.gif", anim_lunges, ["Выпады"]),
    ("gif-ohp.gif", anim_ohp, ["Жим стоя"]),
    ("gif-lateral-raise.gif", anim_lateral, ["Разведение"]),
    ("gif-biceps-curl.gif", anim_curl, ["Сгибания", "бицепс"]),
    ("gif-plank.gif", anim_plank, ["Планка"]),
    ("gif-deadlift.gif", anim_deadlift, ["Становая"]),
]


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    for filename, factory, _names in GIF_SPECS:
        frames = factory()
        save_gif(frames, OUT / filename)
    print("done", len(GIF_SPECS), "gifs ->", OUT)


if __name__ == "__main__":
    main()
