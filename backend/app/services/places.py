"""Справочник известных мест (seed/places.json): названия помещений по номеру кабинета.

Как и деканаты, привязка идёт по номеру, поэтому справочник работает и с планами в Firestore.
Название подставляется при загрузке карты, только если у помещения его ещё нет: правка
в редакторе важнее. В базу ничего не пишется — после сохранения этажа в редакторе
названия окажутся и в Firestore."""

import json
from functools import lru_cache
from pathlib import Path

import math

from ..schemas.campus import FloorMap, NavEdge, NavNode, NodeKind, PlaceCategory
from .search import normalize

PLACES_PATH = Path(__file__).resolve().parents[1] / "migration" / "seed" / "places.json"

# категории «по умолчанию» — их заменяем категорией из справочника
_GENERIC = {PlaceCategory.classroom, PlaceCategory.other}


@lru_cache(maxsize=1)
def _raw() -> dict:
    return json.loads(PLACES_PATH.read_text(encoding="utf-8"))


def places() -> tuple[dict, ...]:
    return tuple(_raw()["places"])


def entrances() -> tuple[dict, ...]:
    return tuple(_raw().get("entrances") or [])


def _with_entrance(f: FloorMap, e: dict) -> FloorMap:
    """Вход, которого нет на плане (например, с ул. Казыбек би): точка входа и связь
    с ближайшей точкой коридора — так он есть и на карте, и в маршрутах, и в «Я у входа»."""
    x, y = float(e["x"]), float(e["y"])
    ids = {n.id for n in f.nodes}
    if e["id"] in ids:
        return f
    if any(n.kind == NodeKind.entrance and math.hypot(n.x - x, n.y - y) < 40 for n in f.nodes):
        return f  # админ уже поставил свой вход здесь
    near = [n for n in f.nodes if n.kind == NodeKind.corridor]
    if not near:
        return f
    to = min(near, key=lambda n: math.hypot(n.x - x, n.y - y))
    if math.hypot(to.x - x, to.y - y) > 150:
        return f  # план другой — не связываем вслепую
    node = NavNode(id=e["id"], x=x, y=y, kind=NodeKind.entrance, name=e["name"])
    return f.model_copy(update={"nodes": [*f.nodes, node], "edges": [*f.edges, NavEdge(a=node.id, b=to.id)]})


def apply_places(floors: list[FloorMap]) -> list[FloorMap]:
    """Копии этажей с названиями из справочника (исходные объекты не меняются)."""
    by_level: dict[int, list[dict]] = {}
    for p in places():
        by_level.setdefault(p["level"], []).append(p)
    out = []
    for f in floors:
        todo = by_level.get(f.level)
        if not todo:
            out.append(f)
            continue
        shapes = list(f.shapes)
        changed = False
        for i, s in enumerate(shapes):
            if not s.is_room:
                continue
            for p in todo:
                if "match" in p:
                    hit = s.name == p["match"].get("name")
                else:
                    hit = not s.name and bool(s.number) and normalize(s.number) == normalize(p["number"])
                if not hit:
                    continue
                upd: dict = {"name": p["name"]}
                cat = p.get("category")
                if cat and (s.category in _GENERIC or "match" in p):
                    upd["category"] = PlaceCategory(cat)
                if p.get("description") and not s.description:
                    upd["description"] = p["description"]
                shapes[i] = s.model_copy(update=upd)
                changed = True
                break
        out.append(f.model_copy(update={"shapes": shapes}) if changed else f)
    for e in entrances():
        out = [_with_entrance(f, e) if f.level == e["level"] else f for f in out]
    return out
