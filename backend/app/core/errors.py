"""Ошибки приложения. Код ошибки совпадает с кодами Firestore, чтобы фронтенд показывал те же тексты."""

from fastapi import Request
from fastapi.responses import JSONResponse


class AppError(Exception):
    status_code = 500
    code = "internal"

    def __init__(self, message: str = "", code: str | None = None, status_code: int | None = None):
        super().__init__(message)
        self.message = message or self.__class__.__doc__ or "Ошибка"
        if code:
            self.code = code
        if status_code:
            self.status_code = status_code


class PermissionDenied(AppError):
    """Нет доступа"""

    status_code = 403
    code = "permission-denied"


class Unauthenticated(AppError):
    """Нужно войти"""

    status_code = 401
    code = "unauthenticated"


class Unavailable(AppError):
    """Нет соединения с сервером"""

    status_code = 503
    code = "unavailable"


class NotFound(AppError):
    """Не найдено"""

    status_code = 404
    code = "not-found"


class BadRequest(AppError):
    """Неверный запрос"""

    status_code = 400
    code = "invalid-argument"


async def app_error_handler(_: Request, exc: AppError) -> JSONResponse:
    return JSONResponse(status_code=exc.status_code, content={"code": exc.code, "message": exc.message})
