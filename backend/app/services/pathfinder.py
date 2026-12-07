"""Навигационный граф всего здания и алгоритм Дейкстры: маршруты по этажам и между ними."""

import heapq
import math
from dataclasses import dataclass, field
from enum import Enum

from ..schemas.campus import FloorMap, MapShape, NavNode, NodeKind


class RouteMode(str, Enum):
    stairs = "stairs"
    elevator = "elevator"

    @property
    def label(self) -> str:
        return "По лестнице" if self == RouteMode.stairs else "На лифте"


class RouteCosts:
    """Скорость пешехода и «цена» смены этажа — в метрах-эквивалентах."""

    walk_speed = 1.3  # м/с
    stairs_per_floor = 35.0  # ~27 с на этаж (два пролёта + площадка)
    elevator_per_floor = 8.0
    elevator_wait = 40.0  # ~30 с ожидания лифта (добавляется один раз)


def dround(x: float) -> int:
    """Округление как в Dart: половина — от нуля (Python round() округляет к чётному)."""
    return int(math.floor(x + 0.5)) if x >= 0 else -int(math.floor(-x + 0.5))


def _dist(a: tuple[float, float], b: tuple[float, float]) -> float:
    dx, dy = a[0] - b[0], a[1] - b[1]
    return math.sqrt(dx * dx + dy * dy)


Point = tuple[float, float]


@dataclass
class RouteSegment:
    """Кусок маршрута на одном этаже."""

    level: int
    points: list[Point]
    # Как уходим с этажа (лестница/лифт) и на какой этаж — None для последнего куска.
    exit_kind: NodeKind | None = None
    next_level: int | None = None

    def length(self, meters_per_unit: float) -> float:
        d = 0.0
        for i in range(1, len(self.points)):
            d += _dist(self.points[i], self.points[i - 1])
        return d * meters_per_unit


@dataclass
class RouteResult:
    segments: list[RouteSegment]
    meters: float
    mode: RouteMode
    uses_elevator: bool

    @property
    def seconds(self) -> int:
        return dround(self.meters / RouteCosts.walk_speed) + (30 if self.uses_elevator else 0)

    @property
    def minutes(self) -> int:
        return min(max(math.ceil(self.seconds / 60), 1), 999)

    @property
    def levels(self) -> list[int]:
        out: list[int] = []
        for s in self.segments:
            if s.level not in out:
                out.append(s.level)
        return out

    def segment_on(self, level: int) -> RouteSegment | None:
        return next((s for s in self.segments if s.level == level), None)

    def step_text(self, i: int, floors: dict[int, FloorMap], to_title: str) -> str:
        """Текст шага навигации для куска маршрута i (один шаг = один этаж)."""
        s = self.segments[i]
        f = floors.get(s.level)
        m = dround(s.length(f.metersPerUnit if f else 0.15))
        if s.exit_kind is not None and s.next_level is not None:
            up = s.next_level > s.level
            lift = s.exit_kind == NodeKind.elevator
            return (
                f"Пройдите ~{m} м до {'лифта' if lift else 'лестницы'} и "
                f"{'поднимитесь' if up else 'спуститесь'} {'на лифте' if lift else 'по лестнице'} на {s.next_level} этаж"
            )
        if i == 0:
            return f"Пройдите ~{m} м — {to_title} будет рядом"
        return f"Вы на {s.level} этаже. Пройдите ~{m} м до цели: {to_title}"

    def instructions(self, floors: dict[int, FloorMap], to_title: str) -> list[str]:
        """Пошаговые подсказки текстом."""
        out: list[str] = []
        for s in self.segments:
            f = floors.get(s.level)
            m = dround(s.length(f.metersPerUnit if f else 0.15))
            floor_name = f"{s.level} этаже"
            if s.exit_kind is not None and s.next_level is not None:
                up = s.next_level > s.level
                lift = s.exit_kind == NodeKind.elevator
                how = "на лифте" if lift else "по лестнице"
                out.append(f"На {floor_name} пройдите ~{m} м до {'лифта' if lift else 'лестницы'}")
                out.append(f"{'Поднимитесь' if up else 'Спуститесь'} {how} на {s.next_level} этаж")
            else:
                out.append(f"На {floor_name} пройдите ~{m} м — {to_title} будет рядом")
        return out


@dataclass
class _Edge:
    to: str
    cost: float
    vertical: NodeKind | None = None


@dataclass
class _NodeRef:
    level: int
    node: NavNode


