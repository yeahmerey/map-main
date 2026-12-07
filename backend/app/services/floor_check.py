"""Проверка этажа в редакторе: комнаты без двери, точки без связей, связность графа."""

from ..schemas.campus import FloorMap
from ..schemas.navigation import FloorCheckOut


def check_floor(f: FloorMap) -> FloorCheckOut:
    node_ids = {n.id for n in f.nodes}
    rooms = f.rooms
    no_door = [s for s in rooms if s.doorNodeId is None or s.doorNodeId not in node_ids]
    lonely = [n for n in f.nodes if not any(e.touches(n.id) for e in f.edges)]
    no_id = [n for n in f.nodes if n.kind.is_vertical and not (n.verticalId or "")]

    # связность графа этажа
    adj: dict[str, list[str]] = {}
    for e in f.edges:
        adj.setdefault(e.a, []).append(e.b)
        adj.setdefault(e.b, []).append(e.a)
    parts = 0
    seen: set[str] = set()
    for n in f.nodes:
        if n.id in seen:
            continue
        parts += 1
        stack = [n.id]
        while stack:
            x = stack.pop()
            if x in seen:
                continue
            seen.add(x)
            stack.extend(adj.get(x, []))

    no_door_names = ", ".join((s.label or s.title) for s in no_door[:8])
    lines = [
        f"Помещений: {len(rooms)}",
        f"Без двери: {len(no_door)}" + ("" if not no_door else f" ({no_door_names}…)"),
        f"Точек без связей: {len(lonely)}",
        f"Лестниц/лифтов без ID: {len(no_id)}",
        f"Отдельных частей графа: {parts}"
        + (
            "\n(части без лестниц между собой на этом этаже не соединены — это нормально, "
            "если они связаны через другой этаж)"
            if parts > 1
            else ""
        ),
    ]
    return FloorCheckOut(
        rooms=len(rooms), noDoor=len(no_door), lonely=len(lonely), noId=len(no_id), parts=parts, text="\n".join(lines)
    )
