"""Этажи и сотрудники."""

from fastapi import APIRouter, Depends

from ..core.errors import BadRequest
from ..core.security import AuthUser
from ..schemas.campus import CampusOut, FloorMap, Staff
from ..schemas.navigation import FloorCheckOut
from ..services.campus_service import get_repository
from ..services.deans import resolve as resolve_deans
from ..services.floor_check import check_floor
from .deps import kbtu_user

router = APIRouter(tags=["campus"])


@router.get("/campus", response_model=CampusOut)
async def get_campus(user: AuthUser = Depends(kbtu_user)):
    """Все этажи (по возрастанию), сотрудники и деканаты с кабинетами на карте."""
    data = await get_repository().load(user)
    return CampusOut(floors=data.floors, staff=data.staff, deans=resolve_deans(data.floors))


@router.put("/floors/{level}", status_code=204)
async def save_floor(level: int, floor: FloorMap, user: AuthUser = Depends(kbtu_user)):
    if floor.level != level:
        raise BadRequest("Номер этажа не совпадает")
    await get_repository().save_floor(user, floor)


@router.post("/floors/import-seed", status_code=204)
async def import_seed(user: AuthUser = Depends(kbtu_user)):
    """Заменить все этажи исходными планами KBTU."""
    await get_repository().import_seed(user)


@router.post("/floors/check", response_model=FloorCheckOut)
async def check(floor: FloorMap, _: AuthUser = Depends(kbtu_user)):
    """Проверка этажа из редактора (ещё не сохранённого)."""
    return check_floor(floor)


@router.put("/staff/{staff_id}", status_code=204)
async def save_staff(staff_id: str, staff: Staff, user: AuthUser = Depends(kbtu_user)):
    if staff.id != staff_id:
        raise BadRequest("id сотрудника не совпадает")
    await get_repository().save_staff(user, staff)


@router.delete("/staff/{staff_id}", status_code=204)
async def delete_staff(staff_id: str, user: AuthUser = Depends(kbtu_user)):
    await get_repository().delete_staff(user, staff_id)
