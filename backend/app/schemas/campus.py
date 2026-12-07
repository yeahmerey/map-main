"""Модель данных кампуса. Поля и их имена совпадают с документами Firestore
(floors/L{level}, staff/{id}), поэтому старые и новые данные полностью совместимы."""

from enum import Enum

from pydantic import BaseModel, ConfigDict, field_validator


class PlaceCategory(str, Enum):
    """Категории мест — по ним работает поиск, цвет и иконка на карте."""

    classroom = "classroom"
    lecture = "lecture"
    lab = "lab"
    office = "office"
    dean = "dean"
    wc = "wc"
    wcMale = "wcMale"
    wcFemale = "wcFemale"
    food = "food"
    coffee = "coffee"
    water = "water"
    library = "library"
    coworking = "coworking"
    medical = "medical"
    hall = "hall"
    service = "service"
    other = "other"

    @property
    def label(self) -> str:
        return CATEGORY_LABELS[self]

    @property
    def is_wc(self) -> bool:
        return self in (PlaceCategory.wc, PlaceCategory.wcMale, PlaceCategory.wcFemale)

    def matches(self, f: "PlaceCategory") -> bool:
        """Подходит ли место под быстрый фильтр («Туалет» находит и мужские, и женские)."""
        return self.is_wc if f == PlaceCategory.wc else self == f


CATEGORY_LABELS = {
    PlaceCategory.classroom: "Аудитория",
    PlaceCategory.lecture: "Лекционный зал",
    PlaceCategory.lab: "Компьютерный класс / лаборатория",
    PlaceCategory.office: "Кабинет преподавателя",
    PlaceCategory.dean: "Деканат",
    PlaceCategory.wc: "Туалет",
    PlaceCategory.wcMale: "Мужской туалет",
    PlaceCategory.wcFemale: "Женский туалет",
    PlaceCategory.food: "Столовая",
    PlaceCategory.coffee: "Кофе / кафе",
    PlaceCategory.water: "Вода / кулер",
    PlaceCategory.library: "Библиотека",
    PlaceCategory.coworking: "Коворкинг",
    PlaceCategory.medical: "Медпункт",
    PlaceCategory.hall: "Зал / холл",
    PlaceCategory.service: "Служебное",
    PlaceCategory.other: "Другое",
}


class ShapeKind(str, Enum):
    """building — контур здания (стены), room — помещение, которое можно искать."""

    building = "building"
    room = "room"


class NodeKind(str, Enum):
    corridor = "corridor"
    stairs = "stairs"
    elevator = "elevator"
    entrance = "entrance"

    @property
    def is_vertical(self) -> bool:
        return self in (NodeKind.stairs, NodeKind.elevator)


def _enum_or(enum_cls, default):
    def parse(v):
        try:
            return enum_cls(v)
        except ValueError:
            return default

    return parse


class MapShape(BaseModel):
    """Фигура на плане (многоугольник). points — плоский список [x0, y0, x1, y1, ...]."""

    model_config = ConfigDict(extra="ignore")

    id: str
    kind: ShapeKind = ShapeKind.room
    points: list[float] = []
    number: str = ""
    name: str = ""
    category: PlaceCategory = PlaceCategory.other
    doorNodeId: str | None = None
    description: str = ""

    _kind = field_validator("kind", mode="before")(_enum_or(ShapeKind, ShapeKind.room))
    _cat = field_validator("category", mode="before")(_enum_or(PlaceCategory, PlaceCategory.other))

    @field_validator("number", "name", "description", mode="before")
    @classmethod
    def _str(cls, v):
        return "" if v is None else v

    @property
    def is_room(self) -> bool:
        return self.kind == ShapeKind.room

    @property
    def pts(self) -> list[tuple[float, float]]:
        p = self.points
        return [(p[i], p[i + 1]) for i in range(0, len(p) - 1, 2)]

    @property
    def title(self) -> str:
        """Как показывать место: «Аудитория 127», «Столовая», «Деканат ФИТ · 301»."""
        if self.name and self.number:
            return f"{self.name} · {self.number}"
        if self.name:
            return self.name
        if self.number:
            if self.category == PlaceCategory.classroom:
                return f"Аудитория {self.number}"
            return f"{self.category.label} {self.number}"
        return self.category.label

    @property
    def label(self) -> str:
        return self.number if self.number else self.name

    def bounds(self) -> tuple[float, float, float, float]:
        pts = self.pts
        if not pts:
            return (0.0, 0.0, 0.0, 0.0)
        xs = [p[0] for p in pts]
        ys = [p[1] for p in pts]
        return (min(xs), min(ys), max(xs), max(ys))

    def center(self) -> tuple[float, float]:
        """Центр масс многоугольника, при вырожденной площади — центр рамки."""
        pts = self.pts
        if not pts:
            return (0.0, 0.0)
        a = cx = cy = 0.0
        n = len(pts)
        for i in range(n):
            p, q = pts[i], pts[(i + 1) % n]
            c = p[0] * q[1] - q[0] * p[1]
            a += c
            cx += (p[0] + q[0]) * c
            cy += (p[1] + q[1]) * c
        if abs(a) < 1e-6:
            l, t, r, b = self.bounds()
            return (l + (r - l) / 2, t + (b - t) / 2)
        return (cx / (3 * a), cy / (3 * a))


