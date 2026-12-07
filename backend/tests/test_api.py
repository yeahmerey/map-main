"""API в демо-режиме (без Firebase) и кодирование документов Firestore."""

import importlib

import pytest
from fastapi.testclient import TestClient

from app.db.firestore import decode_fields, encode_fields
from app.services.dart_sort import dart_sort


@pytest.fixture()
def client(tmp_path, monkeypatch):
    monkeypatch.setenv("DEMO", "true")
    monkeypatch.setenv("DATA_DIR", str(tmp_path))
    import app.core.config as config

    importlib.reload(config)
    import app.services.campus_service as cs

    monkeypatch.setattr(cs, "settings", config.settings)
    monkeypatch.setattr(cs, "_repo", None)
    import app.api.deps as deps
    import app.api.users as users

    monkeypatch.setattr(deps, "settings", config.settings)
    monkeypatch.setattr(users, "settings", config.settings)
    from app.main import app

    return TestClient(app, headers={"X-Demo-User": "i_ivanov@kbtu.kz"})


def test_config_and_me(client):
    assert client.get("/api/config").json()["demo"] is True
    me = client.post("/api/me", json={"name": "Иван"}).json()
    assert me["role"] == "admin" and me["email"] == "i_ivanov@kbtu.kz"


def test_campus_route_search(client):
    data = client.get("/api/campus").json()
    assert [f["level"] for f in data["floors"]] == [0, 1, 2, 3, 4, 5]
    f1 = data["floors"][1]
    a = next(s for s in f1["shapes"] if s["number"] == "127")
    b = next(s for f in data["floors"] for s in f["shapes"] if s["number"] == "444")
    routes = client.post(
        "/api/route",
        json={"from": {"level": 4, "shapeId": b["id"]}, "to": {"level": 1, "shapeId": a["id"]}, "toTitle": "Аудитория 127"},
    ).json()
    assert [r["mode"] for r in routes] == ["stairs", "elevator"]
    assert len(routes[0]["steps"]) == len(routes[0]["segments"])
    hits = client.get("/api/search", params={"q": "127"}).json()
    assert hits[0]["title"] == "Аудитория 127"
    assert client.get("/api/search", params={"category": "wc"}).json()


def test_save_floor_and_staff(client):
    data = client.get("/api/campus").json()
    f = data["floors"][2]
    f["title"] = "Второй"
    assert client.put("/api/floors/2", json=f).status_code == 204
    assert client.get("/api/campus").json()["floors"][2]["title"] == "Второй"
    staff = {"id": "s1", "fullName": "Петров", "roomId": f["shapes"][-1]["id"], "level": 2}
    assert client.put("/api/staff/s1", json=staff).status_code == 204
    assert client.get("/api/campus").json()["staff"][0]["fullName"] == "Петров"
    assert client.delete("/api/staff/s1").status_code == 204
    assert client.get("/api/campus").json()["staff"] == []
    assert client.post("/api/floors/import-seed").status_code == 204
    assert client.get("/api/campus").json()["floors"][2]["title"] != "Второй"
    check = client.post("/api/floors/check", json=f).json()
    assert check["text"].startswith("Помещений:")


def test_firestore_codec_types():
    doc = {"level": 1, "width": 1160.0, "points": [58.0, 70.0], "doorNodeId": None, "ok": True, "m": {"a": "b"}}
    enc = encode_fields(doc)
    assert enc["level"] == {"integerValue": "1"}
    assert enc["width"] == {"doubleValue": 1160.0}
    assert enc["doorNodeId"] == {"nullValue": None}
    assert enc["ok"] == {"booleanValue": True}
    assert decode_fields(enc) == doc


def test_dart_sort_sorts():
    import random

    rnd = random.Random(1)
    for n in (5, 40, 200):
        a = [rnd.randint(0, 9) for _ in range(n)]
        dart_sort(a, lambda x, y: (x > y) - (x < y))
        assert a == sorted(a)
