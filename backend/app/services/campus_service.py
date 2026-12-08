"""Данные кампуса: этажи и сотрудники.

Две реализации, как и в прежнем приложении:
- FirestoreCampusRepository — общая база в Firestore (floors/L{level}, staff/{id});
- LocalCampusRepository — демо без Firebase, данные в SQLite на сервере.
"""

import asyncio
import time
from abc import ABC, abstractmethod

from ..core.config import settings
from ..core.errors import AppError
from ..core.security import AuthUser
from ..db.firestore import Firestore
from ..db.local_store import LocalStore
from ..migration.seed import seed_floors, seed_json, seed_stamp
from ..schemas.campus import CampusData, FloorMap, Staff
from .places import apply_places


class CampusRepository(ABC):
    @abstractmethod
    async def load(self, user: AuthUser) -> CampusData: ...

    @abstractmethod
    async def save_floor(self, user: AuthUser, floor: FloorMap) -> None: ...

    @abstractmethod
    async def save_staff(self, user: AuthUser, staff: Staff) -> None: ...

    @abstractmethod
    async def delete_staff(self, user: AuthUser, staff_id: str) -> None: ...

    @abstractmethod
    async def import_seed(self, user: AuthUser) -> None:
        """Перезаписать все этажи планами из seed/campus.json."""


def _floor_doc(f: FloorMap) -> dict:
    return f.model_dump(mode="json")


class FirestoreCampusRepository(CampusRepository):
    """Firestore от имени пользователя. Прочитанное держим в памяти cache_ttl секунд:
    читать карту может любой с подтверждённой почтой @kbtu.kz (это проверяется до кэша),
    а запись всегда идёт в Firestore с токеном пользователя — права проверяют правила."""

    def __init__(self) -> None:
        self._cache: CampusData | None = None
        self._at = 0.0
        self._lock = asyncio.Lock()

    def invalidate(self) -> None:
        self._at = 0.0

    async def load(self, user: AuthUser) -> CampusData:
        if self._cache is not None and time.monotonic() - self._at < settings.cache_ttl:
            return self._cache
        async with self._lock:
            if self._cache is not None and time.monotonic() - self._at < settings.cache_ttl:
                return self._cache
            db = Firestore(user.token or "")
            floors_task = asyncio.create_task(db.list_docs("floors"))
            staff_task = asyncio.create_task(db.list_docs("staff"))
            try:
                docs = await floors_task
            except BaseException:
                staff_task.cancel()
                raise
            if docs:
                floors = sorted((FloorMap.model_validate(d) for _, d in docs), key=lambda f: f.level)
            else:
                # В облаке пусто — встроенные планы KBTU, чтобы никто не видел пустой экран.
                floors = seed_floors()
            try:
                staff = [Staff.model_validate(d) for _, d in await staff_task]
            except AppError:
                # ошибка сотрудников не мешает карте — оставляем прежний список
                staff = self._cache.staff if self._cache else []
            self._cache = CampusData(floors=apply_places(floors), staff=staff)
            self._at = time.monotonic()
            return self._cache

    async def save_floor(self, user: AuthUser, floor: FloorMap) -> None:
        db = Firestore(user.token or "")
        await db.commit([db.write_set("floors", floor.doc_id, _floor_doc(floor), server_time="updatedAt")])
        self.invalidate()

    async def save_staff(self, user: AuthUser, staff: Staff) -> None:
        db = Firestore(user.token or "")
        await db.commit([db.write_set("staff", staff.id, staff.model_dump(mode="json"))])
        self.invalidate()

    async def delete_staff(self, user: AuthUser, staff_id: str) -> None:
        await Firestore(user.token or "").delete("staff", staff_id)
        self.invalidate()

    async def import_seed(self, user: AuthUser) -> None:
        db = Firestore(user.token or "")
        await db.commit(
            [db.write_set("floors", f.doc_id, _floor_doc(f), server_time="updatedAt") for f in seed_floors()]
        )
        self.invalidate()


class LocalCampusRepository(CampusRepository):
    """Демо-режим: всё в SQLite под ключом campus_local (формат как у прежнего localStorage)."""

    KEY = "campus_local"

    def __init__(self, store: LocalStore) -> None:
        self._store = store
        self._floors: list[FloorMap] | None = None
        self._staff: list[Staff] = []
        self._lock = asyncio.Lock()

    @property
    def store(self) -> LocalStore:
        """Та же база SQLite — в ней же хранится история маршрутов демо-режима."""
        return self._store

    def _ensure_loaded(self) -> None:
        if self._floors is not None:
            return
        j = self._store.get(self.KEY)
        try:
            if j is not None:
                if j.get("seedStamp") != seed_stamp():
                    raise ValueError("seed changed")
                self._floors = [FloorMap.model_validate(f) for f in j["floors"]]
                self._staff = [Staff.model_validate(s) for s in j.get("staff") or []]
                return
        except (ValueError, KeyError, TypeError):
            pass  # повреждённые данные или новые планы — загрузим заново
        self._floors = [FloorMap.model_validate(f) for f in seed_json()["floors"]]
        self._staff = []
        self._persist()

    def _persist(self) -> None:
        self._store.set(
            self.KEY,
            {
                "seedStamp": seed_stamp(),
                "floors": [_floor_doc(f) for f in self._floors or []],
                "staff": [s.model_dump(mode="json") for s in self._staff],
            },
        )

    async def load(self, user: AuthUser) -> CampusData:
        async with self._lock:
            self._ensure_loaded()
            return CampusData(floors=apply_places(list(self._floors or [])), staff=list(self._staff))

    async def save_floor(self, user: AuthUser, floor: FloorMap) -> None:
        async with self._lock:
            self._ensure_loaded()
            self._floors = sorted([f for f in self._floors or [] if f.level != floor.level] + [floor], key=lambda f: f.level)
            self._persist()

    async def save_staff(self, user: AuthUser, staff: Staff) -> None:
        async with self._lock:
            self._ensure_loaded()
            self._staff = [s for s in self._staff if s.id != staff.id] + [staff]
            self._persist()

    async def delete_staff(self, user: AuthUser, staff_id: str) -> None:
        async with self._lock:
            self._ensure_loaded()
            self._staff = [s for s in self._staff if s.id != staff_id]
            self._persist()

    async def import_seed(self, user: AuthUser) -> None:
        async with self._lock:
            self._ensure_loaded()
            self._floors = seed_floors()
            self._persist()


_repo: CampusRepository | None = None


def get_repository() -> CampusRepository:
    global _repo
    if _repo is None:
        if settings.demo:
            _repo = LocalCampusRepository(LocalStore(settings.data_dir / "demo.sqlite3"))
        else:
            _repo = FirestoreCampusRepository()
    return _repo
