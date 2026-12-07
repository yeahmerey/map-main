"""История маршрутов пользователя: последние 10 пар «откуда → куда»."""

from pydantic import BaseModel, Field, field_validator

MAX_RECENT = 10


class RoutePlace(BaseModel):
    """Точка маршрута: помещение (shapeId) или точка графа (nodeId, например вход)."""

    level: int
    shapeId: str | None = None
    nodeId: str | None = None
    title: str = Field("", max_length=200)
    short: str = Field("", max_length=100)

    @property
    def key(self) -> str:
        return f"{self.level}:{self.shapeId or ''}:{self.nodeId or ''}"


class RecentRoute(BaseModel):
    from_: RoutePlace = Field(alias="from")
    to: RoutePlace
    at: int = 0  # время построения, мс с 1970 (Date.now() в браузере)

    model_config = {"populate_by_name": True}

    @property
    def key(self) -> str:
        return f"{self.from_.key}>{self.to.key}"


class RecentRoutes(BaseModel):
    items: list[RecentRoute] = []

    @field_validator("items")
    @classmethod
    def _trim(cls, v: list[RecentRoute]) -> list[RecentRoute]:
        """Без повторов (остаётся первый — самый свежий) и не больше MAX_RECENT."""
        seen, out = set(), []
        for r in v:
            if r.key in seen:
                continue
            seen.add(r.key)
            out.append(r)
        return out[:MAX_RECENT]
