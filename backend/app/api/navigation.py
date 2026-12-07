"""Маршруты и поиск."""

from fastapi import APIRouter, Depends, Query

from ..core.security import AuthUser
from ..schemas.campus import PlaceCategory
from ..schemas.navigation import RouteOut, RouteRequest, SearchHitOut
from ..services import navigation_service
from ..services.campus_service import get_repository
from .deps import kbtu_user

router = APIRouter(tags=["navigation"])


@router.post("/route", response_model=list[RouteOut])
async def build_route(body: RouteRequest, user: AuthUser = Depends(kbtu_user)):
    """Маршрут «откуда → куда»: по лестнице и, если нужно, на лифте. Пустой список — не найден."""
    data = await get_repository().load(user)
    return navigation_service.routes(data, body.from_, body.to, body.toTitle)


@router.get("/search", response_model=list[SearchHitOut])
async def search(
    q: str = "",
    category: PlaceCategory | None = None,
    limit: int = Query(40, ge=1, le=200),
    user: AuthUser = Depends(kbtu_user),
):
    """Поиск по номеру, названию, категории и фамилии преподавателя; либо все места категории."""
    data = await get_repository().load(user)
    if q.strip():
        return navigation_service.search(data, q, limit)
    if category is not None:
        return navigation_service.by_category(data, category)
    return []
