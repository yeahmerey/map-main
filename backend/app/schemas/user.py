"""Пользователи и роли."""

from typing import Literal

from pydantic import BaseModel

Role = Literal["student", "admin"]

ROLE_LABELS = {"student": "Пользователь", "admin": "Администратор"}


class UserOut(BaseModel):
    uid: str
    email: str
    name: str
    role: Role
    roleLabel: str


class MeIn(BaseModel):
    # Имя из Firebase Auth (displayName) — для нового профиля.
    name: str = ""


class RoleIn(BaseModel):
    role: Role


class ConfigOut(BaseModel):
    demo: bool
    projectId: str
