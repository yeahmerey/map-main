"""История маршрутов: Firestore recentRoutes/{uid} (только свой документ — см. firestore.rules),
в демо-режиме — локальная база SQLite."""

from ..core.security import AuthUser
from ..db.firestore import Firestore
from ..schemas.history import RecentRoutes
from .campus_service import LocalCampusRepository, get_repository

COLLECTION = "recentRoutes"


def _dump(h: RecentRoutes) -> dict:
    return {"items": [r.model_dump(mode="json", by_alias=True) for r in h.items]}


def _local_key(user: AuthUser) -> str:
    return f"recent_routes:{user.uid}"


async def get(user: AuthUser) -> RecentRoutes:
    if user.demo:
        repo = get_repository()
        raw = repo.store.get(_local_key(user)) if isinstance(repo, LocalCampusRepository) else None
    else:
        raw = await Firestore(user.token or "").get(COLLECTION, user.uid)
    try:
        return RecentRoutes.model_validate(raw or {})
    except ValueError:
        return RecentRoutes()  # повреждённый документ — начинаем историю заново


async def put(user: AuthUser, h: RecentRoutes) -> RecentRoutes:
    """Сохранить список целиком (последняя запись побеждает)."""
    if user.demo:
        repo = get_repository()
        if isinstance(repo, LocalCampusRepository):
            repo.store.set(_local_key(user), _dump(h))
        return h
    db = Firestore(user.token or "")
    await db.commit([db.write_set(COLLECTION, user.uid, _dump(h), server_time="updatedAt")])
    return h
