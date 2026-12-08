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


def test_known_places(client):
    floors = {f["level"]: f for f in client.get("/api/campus").json()["floors"]}
    rooms = {(lvl, s["number"]): s for lvl, f in floors.items() for s in f["shapes"] if s["kind"] == "room"}
    assert rooms[(4, "466")]["name"] == "Ректор" and rooms[(4, "466")]["category"] == "office"
    assert rooms[(0, "47")]["name"] == "Лаборатория Gamedev" and rooms[(0, "47")]["category"] == "lab"
    # круглый атриум 2 этажа — Зал Независимости
    assert any(s["name"] == "Зал Независимости" for s in floors[2]["shapes"])
    hit = client.get("/api/search", params={"q": "Gamedev"}).json()[0]
    assert hit["level"] == 0 and "Gamedev" in hit["title"]
    # вход с ул. Казыбек би: есть на 1 этаже и от него строится маршрут
    north = next(n for n in floors[1]["nodes"] if n["id"] == "n1_kazybek")
    assert north["kind"] == "entrance"
    room = next(s for s in floors[1]["shapes"] if s["number"] == "127")
    routes = client.post(
        "/api/route",
        json={"from": {"level": 1, "nodeId": north["id"]}, "to": {"level": 1, "shapeId": room["id"]}},
    ).json()
    assert routes and routes[0]["segments"][0]["level"] == 1


def test_dean_offices(client):
    data = client.get("/api/campus").json()
    site = next(d for d in data["deans"] if d["short"] == "ШИТиИ")
    assert [p["number"] for p in site["places"]] == ["264"]
    assert site["contacts"][0]["email"] == "site_1course@kbtu.kz"
    # «ШИТиИ», «деканат шитии» и «264» ведут в один и тот же кабинет
    by_name = client.get("/api/search", params={"q": "ШИТиИ"}).json()[0]
    by_dean = client.get("/api/search", params={"q": "деканат шитии"}).json()[0]
    by_room = client.get("/api/search", params={"q": "264"}).json()[0]
    assert by_name["shapeId"] == by_dean["shapeId"] == by_room["shapeId"] == site["places"][0]["shapeId"]
    assert by_room["title"] == "Деканат ШИТиИ · 264" and by_room["category"] == "dean"
    # латинская A в справочнике совпадает с номером на карте
    ise = next(d for d in data["deans"] if d["short"] == "МШЭ")
    assert {p["number"] for p in ise["places"]} == {"400a", "403"}
    deans = client.get("/api/search", params={"category": "dean"}).json()
    assert {"Деканат ШИТиИ · 264", "Деканат БШ · 440"} <= {h["title"] for h in deans}


def test_history(client):
    assert client.get("/api/history").json() == {"items": []}

    def item(a, b, at):
        return {"from": {"level": 3, "shapeId": a, "title": a, "short": a}, "to": {"level": 4, "shapeId": b, "title": b, "short": b}, "at": at}

    items = [item(f"s{i}", "t", i) for i in range(12)] + [item("s0", "t", 99)]
    saved = client.put("/api/history", json={"items": items}).json()["items"]
    # повторы убраны, осталось 10, порядок сохранён, поле называется from
    assert len(saved) == 10 and saved[0]["from"]["shapeId"] == "s0" and saved[0]["at"] == 0
    assert client.get("/api/history").json()["items"] == saved
    assert client.put("/api/history", json={"items": []}).json() == {"items": []}
