"""Профили пользователей (users/{uid}) и роли. Роль меняет только админ — это проверяют правила Firestore."""

from ..core.errors import AppError, BadRequest
from ..core.security import AuthUser
from ..db.firestore import Firestore
from ..schemas.user import ROLE_LABELS, UserOut


def _out(uid: str, email: str, name: str, role: str) -> UserOut:
    role = "admin" if role == "admin" else "student"
    return UserOut(uid=uid, email=email, name=name, role=role, roleLabel=ROLE_LABELS[role])


async def me(user: AuthUser, display_name: str) -> UserOut:
    """Профиль с ролью. Если профиля ещё нет — создаём с ролью student."""
    if user.demo:
        # демо-режим: пользователь сразу администратор
        return _out(user.uid, user.email, display_name, "admin")
    db = Firestore(user.token or "")
    try:
        d = await db.get("users", user.uid)
        if d is None:
            try:
                await db.commit(
                    [
                        db.write_set(
                            "users",
                            user.uid,
                            {"email": user.email, "name": display_name, "role": "student"},
                            server_time="createdAt",
                        )
                    ]
                )
            except AppError:
                pass  # правила не дали создать профиль — создадим позже
            d = {}
    except AppError:
        # нет доступа к профилю — считаем обычным пользователем
        return _out(user.uid, user.email, display_name, "student")
    name = d.get("name") or display_name
    return _out(user.uid, user.email, name if isinstance(name, str) else display_name, d.get("role") or "student")


async def list_users(user: AuthUser) -> list[UserOut]:
    if user.demo:
        raise BadRequest("Доступно после подключения Firebase")
    docs = await Firestore(user.token or "").list_docs("users")
    out = [_out(uid, str(d.get("email") or ""), str(d.get("name") or ""), str(d.get("role") or "")) for uid, d in docs]
    out.sort(key=lambda u: u.email)
    return out


async def set_role(user: AuthUser, uid: str, role: str) -> None:
    if user.demo:
        raise BadRequest("Доступно после подключения Firebase")
    if uid == user.uid:
        # себя разжаловать нельзя, чтобы не остаться без админов
        raise BadRequest("Нельзя менять свою роль")
    db = Firestore(user.token or "")
    await db.commit([db.write_update("users", uid, {"role": role})])
