"""Campus Tap — API карты корпуса КБТУ (FastAPI).

Запуск для разработки:  uvicorn app.main:app --reload
"""

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .api.router import api_router
from .core.config import settings
from .core.errors import AppError, app_error_handler
from .db import firestore


if settings.demo and settings.public_server:
    # Защита от ошибки при деплое: в демо-режиме вход без пароля и все — администраторы.
    raise RuntimeError("DEMO=true нельзя включать на публичном сервере: поставьте DEMO=false")


@asynccontextmanager
async def lifespan(_: FastAPI):
    yield
    await firestore.close()


app = FastAPI(title="Campus Tap API", version="1.0.0", lifespan=lifespan)
app.add_exception_handler(AppError, app_error_handler)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_origin_regex=settings.cors_origin_regex,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.include_router(api_router)
