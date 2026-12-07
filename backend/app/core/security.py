"""Проверка Firebase ID-токена (вход остаётся в Firebase Authentication).

Токен проверяется по открытым ключам Google: подпись, проект, срок действия.
Сам токен потом передаётся в Firestore, поэтому правила firestore.rules
продолжают проверять каждое чтение и запись — бэкенд не обходит их.
"""

import asyncio
import re
import time
from dataclasses import dataclass

import httpx
import jwt
from cryptography.x509 import load_pem_x509_certificate

from .config import KBTU_DOMAIN, settings
from .errors import PermissionDenied, Unauthenticated, Unavailable

_CERTS_URL = "https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com"


@dataclass(frozen=True)
class AuthUser:
    uid: str
    email: str
    email_verified: bool
    name: str
    token: str | None  # None — демо-режим без Firebase
    demo: bool = False

    @property
    def is_kbtu(self) -> bool:
        """Как функция kbtu() в firestore.rules: подтверждённая почта @kbtu.kz."""
        return self.demo or (self.email_verified and re.fullmatch(r".*@kbtu[.]kz", self.email) is not None)


class _GoogleKeys:
    """Открытые ключи Google для токенов Firebase, с кэшем по Cache-Control."""

    def __init__(self) -> None:
        self._keys: dict[str, object] = {}
        self._expires = 0.0
        self._lock = asyncio.Lock()

    async def get(self, kid: str):
        if time.time() >= self._expires or kid not in self._keys:
            async with self._lock:
                if time.time() >= self._expires or kid not in self._keys:
                    await self._refresh()
        key = self._keys.get(kid)
        if key is None:
            raise Unauthenticated("Недействительный токен входа")
        return key

    async def _refresh(self) -> None:
        try:
            async with httpx.AsyncClient(timeout=10) as client:
                r = await client.get(_CERTS_URL)
                r.raise_for_status()
        except httpx.HTTPError as e:
            raise Unavailable("Нет соединения с сервером. Проверьте интернет.") from e
        self._keys = {kid: load_pem_x509_certificate(pem.encode()).public_key() for kid, pem in r.json().items()}
        max_age = 3600
        m = re.search(r"max-age=(\d+)", r.headers.get("cache-control", ""))
        if m:
            max_age = int(m.group(1))
        self._expires = time.time() + max_age


_keys = _GoogleKeys()


async def verify_firebase_token(token: str) -> AuthUser:
    try:
        header = jwt.get_unverified_header(token)
    except jwt.PyJWTError as e:
        raise Unauthenticated("Недействительный токен входа") from e
    key = await _keys.get(header.get("kid", ""))
    pid = settings.firebase_project_id
    try:
        claims = jwt.decode(
            token,
            key=key,
            algorithms=["RS256"],
            audience=pid,
            issuer=f"https://securetoken.google.com/{pid}",
            leeway=60,
        )
    except jwt.ExpiredSignatureError as e:
        raise Unauthenticated("Сессия истекла, войдите снова") from e
    except jwt.PyJWTError as e:
        raise Unauthenticated("Недействительный токен входа") from e
    uid = claims.get("sub") or ""
    if not uid:
        raise Unauthenticated("Недействительный токен входа")
    return AuthUser(
        uid=uid,
        email=(claims.get("email") or "").lower(),
        email_verified=claims.get("email_verified") is True,
        name=claims.get("name") or "",
        token=token,
    )


def demo_user(email: str | None) -> AuthUser:
    email = (email or f"demo@{KBTU_DOMAIN}").strip().lower()
    return AuthUser(uid=f"local-{email}", email=email, email_verified=True, name="", token=None, demo=True)


def require_kbtu(user: AuthUser) -> AuthUser:
    if not user.is_kbtu:
        raise PermissionDenied("permission-denied: нужна подтверждённая почта @kbtu.kz")
    return user
