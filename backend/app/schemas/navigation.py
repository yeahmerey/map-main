"""Схемы маршрутов, поиска и проверки этажа."""

from pydantic import BaseModel, ConfigDict, Field

from .campus import NodeKind, PlaceCategory


class RoutePoint(BaseModel):
    """Начало или конец маршрута: помещение (shapeId) или точка графа (nodeId, например вход)."""

    level: int
    shapeId: str | None = None
    nodeId: str | None = None


class RouteRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    from_: RoutePoint = Field(alias="from")
    to: RoutePoint
    toTitle: str = ""


class RouteSegmentOut(BaseModel):
    level: int
    points: list[list[float]]
    exitKind: NodeKind | None = None
    nextLevel: int | None = None
    meters: float


class RouteOut(BaseModel):
    mode: str  # stairs | elevator
    modeLabel: str
    meters: float
    seconds: int
    minutes: int
    usesElevator: bool
    levels: list[int]
    segments: list[RouteSegmentOut]
    steps: list[str]  # текст шага для каждого куска маршрута
    instructions: list[str]


class SearchHitOut(BaseModel):
    level: int
    shapeId: str
    staffId: str | None = None
    category: PlaceCategory
    title: str
    subtitle: str
    score: float


class FloorCheckOut(BaseModel):
    rooms: int
    noDoor: int
    lonely: int
    noId: int
    parts: int
    text: str
