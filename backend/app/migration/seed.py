"""Стартовые планы этажей KBTU (seed/campus.json).

Файл генерирует tools/gen_seed.py. Если в Firestore этажей нет, пользователи видят эти планы;
админ может записать их в базу кнопкой «Восстановить исходные планы KBTU».
"""

import json
from functools import lru_cache
from pathlib import Path

from ..schemas.campus import FloorMap

SEED_PATH = Path(__file__).resolve().parent / "seed" / "campus.json"


@lru_cache(maxsize=1)
def seed_raw() -> str:
    return SEED_PATH.read_text(encoding="utf-8")


def seed_json() -> dict:
    return json.loads(seed_raw())


def seed_floors() -> list[FloorMap]:
    return [FloorMap.model_validate(f) for f in seed_json()["floors"]]


@lru_cache(maxsize=1)
def seed_stamp() -> str:
    """Контрольная сумма встроенных планов (как в прежнем приложении): если планы обновились,
    демо-данные перезагружаются. Считается по UTF-16, как строки в Dart."""
    raw = seed_raw()
    units = raw.encode("utf-16-le")
    h = 0
    for i in range(0, len(units), 2):
        h = (h * 31 + (units[i] | units[i + 1] << 8)) & 0x7FFFFFFF
    return f"{len(units) // 2}:{h}"
