"""Настройки бэкенда из переменных окружения."""

import os
from dataclasses import dataclass, field
from pathlib import Path


def _bool(name: str, default: bool = False) -> bool:
    v = os.getenv(name)
    if v is None:
        return default
    return v.strip().lower() in {"1", "true", "yes", "on"}


@dataclass(frozen=True)
class Settings:
    # true — демо без Firebase: любая почта @kbtu.kz, данные в локальной базе SQLite.
    demo: bool = field(default_factory=lambda: _bool("DEMO"))

    # Проект Firebase: тот же, что и у прежнего приложения (аккаунты и база не меняются).
    firebase_project_id: str = field(default_factory=lambda: os.getenv("FIREBASE_PROJECT_ID", "kbtu-map-app"))

    # Куда класть SQLite-файл демо-режима.
    data_dir: Path = field(default_factory=lambda: Path(os.getenv("DATA_DIR", Path(__file__).resolve().parents[2] / "data")))

    # Сколько секунд держать этажи и сотрудников в памяти, чтобы не читать Firestore на каждый запрос.
    cache_ttl: float = field(default_factory=lambda: float(os.getenv("CACHE_TTL", "20")))

    # С каких сайтов можно обращаться к API из браузера (через запятую).
    # Локально — vite dev server; на Render — домен сайта на Vercel, например https://campus-tap.vercel.app
    cors_origins: list[str] = field(
        default_factory=lambda: [
            o.strip().rstrip("/") for o in os.getenv("CORS_ORIGINS", "http://localhost:5173").split(",") if o.strip()
        ]
    )

    # Дополнительно — по шаблону (например, предпросмотры Vercel: https://campus-tap-.*\.vercel\.app)
    cors_origin_regex: str | None = field(default_factory=lambda: os.getenv("CORS_ORIGIN_REGEX") or None)

    # Сервер в интернете (Render ставит RENDER=true): демо-режим там запрещён,
    # иначе любой стал бы администратором без пароля.
    public_server: bool = field(default_factory=lambda: _bool("RENDER") or _bool("PUBLIC_SERVER"))

    @property
    def firestore_base(self) -> str:
        return f"https://firestore.googleapis.com/v1/projects/{self.firebase_project_id}/databases/(default)/documents"

    @property
    def firestore_doc_prefix(self) -> str:
        return f"projects/{self.firebase_project_id}/databases/(default)/documents"


settings = Settings()

# Разрешённый домен университетской почты.
KBTU_DOMAIN = "kbtu.kz"
