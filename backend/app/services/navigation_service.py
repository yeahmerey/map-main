"""Маршруты «откуда → куда» во всех режимах и поиск — поверх данных кампуса."""

from ..schemas.campus import CampusData, PlaceCategory
from ..schemas.navigation import RouteOut, RoutePoint, RouteSegmentOut, SearchHitOut
from .deans import office_by_shape
from .pathfinder import CampusGraph, RouteMode, RouteResult
from .search import CampusSearch, SearchHit

# Граф строится заново только когда меняются данные (новый объект CampusData).
_graph_cache: tuple[int, CampusGraph] | None = None


def graph_for(data: CampusData) -> CampusGraph:
    global _graph_cache
    if _graph_cache is None or _graph_cache[0] != id(data.floors):
        _graph_cache = (id(data.floors), CampusGraph(data.floors))
    return _graph_cache[1]


def _resolve(data: CampusData, graph: CampusGraph, p: RoutePoint):
    """Точка графа и точка на карте для начала/конца маршрута."""
    f = next((x for x in data.floors if x.level == p.level), None)
    if f is None:
        return None
    if p.nodeId is not None:
        n = f.node(p.nodeId)
        return None if n is None else (n.id, n.pos)
    s = f.shape(p.shapeId)
    if s is None:
        return None
    n = graph.anchor_for(p.level, s)
    return None if n is None else (n.id, s.center())


def routes(data: CampusData, frm: RoutePoint, to: RoutePoint, to_title: str) -> list[RouteOut]:
    """[0] — по лестнице, [1] — на лифте (если лифт нужен и до цели им можно добраться)."""
    graph = graph_for(data)
    a, b = _resolve(data, graph, frm), _resolve(data, graph, to)
    if a is None or b is None:
        return []

    def run(m: RouteMode):
        return graph.route_nodes(frm.level, a[0], to.level, b[0], mode=m, start=a[1], end=b[1])

    out: list[RouteResult] = []
    stairs = run(RouteMode.stairs)
    lift = run(RouteMode.elevator) if frm.level != to.level else None
    if stairs is not None:
        out.append(stairs)
    if lift is not None and lift.uses_elevator:
        out.append(lift)
    floors = {f.level: f for f in data.floors}
    return [_route_out(r, floors, to_title) for r in out]


def _route_out(r: RouteResult, floors, to_title: str) -> RouteOut:
    return RouteOut(
        mode=r.mode.value,
        modeLabel=r.mode.label,
        meters=r.meters,
        seconds=r.seconds,
        minutes=r.minutes,
        usesElevator=r.uses_elevator,
        levels=r.levels,
        segments=[
            RouteSegmentOut(
                level=s.level,
                points=[[p[0], p[1]] for p in s.points],
                exitKind=s.exit_kind,
                nextLevel=s.next_level,
                meters=s.length(floors[s.level].metersPerUnit if s.level in floors else 0.15),
            )
            for s in r.segments
        ],
        steps=[r.step_text(i, floors, to_title) for i in range(len(r.segments))],
        instructions=r.instructions(floors, to_title),
    )


def _hit_out(h: SearchHit) -> SearchHitOut:
    return SearchHitOut(
        level=h.level,
        shapeId=h.shape.id,
        staffId=h.staff.id if h.staff else None,
        category=h.category,
        title=h.title,
        subtitle=h.subtitle,
        score=h.score,
    )


def search(data: CampusData, q: str, limit: int = 40) -> list[SearchHitOut]:
    return [_hit_out(h) for h in CampusSearch(data.floors, data.staff, office_by_shape(data.floors)).search(q, limit=limit)]


def by_category(data: CampusData, c: PlaceCategory) -> list[SearchHitOut]:
    return [_hit_out(h) for h in CampusSearch(data.floors, data.staff, office_by_shape(data.floors)).by_category(c)]
