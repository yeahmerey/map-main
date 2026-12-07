"""Клиент Firestore через REST API.

Каждый запрос идёт с ID-токеном вошедшего пользователя (Authorization: Bearer),
поэтому Firestore применяет те же правила firestore.rules, что и раньше:
читать могут пользователи с подтверждённой почтой @kbtu.kz, менять — только admin.
Ключ сервисного аккаунта не нужен и не хранится.
"""

import base64
from typing import Any

import httpx

from ..core.config import settings
from ..core.errors import AppError, NotFound, PermissionDenied, Unauthenticated, Unavailable

# ---------------------------------------------------------------- кодирование значений


def encode_value(v: Any) -> dict:
    if v is None:
        return {"nullValue": None}
    if isinstance(v, bool):
        return {"booleanValue": v}
    if isinstance(v, int):
        return {"integerValue": str(v)}
    if isinstance(v, float):
        return {"doubleValue": v}
    if isinstance(v, str):
        return {"stringValue": v}
    if isinstance(v, (list, tuple)):
        return {"arrayValue": {"values": [encode_value(x) for x in v]}}
    if isinstance(v, dict):
        return {"mapValue": {"fields": encode_fields(v)}}
    raise TypeError(f"Нельзя сохранить в Firestore: {type(v).__name__}")


def encode_fields(d: dict) -> dict:
    return {k: encode_value(v) for k, v in d.items()}


def decode_value(v: dict) -> Any:
    if "nullValue" in v:
        return None
    if "booleanValue" in v:
        return v["booleanValue"]
    if "integerValue" in v:
        return int(v["integerValue"])
    if "doubleValue" in v:
        return float(v["doubleValue"])
    if "stringValue" in v:
        return v["stringValue"]
    if "timestampValue" in v:
        return v["timestampValue"]
    if "referenceValue" in v:
        return v["referenceValue"]
    if "bytesValue" in v:
        return base64.b64decode(v["bytesValue"])
    if "geoPointValue" in v:
        return dict(v["geoPointValue"])
    if "arrayValue" in v:
        return [decode_value(x) for x in v["arrayValue"].get("values", [])]
    if "mapValue" in v:
        return decode_fields(v["mapValue"].get("fields", {}))
    return None


def decode_fields(fields: dict) -> dict:
    return {k: decode_value(v) for k, v in fields.items()}


def doc_id(doc: dict) -> str:
    return doc["name"].rsplit("/", 1)[-1]


# ---------------------------------------------------------------- клиент

_client: httpx.AsyncClient | None = None


def _http() -> httpx.AsyncClient:
    global _client
    if _client is None:
        _client = httpx.AsyncClient(timeout=20)
    return _client


async def close() -> None:
    global _client
    if _client is not None:
        await _client.aclose()
        _client = None


def _raise_for(r: httpx.Response) -> None:
    if r.is_success:
        return
    try:
        err = r.json().get("error", {})
    except ValueError:
        err = {}
    status = err.get("status", "")
    msg = err.get("message", r.text[:300])
    if r.status_code == 403 or status == "PERMISSION_DENIED":
        raise PermissionDenied(f"permission-denied: {msg}")
    if r.status_code == 401 or status == "UNAUTHENTICATED":
        raise Unauthenticated(msg)
    if r.status_code == 404 or status == "NOT_FOUND":
        raise NotFound(msg)
    if r.status_code in (429, 500, 502, 503, 504) or status == "UNAVAILABLE":
        raise Unavailable(f"unavailable: {msg}")
    raise AppError(msg, code=status.lower().replace("_", "-") or "internal", status_code=r.status_code)


class Firestore:
    """Документы Firestore от имени пользователя с токеном token."""

    def __init__(self, token: str):
        self._headers = {"Authorization": f"Bearer {token}"}
        self._base = settings.firestore_base
        self._prefix = settings.firestore_doc_prefix

    async def _send(self, method: str, url: str, **kw) -> httpx.Response:
        try:
            r = await _http().request(method, url, headers=self._headers, **kw)
        except httpx.HTTPError as e:
            raise Unavailable("unavailable: нет соединения с Firestore") from e
        _raise_for(r)
        return r

    async def list_docs(self, collection: str) -> list[tuple[str, dict]]:
        out: list[tuple[str, dict]] = []
        token = None
        while True:
            params = {"pageSize": 300}
            if token:
                params["pageToken"] = token
            r = await self._send("GET", f"{self._base}/{collection}", params=params)
            j = r.json()
            for d in j.get("documents", []):
                out.append((doc_id(d), decode_fields(d.get("fields", {}))))
            token = j.get("nextPageToken")
            if not token:
                return out

    async def get(self, collection: str, id_: str) -> dict | None:
        try:
            r = await self._send("GET", f"{self._base}/{collection}/{id_}")
        except NotFound:
            return None
        return decode_fields(r.json().get("fields", {}))

    def write_set(self, collection: str, id_: str, data: dict, server_time: str | None = None) -> dict:
        """Запись «как set()»: документ целиком. server_time — поле с серверным временем."""
        w: dict = {"update": {"name": f"{self._prefix}/{collection}/{id_}", "fields": encode_fields(data)}}
        if server_time:
            w["updateTransforms"] = [{"fieldPath": server_time, "setToServerValue": "REQUEST_TIME"}]
        return w

    def write_update(self, collection: str, id_: str, data: dict) -> dict:
        """Запись «как update()»: только указанные поля, документ должен существовать."""
        return {
            "update": {"name": f"{self._prefix}/{collection}/{id_}", "fields": encode_fields(data)},
            "updateMask": {"fieldPaths": list(data.keys())},
            "currentDocument": {"exists": True},
        }

    async def commit(self, writes: list[dict]) -> None:
        """Все записи применяются атомарно (как batch)."""
        await self._send("POST", f"{self._base}:commit", json={"writes": writes})

    async def delete(self, collection: str, id_: str) -> None:
        await self._send("DELETE", f"{self._base}/{collection}/{id_}")
