"""История маршрутов вошедшего пользователя."""

from fastapi import APIRouter, Depends

from ..core.security import AuthUser
from ..schemas.history import RecentRoutes
from ..services import history_service
from .deps import kbtu_user

router = APIRouter(tags=["history"])


@router.get("/history", response_model=RecentRoutes, response_model_by_alias=True)
async def get_history(user: AuthUser = Depends(kbtu_user)):
    """Последние 10 маршрутов (новые первыми)."""
    return await history_service.get(user)


@router.put("/history", response_model=RecentRoutes, response_model_by_alias=True)
async def put_history(body: RecentRoutes, user: AuthUser = Depends(kbtu_user)):
    """Заменить историю: сервер убирает повторы и оставляет 10 последних."""
    return await history_service.put(user, body)
