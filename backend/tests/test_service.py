import os
import shutil
from decimal import Decimal as D
from pathlib import Path

import pytest
from sqlalchemy import create_engine

os.environ.setdefault("DB_PASSWORD", "test")
from app.analysis import analyse, levels, prediction
from app.assistant import answer
from app.cascade import rank, solve
from app.db import snapshot
from app.importer import ingest
from app.schemas import Chat
from app.tables import meta

demo = Path(os.getenv("DEMO_DIR", "/demo"))
if not demo.exists():
    demo = Path(__file__).resolve().parents[2] / "data/demo"


@pytest.fixture
def db():
    engine = create_engine("sqlite://")
    meta.create_all(engine)
    with engine.begin() as conn:
        ingest(conn, demo)
        yield conn


def test_formulas():
    assert levels(12, 2, D(".5"), 3) == dict(
        available=10, safety=D("2.25"), spare=7, cover=20
    )
    assert levels(1, 1, D(1), 5)["spare"] == 0


def test_moto(db):
    data = snapshot(db)
    s = solve(data, "MAG_01", "M100", 4, "V1")
    assert s["choice"] == "Transfert"
    t = s["transfers"][0]
    assert (
        t["part"] == "M101"
        and t["store"] == "MAG_03"
        and t["available"] - 4 >= t["safety"]
    )
    assert t["saving"] == s["suppliers"][0]["total"] - 8
    assert (
        solve(data, "MAG_01", "M100", 4, "V3")["choice"] == "Aucune solution complète"
    )
    assert solve(data, "MAG_03", "M100", 4)["choice"] == "Local"


def test_auto(db):
    s = solve(snapshot(db), "MAG_01", "A200", 1)
    assert s["choice"] == "Achat à confirmer"
    a, b, c = s["suppliers"]
    assert a["score"] >= b["score"] >= c["score"]
    assert a["score"] == 80 and c["total"] == 87
    assert rank([], set(), 1) == []


def test_shortage(db):
    rows = analyse(snapshot(db))
    assert any(
        r["part"] == "A300"
        and r["available"]
        and r["cover"] < r["lead"]
        and r["status"] == "Critique"
        for r in rows
    )


def test_dormant(db):
    data = snapshot(db)
    r = next(r for r in analyse(data) if r["part"] == "A400" and r["store"] == "MAG_03")
    assert r["dormant"] == 12 and r["locked"] == 47 * 14 and "MAG_01" in r["targets"]
    data[-1] = []
    assert all(not r["locked"] and not r["spare"] for r in analyse(data))


def test_question(db, monkeypatch):
    import httpx

    monkeypatch.setenv("OREUS_BASE_URL", "https://invalid.local")
    monkeypatch.setenv("OREUS_API_KEY", "fake")
    monkeypatch.setenv("OREUS_MODEL", "fake")

    def fail(*args, **kwargs):
        raise httpx.TimeoutException("timeout")

    monkeypatch.setattr(httpx, "post", fail)
    q = Chat(store="MAG_01", part="M100", qty=4, question="Combien économiser ?")
    a = answer(snapshot(db), None, q)
    assert a["status"] == "Analyse locale" and a["solution"]["choice"] == "Transfert"
    q = Chat(question="Fais un truc avec le machin")
    assert "indisponible" in answer(snapshot(db), None, q)["status"]


def test_forecast():
    result = prediction([4] * 20, 6)
    assert result["error"] == 0 and [r["qty"] for r in result["forecasts"]] == [
        4,
        12,
        24,
    ]
    assert result["forecasts"][1]["risk"]


def test_import(db, tmp_path):
    before = snapshot(db)
    shutil.copytree(demo, tmp_path, dirs_exist_ok=True)
    f = tmp_path / "stocks_magasins.csv"
    line = f.read_text().splitlines()[1]
    with f.open("a") as out:
        out.write(line + "\n" + line.replace(";0;", ";-1;", 1) + "\n")
    assert len(ingest(db, tmp_path)["errors"]) == 2
    assert snapshot(db) == before
    f.write_text("invalid")
    with pytest.raises(ValueError):
        ingest(db, tmp_path)
    assert snapshot(db) == before


