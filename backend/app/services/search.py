"""Поиск мест и преподавателей с поправкой на опечатки."""

import re
from dataclasses import dataclass

from ..schemas.campus import DeanOffice, FloorMap, MapShape, PlaceCategory, Staff
from .dart_sort import dart_sort

_SEP = re.compile(r"[\s\-–—.,№#]+")


def normalize(s: str) -> str:
    s = s.lower().replace("ё", "е")
    # латиница/кириллица в номерах: 24a == 24а, 216b == 216б
    s = s.replace("a", "а").replace("b", "б").replace("c", "с")
    return _SEP.sub(" ", s).strip()


def levenshtein(a: str, b: str) -> int:
    """Расстояние Левенштейна — для опечаток в фамилиях."""
    if a == b:
        return 0
    if not a:
        return len(b)
    if not b:
        return len(a)
    prev = list(range(len(b) + 1))
    for i in range(1, len(a) + 1):
        cur = [i] + [0] * len(b)
        for j in range(1, len(b) + 1):
            cost = 0 if a[i - 1] == b[j - 1] else 1
            cur[j] = min(cur[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost)
        prev = cur
    return prev[len(b)]


def _match(text: str, q: str) -> float:
    """Оценка совпадения строки text с запросом q (оба нормализованы). 0 — нет совпадения."""
    if not text or not q:
        return 0
    if text == q:
        return 100
    if text.startswith(q):
        return 80
    words = text.split(" ")
    if any(w.startswith(q) for w in words):
        return 65
    if q in text:
        return 50
    if len(q) >= 4:
        allowed = 2 if len(q) >= 7 else 1
        for w in words:
            cut = w[: len(q)] if len(w) > len(q) else w
            if levenshtein(cut, q) <= allowed:
                return 35
    return 0


@dataclass
class SearchHit:
    level: int
    shape: MapShape
    score: float
    staff: Staff | None = None
    office: DeanOffice | None = None  # кабинет — деканат из справочника

    @property
    def category(self) -> PlaceCategory:
        return PlaceCategory.dean if self.office is not None and self.staff is None else self.shape.category

    @property
    def title(self) -> str:
        if self.staff:
            return self.staff.fullName
        if self.office is not None:
            return f"{self.office.title} · {self.shape.number}" if self.shape.number else self.office.title
        return self.shape.title

    @property
    def subtitle(self) -> str:
        floor = f"{self.level} этаж"
        if self.staff is not None:
            parts = ([self.staff.position] if self.staff.position else []) + [self.shape.title, floor]
            return " · ".join(parts)
        if self.office is not None:
            return " · ".join([p for p in (self.office.name, floor) if p])
        parts = []
        if self.shape.name and not self.shape.number:
            parts.append(self.shape.category.label)
        if self.shape.description:
            parts.append(self.shape.description)
        parts.append(floor)
        return " · ".join(parts)


def _cmp(x: float, y: float) -> int:
    return (x > y) - (x < y)


def _office_score(o: DeanOffice, q: str) -> float:
    """Совпадение запроса с деканатом: «ШИТиИ», «деканат шитии», «школа информационных…»."""
    short = normalize(o.short)
    return max(
        _match(short, q) * 1.3,
        _match(normalize(o.title), q) * 1.2,
        _match(normalize(o.name), q),
        _match(normalize(f"деканат {o.name}"), q) * 0.9,
    )


class CampusSearch:
    def __init__(self, floors: list[FloorMap], staff: list[Staff], offices: dict[str, DeanOffice] | None = None):
        self.floors = floors
        self.staff = staff
        # ID помещения → деканат (services/deans.py)
        self.offices = offices or {}

    def search(self, query: str, limit: int = 40) -> list[SearchHit]:
        q = normalize(query)
        if not q:
            return []
        hits: list[SearchHit] = []
        shape_by_id: dict[str, tuple[int, MapShape]] = {}
        for f in self.floors:
            for s in f.rooms:
                shape_by_id[s.id] = (f.level, s)
                score = max(
                    _match(normalize(s.number), q) * 1.2,
                    max(_match(normalize(s.name), q), _match(normalize(s.description), q) * 0.8),
                )
                score = max(score, _match(normalize(s.category.label), q) * 0.7)
                office = self.offices.get(s.id)
                if office is not None:
                    # кабинет деканата находится и по номеру, и по названию школы — это одно и то же место
                    score = max(score, _office_score(office, q))
                if score > 0:
                    hits.append(SearchHit(level=f.level, shape=s, score=score, office=office))
        for p in self.staff:
            loc = shape_by_id.get(p.roomId) if p.roomId is not None else None
            if loc is None:
                continue
            score = max(
                _match(normalize(p.fullName), q) * 1.1,
                max(_match(normalize(p.department), q) * 0.6, _match(normalize(p.position), q) * 0.5),
            )
            if score > 0:
                hits.append(SearchHit(level=loc[0], shape=loc[1], staff=p, score=score))

        def compare(a: SearchHit, b: SearchHit) -> int:
            c = _cmp(b.score, a.score)
            if c != 0:
                return c
            return _cmp(len(a.shape.number), len(b.shape.number))

        dart_sort(hits, compare)
        return hits[:limit]

    def by_category(self, c: PlaceCategory) -> list[SearchHit]:
        """Все места указанной категории (быстрые кнопки «Туалет», «Столовая»…)."""
        return [
            SearchHit(level=f.level, shape=s, score=1, office=self.offices.get(s.id))
            for f in self.floors
            for s in f.rooms
            if s.category.matches(c) or (c == PlaceCategory.dean and s.id in self.offices)
        ]
