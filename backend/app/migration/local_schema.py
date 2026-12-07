"""Схема локальной базы SQLite для демо-режима (без Firebase)."""

import sqlite3

SCHEMA_VERSION = 1

MIGRATIONS = {
    1: [
        # Ключ — значение (JSON). Ключ campus_local хранит то же, что прежнее приложение
        # держало в localStorage: {"seedStamp", "floors", "staff"}.
        "CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY, value TEXT NOT NULL)",
    ],
}


def migrate(conn: sqlite3.Connection) -> None:
    cur = conn.execute("PRAGMA user_version").fetchone()[0]
    for version in range(cur + 1, SCHEMA_VERSION + 1):
        for sql in MIGRATIONS[version]:
            conn.execute(sql)
        conn.execute(f"PRAGMA user_version = {version}")
    conn.commit()