def test_free_text(db):
    from app.assistant import answer

    q = Chat(store="MAG_03", part="A200", question="Quel fournisseur pour 4 pièces M100 à MAG_01 ?")
    a = answer(snapshot(db), None, q)
    assert a["query"] == dict(store="MAG_01", part="M100", qty=4, vehicle="")
    assert a["intent"] == "recherche" and a["solution"]["choice"] == "Transfert"


def test_no_fabricated_answer(monkeypatch):
    from app.assistant import classify
    import httpx

    monkeypatch.setenv("OREUS_BASE_URL", "https://invalid.local")
    monkeypatch.setenv("OREUS_API_KEY", "test")
    monkeypatch.setenv("OREUS_MODEL", "test")

    def reply(*args, **kwargs):
        return httpx.Response(
            200,
            request=httpx.Request("POST", args[0]),
            json={"choices": [{"message": {"content": "Commande de 999 pièces"}}]},
        )

    monkeypatch.setattr(httpx, "post", reply)
    extraction, status, _ = classify("Quel stock ?")
    assert extraction is None and "locale" in status


def test_safety_and_dormancy():
    from datetime import date, timedelta

    day = date(2026, 1, 1)
    stock = dict(
        store="A",
        part="X",
        day=day,
        physical=20,
        reserved=2,
        minimum=1,
        price=D("2.50"),
    )
    for age, threshold in [(179, 0), (180, 6), (360, 12), (720, 24)]:
        move = dict(
            store="A", part="X", kind="SORTIE", qty=50, day=day - timedelta(days=age)
        )
        row = analyse([[], [stock], [], [], [move]])[0]
        assert row["dormant"] == threshold and row["spare"] == 0


def test_import_rollback(db, tmp_path):
    shutil.copytree(demo, tmp_path, dirs_exist_ok=True)
    file = tmp_path / "mouvements_stocks.csv"
    file.write_text("invalid")
    before = snapshot(db)
    with pytest.raises(ValueError):
        ingest(db, tmp_path)
    assert before == snapshot(db)


def test_critical_articles(db):
    data = snapshot(db)
    q = Chat(question="Quel articles sont critiques")
    key = lambda r: (r["store"], r["part"])
    rows = lambda scope: sorted(answer(data, scope, q)["rows"], key=key)
    expected = sorted((r for r in analyse(data) if r["status"] == "Critique"), key=key)
    assert expected and rows(None) == expected
    local = [r for r in expected if r["store"] == "MAG_01"]
    assert rows("MAG_01") == [dict(r, targets=[]) for r in local]
    q.question = "Quels articles sont critiques à MAG_01 ?"
    assert rows(None) == local


@pytest.mark.parametrize("code, expected", [(422, "budget"), (404, "agent")])
def test_oreus_refusal(monkeypatch, code, expected):
    import httpx
    from app.assistant import classify

    monkeypatch.setenv("OREUS_BASE_URL", "https://invalid.local")
    monkeypatch.setenv("OREUS_API_KEY", "fake")
    monkeypatch.setenv("OREUS_MODEL", "fake")

    def denied(url, **kwargs):
        assert kwargs["headers"]["X-Oreus-Allow-Extra-Ai-Token"] == "false"
        return httpx.Response(
            code,
            request=httpx.Request("POST", url),
            json={
                "error": {
                    "type": "budget_exceeded" if code == 422 else "not_found",
                    "message": "private",
                }
            },
        )

    monkeypatch.setattr(httpx, "post", denied)
    extraction, status, _ = classify("Quel fournisseur choisir ?")
    assert extraction is None
    assert expected in status and "locale" in status and "private" not in status