@dataclass
class CampusGraph:
    floors_list: list[FloorMap]
    _floors: dict[int, FloorMap] = field(default_factory=dict)
    _nodes: dict[str, _NodeRef] = field(default_factory=dict)
    _adj: dict[str, list[_Edge]] = field(default_factory=dict)

    def __post_init__(self) -> None:
        for f in self.floors_list:
            self._floors[f.level] = f
            by_id = {}
            for n in f.nodes:
                by_id.setdefault(n.id, n)
                self._nodes[self._key(f.level, n.id)] = _NodeRef(f.level, n)
            for e in f.edges:
                a, b = by_id.get(e.a), by_id.get(e.b)
                if a is None or b is None:
                    continue
                cost = _dist(a.pos, b.pos) * f.metersPerUnit
                self._add(self._key(f.level, a.id), _Edge(self._key(f.level, b.id), cost))
                self._add(self._key(f.level, b.id), _Edge(self._key(f.level, a.id), cost))
        # Вертикальные связи: одинаковый verticalId на соседних (по списку) этажах.
        groups: dict[str, list[_NodeRef]] = {}
        for r in self._nodes.values():
            vid = r.node.verticalId
            if r.node.kind.is_vertical and vid:
                groups.setdefault(f"{r.node.kind.value}:{vid}", []).append(r)
        for g in groups.values():
            g.sort(key=lambda r: r.level)
            for i in range(1, len(g)):
                a, b = g[i - 1], g[i]
                if a.level == b.level:
                    continue
                floors = abs(b.level - a.level)
                kind = a.node.kind
                per = RouteCosts.elevator_per_floor if kind == NodeKind.elevator else RouteCosts.stairs_per_floor
                cost = floors * per
                self._add(self._key(a.level, a.node.id), _Edge(self._key(b.level, b.node.id), cost, vertical=kind))
                self._add(self._key(b.level, b.node.id), _Edge(self._key(a.level, a.node.id), cost, vertical=kind))

    @staticmethod
    def _key(level: int, node_id: str) -> str:
        return f"{level}|{node_id}"

    def _add(self, frm: str, e: _Edge) -> None:
        self._adj.setdefault(frm, []).append(e)

    @property
    def has_elevators(self) -> bool:
        return any(r.node.kind == NodeKind.elevator for r in self._nodes.values())

    def anchor_for(self, level: int, shape: MapShape) -> NavNode | None:
        """Точка графа, от которой/к которой идём для помещения: дверь или ближайшая точка."""
        f = self._floors.get(level)
        if f is None:
            return None
        return f.node(shape.doorNodeId) or f.nearest_node(shape.center())

    def route(self, from_level: int, from_shape: str, to_level: int, to_shape: str, mode=RouteMode.stairs):
        fs = self._floors[from_level].shape(from_shape) if from_level in self._floors else None
        ts = self._floors[to_level].shape(to_shape) if to_level in self._floors else None
        if fs is None or ts is None:
            return None
        a, b = self.anchor_for(from_level, fs), self.anchor_for(to_level, ts)
        if a is None or b is None:
            return None
        return self.route_nodes(from_level, a.id, to_level, b.id, mode=mode, start=fs.center(), end=ts.center())

    def route_nodes(
        self,
        from_level: int,
        from_id: str,
        to_level: int,
        to_id: str,
        mode: RouteMode = RouteMode.stairs,
        start: Point | None = None,
        end: Point | None = None,
    ) -> RouteResult | None:
        s_key, goal = self._key(from_level, from_id), self._key(to_level, to_id)
        if s_key not in self._nodes or goal not in self._nodes:
            return None

        dist: dict[str, float] = {s_key: 0.0}
        prev: dict[str, str] = {}
        prev_vertical: dict[str, NodeKind | None] = {}
        pq: list[tuple[float, str]] = [(0.0, s_key)]
        inf = float("inf")
        while pq:
            d, u = heapq.heappop(pq)
            if d > dist.get(u, inf):
                continue  # устаревшая запись очереди
            if u == goal:
                break
            for e in self._adj.get(u, []):
                if mode == RouteMode.elevator and e.vertical == NodeKind.stairs:
                    continue
                if mode == RouteMode.stairs and e.vertical == NodeKind.elevator:
                    continue
                cost = e.cost
                # ожидание лифта — только при входе в лифт, а не на каждом этаже
                if e.vertical == NodeKind.elevator and prev_vertical.get(u) != NodeKind.elevator:
                    cost += RouteCosts.elevator_wait
                nd = d + cost
                if nd < dist.get(e.to, inf):
                    dist[e.to] = nd
                    prev[e.to] = u
                    prev_vertical[e.to] = e.vertical
                    heapq.heappush(pq, (nd, e.to))
        if goal not in dist:
            return None

        path = [goal]
        while path[-1] != s_key:
            path.append(prev[path[-1]])
        keys = list(reversed(path))

        segments: list[RouteSegment] = []
        pts: list[Point] = []
        level = self._nodes[keys[0]].level
        uses_elevator = False
        if start is not None:
            pts.append(start)
        for i, k in enumerate(keys):
            r = self._nodes[k]
            if r.level != level:
                prev_node = self._nodes[keys[i - 1]].node
                if prev_node.kind == NodeKind.elevator:
                    uses_elevator = True
                segments.append(RouteSegment(level, pts, exit_kind=prev_node.kind, next_level=r.level))
                pts = []
                level = r.level
            pts.append(r.node.pos)
        if end is not None:
            pts.append(end)
        segments.append(RouteSegment(level, pts))
        # Промежуточные этажи, где просто проходим по шахте, не показываем — склеиваем.
        merged: list[RouteSegment] = []
        for s in segments:
            pass_through = len(s.points) <= 1 and s.exit_kind is not None
            if pass_through and merged:
                last = merged.pop()
                merged.append(RouteSegment(last.level, last.points, exit_kind=last.exit_kind, next_level=s.next_level))
            else:
                merged.append(s)
        return RouteResult(segments=merged, meters=dist[goal], mode=mode, uses_elevator=uses_elevator)

    def entrances(self) -> list[tuple[int, NavNode]]:
        """Входы в здание (для «Я у входа»)."""
        return [(r.level, r.node) for r in self._nodes.values() if r.node.kind == NodeKind.entrance]
