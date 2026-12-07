"""Те же проверки, что были в test/routing_test.dart прежнего приложения."""

import json

import pytest

from app.migration.seed import SEED_PATH, seed_json
from app.schemas.campus import FloorMap, NodeKind, Staff
from app.services.pathfinder import CampusGraph, RouteMode
from app.services.search import CampusSearch


@pytest.fixture(scope="module")
def floors() -> list[FloorMap]:
    return [FloorMap.model_validate(f) for f in seed_json()["floors"]]


@pytest.fixture(scope="module")
def graph(floors) -> CampusGraph:
    return CampusGraph(floors)


def room(floors, number):
    for f in floors:
        for s in f.rooms:
            if s.number == number:
                return f.level, s
    raise LookupError(f"нет комнаты {number}")


def test_six_floors(floors):
    assert [f.level for f in floors] == [0, 1, 2, 3, 4, 5]


def test_json_roundtrip(floors):
    for f in floors:
        back = FloorMap.model_validate(json.loads(json.dumps(f.model_dump(mode="json"))))
        assert len(back.shapes) == len(f.shapes)
        assert len(back.nodes) == len(f.nodes)
        assert len(back.edges) == len(f.edges)


def test_seed_matches_file_format(floors):
    # что сохраняем — то же, что лежит в seed (имена полей, типы)
    raw = json.loads(SEED_PATH.read_text(encoding="utf-8"))["floors"][1]
    dumped = floors[1].model_dump(mode="json")
    assert set(dumped) == set(raw) - {"updatedAt"}
    assert dumped["shapes"][0].keys() == raw["shapes"][0].keys()
    assert dumped["nodes"][0].keys() == raw["nodes"][0].keys()


def test_route_same_floor(floors, graph):
    l1, a = room(floors, "127")
    l2, b = room(floors, "136")
    r = graph.route(l1, a.id, l2, b.id)
    assert len(r.segments) == 1
    assert r.meters > 5


def test_route_between_floors_stairs_down(floors, graph):
    l1, a = room(floors, "444")
    l2, b = room(floors, "127")
    r = graph.route(l1, a.id, l2, b.id)
    assert r.segments[0].level == 4
    assert r.segments[-1].level == 1
    assert r.segments[0].exit_kind == NodeKind.stairs
    steps = r.instructions({f.level: f for f in floors}, "Аудитория 127")
    assert any("Спуститесь" in s for s in steps)


def test_elevator_route(floors, graph):
    assert graph.has_elevators
    l1, a = room(floors, "444")
    l2, b = room(floors, "127")
    r = graph.route(l1, a.id, l2, b.id, mode=RouteMode.elevator)
    assert r.uses_elevator
    assert not [s for s in r.segments if s.exit_kind == NodeKind.stairs]
    st = graph.route(l1, a.id, l2, b.id, mode=RouteMode.stairs)
    assert not st.uses_elevator
    fm = {f.level: f for f in floors}
    assert "лестниц" in st.step_text(0, fm, "127")
    assert "127" in st.step_text(len(st.segments) - 1, fm, "127")


def test_every_room_reachable_from_main_entrance(floors, graph):
    lvl, entrance = next(e for e in graph.entrances() if "Главный" in e[1].name)
    unreachable = []
    for f in floors:
        for s in f.rooms:
            anchor = graph.anchor_for(f.level, s)
            r = None if anchor is None else graph.route_nodes(lvl, entrance.id, f.level, anchor.id)
            if r is None:
                unreachable.append(f"{f.level}:{s.title}")
    assert not unreachable, ", ".join(unreachable)


def test_search(floors):
    search = CampusSearch(
        floors, [Staff(id="x", fullName="Иванов Иван", position="Профессор", roomId=room(floors, "305")[1].id)]
    )
    assert search.search("127")[0].shape.number == "127"
    assert search.search("24a")[0].shape.number == "24a"
    assert search.search("216б")[0].shape.number == "216b"
    assert search.search("иванв")[0].staff.fullName == "Иванов Иван"
    assert search.search("туалет")