class NavNode(BaseModel):
    """Точка навигационного графа. Лестницы/лифты с одинаковым verticalId связываются между этажами."""

    model_config = ConfigDict(extra="ignore")

    id: str
    x: float
    y: float
    kind: NodeKind = NodeKind.corridor
    verticalId: str | None = None
    name: str = ""

    _kind = field_validator("kind", mode="before")(_enum_or(NodeKind, NodeKind.corridor))

    @field_validator("name", mode="before")
    @classmethod
    def _str(cls, v):
        return "" if v is None else v

    @property
    def pos(self) -> tuple[float, float]:
        return (self.x, self.y)


class NavEdge(BaseModel):
    model_config = ConfigDict(extra="ignore")

    a: str
    b: str

    def touches(self, node_id: str) -> bool:
        return self.a == node_id or self.b == node_id


class FloorMap(BaseModel):
    """Один этаж: геометрия и граф. Хранится одним документом floors/L{level}."""

    model_config = ConfigDict(extra="ignore")

    level: int
    title: str = ""
    width: float = 1000
    height: float = 850
    metersPerUnit: float = 0.15
    shapes: list[MapShape] = []
    nodes: list[NavNode] = []
    edges: list[NavEdge] = []

    @field_validator("title", mode="before")
    @classmethod
    def _str(cls, v):
        return "" if v is None else v

    @field_validator("width", "height", "metersPerUnit", mode="before")
    @classmethod
    def _num(cls, v, info):
        if v is None:
            return {"width": 1000, "height": 850, "metersPerUnit": 0.15}[info.field_name]
        return v

    @property
    def doc_id(self) -> str:
        return f"L{self.level}"

    @property
    def rooms(self) -> list[MapShape]:
        return [s for s in self.shapes if s.is_room]

    def node(self, node_id: str | None) -> NavNode | None:
        if node_id is None:
            return None
        return next((n for n in self.nodes if n.id == node_id), None)

    def shape(self, shape_id: str | None) -> MapShape | None:
        if shape_id is None:
            return None
        return next((s for s in self.shapes if s.id == shape_id), None)

    def nearest_node(self, p: tuple[float, float], where=None) -> NavNode | None:
        best, best_d = None, float("inf")
        for n in self.nodes:
            if where is not None and not where(n):
                continue
            dx, dy = n.x - p[0], n.y - p[1]
            d = dx * dx + dy * dy
            if d < best_d:
                best_d, best = d, n
        return best


class Staff(BaseModel):
    """Преподаватель / сотрудник и его кабинет."""

    model_config = ConfigDict(extra="ignore")

    id: str
    fullName: str = ""
    position: str = ""
    department: str = ""
    level: int | None = None
    roomId: str | None = None
    email: str = ""

    @field_validator("fullName", "position", "department", "email", mode="before")
    @classmethod
    def _str(cls, v):
        return "" if v is None else v


class CampusData(BaseModel):
    floors: list[FloorMap]
    staff: list[Staff]


class DeanContact(BaseModel):
    role: str = ""
    email: str = ""


class DeanPlace(BaseModel):
    """Помещение деканата, найденное на карте по номеру."""

    level: int
    shapeId: str
    number: str


class DeanOffice(BaseModel):
    """Деканат школы: контакты и номера кабинетов (справочник seed/deans.json)."""

    model_config = ConfigDict(extra="ignore")

    id: str
    short: str
    name: str = ""
    rooms: list[str] = []
    address: str = ""
    phone: str = ""
    ext: list[str] = []
    contacts: list[DeanContact] = []
    instagram: str = ""
    # заполняется по текущим этажам: какие из rooms есть на карте
    places: list[DeanPlace] = []

    @property
    def title(self) -> str:
        return f"Деканат {self.short}"


class CampusOut(CampusData):
    """Ответ GET /api/campus: этажи, сотрудники и деканаты с привязкой к помещениям."""

    deans: list[DeanOffice] = []
