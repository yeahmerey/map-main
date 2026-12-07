"""Профиль, пользователи и роли."""

from fastapi import APIRouter, Depends

from ..core.config import settings
from ..core.security import AuthUser
from ..schemas.user import ConfigOut, MeIn, RoleIn, UserOut
from ..services import user_service
from .deps import current_user, kbtu_user

router = APIRouter(tags=["users"])


@router.get("/config", response_model=ConfigOut)
async def config():
    """Режим работы: демо без Firebase или общая база."""
    return ConfigOut(demo=settings.demo, projectId=settings.firebase_project_id)


@router.post("/me", response_model=UserOut)
async def me(body: MeIn, user: AuthUser = Depends(current_user)):
    """Профиль вошедшего пользователя (создаётся при первом входе)."""
    return await user_service.me(user, body.name)


@router.get("/users", response_model=list[UserOut])
async def list_users(user: AuthUser = Depends(kbtu_user)):
    return await user_service.list_users(user)


@router.patch("/users/{uid}", status_code=204)
async def set_role(uid: str, body: RoleIn, user: AuthUser = Depends(kbtu_user)):
    await user_service.set_role(user, uid, body.role)
