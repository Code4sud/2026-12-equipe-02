"""Contrôles du lot officiel sur une base temporaire en mémoire."""

import os
import uuid
from pathlib import Path

import pytest
from sqlalchemy import create_engine

os.environ.setdefault("DB_PASSWORD", "test")
from app import assistant
from app.analysis import analyse, levels
from app.cascade import solve
from app.db import engine as postgres, snapshot
from app.importer import ingest
from app.schemas import Chat, Turn
from app.tables import meta


@pytest.fixture(scope="module")
def lot():
    path = Path(__file__).resolve().parents[2] / "data/raw"
    if not (path / "stocks_magasins.csv").is_file():
        pytest.skip("Lot officiel absent")
    schema = None
    if os.getenv("PGHOST"):
        schema = "test_jury_" + uuid.uuid4().hex
        with postgres.begin() as conn:
            conn.exec_driver_sql("CREATE SCHEMA " + schema)
        database = create_engine(postgres.url, connect_args={"options": "-csearch_path=" + schema})
    else:
        database = create_engine("sqlite://")
    try:
        meta.create_all(database)
        with database.begin() as conn:
            ingest(conn, path)
            data = snapshot(conn)
        yield data
    finally:
        database.dispose()
        if schema:
            with postgres.begin() as conn:
                conn.exec_driver_sql("DROP SCHEMA " + schema + " CASCADE")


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


def test_five_jury_demo_questions(lot, monkeypatch):
    monkeypatch.setattr(assistant, "configured", lambda: None)
    history = []
    cases = [
        ("Comment approvisionner 4 pièces 0799-00057 pour le véhicule VEH_MOTO_01 à MAG_01 ? Calcule le stock de sécurité du donneur et l'économie du transfert.",
         ["0799-00057-EQ1", "100,02", "0,066667", "17 cessibles", "14 disponibles"]),
        ("Quel est le meilleur fournisseur pour 4 pièces 0710-00102 à MAG_01 ? Compare les prix, les délais et les scores.",
         ["FOUR_05", "120,4", "82/100", "FOUR_01", "FOUR_06", "78,04", "73,78"]),
        ("Quelle pièce risque prochainement d'être en rupture ? Explique le calcul de sa couverture et propose une solution.",
         ["Rupture déjà constatée", "Risque à 1 mois", "8,18 j", "Prévoir au moins 3", "Réapprovisionnement conseillé"]),
        ("Quelle est la valeur des stocks dormants depuis plus de 12 mois et vers quels magasins pouvons-nous les redistribuer ?",
         ["89 ligne(s)", "43 893,24", "MAG_02 → MAG_01", "20,14"]),
        ("Pour la référence 0001-03098 à MAG_02, quelles sont les prévisions à 1, 3 et 6 mois ? Explique tes calculs et indique la date des données.",
         ["36 sorties sur 180 j", "0,2 sortie/j", "à 1 mois : 6", "à 3 mois : 18", "à 6 mois : 36", "09/12/2026"]),
    ]
    for question, expected in cases:
        result = assistant.answer(lot, None, Chat(question=question, history=history))
        lines = " ".join(result["lines"]).replace("\xa0", " ")
        for value in expected:
            assert value in lines
        assert result["sources"]
        history.append(Turn(question=question, **result["context"]))


def test_rewrite_rejects_recombined_facts(monkeypatch):
    context = Turn(intent="offres")
    facts = ["FOUR_05 · 4 jours pour 120,40 €"]
    for bad in ["FOUR_04 · 4 jours pour 120,40 €", "FOUR_05 · 4 €"]:
        monkeypatch.setattr(assistant, "complete", lambda *args, **kwargs: (bad, 20))
        assert assistant.rewrite("Quelle offre ?", context, facts)["text"] is None
    monkeypatch.setattr(assistant, "complete", lambda *args, **kwargs: ("FOUR_05 coûte 150,36 €.", 20))
    result = assistant.rewrite("Quelle offre ?", context, facts + ["FOUR_01 · 2 jours pour 150,36 €"])
    assert result["text"] is None


@pytest.mark.skipif(not os.getenv("PGHOST"), reason="PostgreSQL requis")
def test_official_jury_workflow(client):
    from app import db
    from test_transfers import login, edit, act

    path = Path(__file__).resolve().parents[2] / "data/raw"
    if not (path / "stocks_magasins.csv").is_file():
        pytest.skip("Lot officiel absent")
    with db.engine.begin() as conn:
        report = ingest(conn, path)
    assert report["counts"]["stocks"] == 10240

    login(client, "MAG_01")
    request = dict(store="MAG_01", part="0799-00057", qty=4, vehicle="VEH_MOTO_01")
    solution = client.post("/api/search", json=request).json()
    assert solution["choice"] == "Transfert"
    transfer = next(t for t in solution["transfers"] if t["store"] == "MAG_03")
    assert transfer["part"] == "0799-00057-EQ1"
    assert "available" not in transfer  # Le demandeur ne voit pas le stock privé du donneur.
    response = client.post("/api/drafts", json=dict(request={**request, "revision": solution["revision"]},
                           kind="transfer", partner="MAG_03", part=transfer["part"]))
    assert response.is_success, response.text
    draft = response.json()
    assert not draft["lines"][0]["quote"].get("exceptional")
    draft = edit(client, draft, reason="Démonstration jury").json()
    response = edit(client, draft, True)
    assert response.is_success, response.text
    transfer_id = response.json()["id"]
    assert act(client, transfer_id, "accepted").status_code == 403
    login(client, "MAG_03")
    assert any(t["id"] == transfer_id for t in client.get("/api/transfers").json())
    assert act(client, transfer_id, "accepted").is_success
    stock = next(r for r in client.get("/api/inventory").json()["rows"] if r["part"] == transfer["part"])
    assert (stock["physical"], stock["reserved"], stock["available"]) == (18, 4, 14)
    assert stock["available"] >= stock["safety"]

    login(client, "MAG_01")
    request = dict(store="MAG_01", part="0710-00102", qty=4, vehicle="VEH_AUTO_02")
    solution = client.post("/api/search", json=request).json()
    best = solution["suppliers"][0]
    assert best["supplier"] == "FOUR_05" and best["total"] == 120.4
    response = client.post("/api/drafts", json=dict(request={**request, "revision": solution["revision"]},
                           kind="order", partner=best["supplier"], part=best["part"]))
    assert response.is_success, response.text
    assert response.json()["lines"][0]["offer"]["total"] == 120.4
    assert client.post("/api/assistant", json={"question": "Stock à MAG_03 ?"}).status_code == 403


# Réutilise le schéma jetable et les comptes de test de la suite PostgreSQL.
from test_transfers import client  # noqa: E402,F401
