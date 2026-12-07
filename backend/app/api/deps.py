"""Общие зависимости эндпоинтов: кто делает запрос."""

from fastapi import Header

from ..core.config import settings
from ..core.errors import Unauthenticated
from ..core.security import AuthUser, demo_user, require_kbtu, verify_firebase_token


async def current_user(
    authorization: str | None = Header(default=None),
    x_demo_user: str | None = Header(default=None),
) -> AuthUser:
    """Вошедший пользователь. С Firebase — по ID-токену, в демо — по почте из заголовка."""
    if settings.demo:
        return demo_user(x_demo_user)
    if not authorization or not authorization.lower().startswith("bearer "):
        raise Unauthenticated("Нужно войти")
    return await verify_firebase_token(authorization.split(" ", 1)[1].strip())


async def kbtu_user(
    authorization: str | None = Header(default=None),
    x_demo_user: str | None = Header(default=None),
) -> AuthUser:
    """Пользователь с подтверждённой почтой @kbtu.kz — только он видит карту (как в firestore.rules)."""
    return require_kbtu(await current_user(authorization, x_demo_user))
