"""Справочник деканатов (seed/deans.json) и привязка к помещениям карты по номеру кабинета.

Привязка идёт по номеру, а не по ID фигуры: так справочник работает и с планами в Firestore,
и после правок в редакторе, пока у кабинета тот же номер."""

import json
from functools import lru_cache
from pathlib import Path

from ..schemas.campus import DeanOffice, DeanPlace, FloorMap, MapShape
from .search import normalize

DEANS_PATH = Path(__file__).resolve().parents[1] / "migration" / "seed" / "deans.json"


@lru_cache(maxsize=1)
def _offices() -> tuple[DeanOffice, ...]:
    raw = json.loads(DEANS_PATH.read_text(encoding="utf-8"))
    return tuple(DeanOffice.model_validate(o) for o in raw["offices"])


# Решение для одного и того же списка этажей не пересчитываем (данные кэшируются репозиторием).
_resolved: tuple[list[FloorMap], list[DeanOffice], dict[str, DeanOffice]] | None = None


def resolve(floors: list[FloorMap]) -> list[DeanOffice]:
    return _resolve(floors)[0]


def office_by_shape(floors: list[FloorMap]) -> dict[str, DeanOffice]:
    """ID помещения → деканат, который в нём находится."""
    return _resolve(floors)[1]


def _resolve(floors: list[FloorMap]):
    global _resolved
    if _resolved is not None and _resolved[0] is floors:
        return _resolved[1], _resolved[2]
    rooms: dict[str, tuple[int, MapShape]] = {}
    for f in floors:
        for s in f.rooms:
            if s.number:
                rooms.setdefault(normalize(s.number), (f.level, s))
    out: list[DeanOffice] = []
    by_shape: dict[str, DeanOffice] = {}
    for o in _offices():
        places = []
        for num in o.rooms:
            hit = rooms.get(normalize(num))
            if hit is not None:
                places.append(DeanPlace(level=hit[0], shapeId=hit[1].id, number=hit[1].number))
        office = o.model_copy(update={"places": places})
        out.append(office)
        for p in places:
            by_shape.setdefault(p.shapeId, office)
    _resolved = (floors, out, by_shape)
    return out, by_shape
