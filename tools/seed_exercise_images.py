"""
Анатомические схемы для тестовых упражнений.

Исходники генерируются через Cursor GenerateImage и копируются в:
  backend/uploads/exercises/seed-*.jpg

Этот скрипт только проверяет наличие файлов (и опционально копирует из
каталога assets проекта Cursor, если путь задан переменной SEED_IMAGES_SRC).
"""

from __future__ import annotations

import os
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "backend" / "uploads" / "exercises"

FILES = [
    "seed-pushups.jpg",
    "seed-bench-press.jpg",
    "seed-pullups.jpg",
    "seed-rows.jpg",
    "seed-squats.jpg",
    "seed-lunges.jpg",
    "seed-ohp.jpg",
    "seed-lateral-raise.jpg",
    "seed-biceps-curl.jpg",
    "seed-plank.jpg",
]


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    src_dir = os.environ.get("SEED_IMAGES_SRC", "").strip()
    if src_dir:
        src = Path(src_dir)
        for name in FILES:
            p = src / name
            if p.is_file():
                shutil.copy2(p, OUT / name)
                print("copied", p, "->", OUT / name)

    missing = [name for name in FILES if not (OUT / name).is_file()]
    if missing:
        raise SystemExit(f"Missing images in {OUT}: {', '.join(missing)}")

    for name in FILES:
        size = (OUT / name).stat().st_size
        print("ok", OUT / name, f"({size} bytes)")


if __name__ == "__main__":
    main()
