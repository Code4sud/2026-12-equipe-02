"""Contrôles du lot officiel sur une base temporaire en mémoire."""

import os
from pathlib import Path

import pytest
from sqlalchemy import create_engine

os.environ.setdefault("DB_PASSWORD", "test")
from app import assistant
from app.analysis import analyse, levels
from app.cascade import solve
from app.db import snapshot
from app.importer import ingest
from app.schemas import Chat, Turn
from app.tables import meta


@pytest.fixture(scope="module")
def lot():
    path = Path(__file__).resolve().parents[2] / "data/raw"
    if not path.is_dir():
        pytest.skip("Lot officiel absent")
    engine = create_engine("sqlite://")
    meta.create_all(engine)
    with engine.begin() as conn:
        ingest(conn, path)
        return snapshot(conn)


def test_motorcycle_and_auto(lot):
    s = solve(lot, "MAG_01", "0799-00057", 4, "VEH_MOTO_01")
    t = s["transfers"][0]
    assert s["choice"] == "Transfert" and t["store"] == "MAG_03"
    assert t["part"] == "0799-00057-EQ1" and t["spare"] == 17
    assert t["available"] - 4 >= t["safety"] and float(t["saving"]) == 100.02
    s = solve(lot, "MAG_01", "0710-00102", 4, "VEH_AUTO_02")
    assert not s["locations"] and not s["transfers"]
    assert s["suppliers"][0]["score"] == 82
    assert s["suppliers"][0]["supplier"] == "FOUR_05"
    assert [o["count"] for o in s["suppliers"]] == [4, 4, 4, 4, 5, 5]


def test_forecast_dormancy(lot):
    from decimal import Decimal

    assert levels(3, 0, Decimal("0.005"), 1)["cover"] == 300
    rows = analyse(lot)
    site = [r for r in rows if r["store"] == "MAG_02" and r["forecasts"]]
    assert len(site) == 142 and sum(r["forecasts"][0]["risk"] for r in site) == 4
    assert sum(r["forecasts"][0]["qty"] for r in site) == pytest.approx(7.263649736)
    assert [sum(r["dormant"] >= m for r in rows) for m in (6, 12, 24)] == [92, 89, 84]
    assert float(sum(r["locked"] for r in rows if r["dormant"] >= 12)) == 43893.24
    assert [
        (r["part"], r["targets"]) for r in rows if r["targets"] and r["dormant"] >= 12
    ] == [("0799-00057", ["MAG_01"])]


def test_questions(lot, monkeypatch):
    monkeypatch.setattr(assistant, "configured", lambda: None)
    history = []

    def ask(question, expected, **page):
        r = assistant.answer(
            lot, None, Chat(question=question, history=history, **page)
        )
        assert expected in " ".join(r["lines"]).replace("\xa0", " ")
        assert str(r["as_of"]) == "2026-12-09"
        history.append(Turn(question=question, **r["context"]))

    ask(
        "Quelle pièce moto MAG_01 peut-il récupérer auprès de MAG_03 ?",
        "0799-00057-EQ1",
    )
    ask(
        "Combien économisons-nous en transférant quatre pièces plutôt qu'en les achetant ?",
        "100,02",
    )
    ask(
        "Quel fournisseur est le plus intéressant et pourquoi ?",
        "FOUR_05",
        part="0710-00102",
        store="MAG_01",
        qty=4,
    )
    ask("Quelle pièce risque prochainement d'être en rupture ?", "0 stock(s) positif")
    ask(
        "Quelle est la valeur des stocks dormants depuis plus de 12 mois ?", "43 893,24"
    )
    ask("Vers quels magasins pouvons-nous redistribuer ces pièces ?", "MAG_02 → MAG_01")
    ask(
        "Quelle est la couverture de stock de cette référence ?",
        "15 jours",
        part="0001-03098",
        store="MAG_02",
    )
    ask("Comment as-tu calculé ce résultat ?", "max(0,01")
    ask("De quand datent les données ?", "09/12/2026")
    ask(
        "Pourquoi cette pièce n'est-elle pas transférable ?",
        "0710-00102",
        part="0710-00102",
        store="MAG_01",
        qty=4,
    )


def test_rewrite_rejects_recombined_facts(monkeypatch):
    context = Turn(intent="offres")
    facts = ["FOUR_05 · 4 jours pour 120,40 €"]
    for bad in ["FOUR_04 · 4 jours pour 120,40 €", "FOUR_05 · 4 €"]:
        monkeypatch.setattr(assistant, "complete", lambda *args, **kwargs: (bad, 20))
        assert assistant.rewrite("Quelle offre ?", context, facts)["text"] is None
