import os
import uuid

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine

from app import main, security
from app.db import engine
from app.tables import meta


@pytest.mark.skipif(not os.getenv("PGHOST"), reason="PGHOST requis pour PostgreSQL")
def test_api(monkeypatch):
    schema = "test_" + uuid.uuid4().hex
    with engine.begin() as db:
        db.exec_driver_sql("CREATE SCHEMA " + schema)
    isolated = create_engine(
        engine.url, connect_args={"options": "-csearch_path=" + schema}
    )
    monkeypatch.setattr(main, "engine", isolated)
    monkeypatch.setattr("app.db.engine", isolated)
    monkeypatch.setattr(security, "engine", isolated)
    monkeypatch.setenv("ADMIN_PASSWORD", "Test-auth-12345")
    meta.create_all(isolated)
    try:
        with TestClient(main.app) as c:

            def post(route, **data):
                return c.post("/api/" + route, json=data)

            assert c.get("/api/inventory").status_code == 401
            assert post("login", login="admin", password="Test-auth-12345").is_success
            assert len(c.get("/api/inventory").json()["rows"]) == 18
            monkeypatch.setenv("OREUS_API_KEY", "test-local")
            monkeypatch.setenv("OREUS_BASE_URL", "https://invalid.local")
            monkeypatch.setenv("OREUS_MODEL", "test-model")
            monkeypatch.setattr(main, "rewrite", lambda *args: {"text": "Réponse testée", "tokens": 0})
            question = "Stock disponible de M100 à MAG_01 ?"
            grounded = post("assistant", question=question).json()
            assert grounded["rewrite_proof"] and "stocks_magasins.csv" in grounded["sources"]
            payload = dict(question=question, context=grounded["context"], facts=grounded["lines"][:14],
                           proof=grounded["rewrite_proof"])
            assert post("assistant/write", **{**payload, "facts": ["777 pièces inventées"]}).status_code == 403
            assert post("assistant/write", **payload).is_success
            monkeypatch.delenv("OREUS_API_KEY", raising=False)
            q = dict(store="MAG_01", part="M100", qty=4)
            proposal = post("search", **q).json()
            assert post("approve", **q, revision="invalid").status_code == 409
            assert post("approve", **q, revision=proposal["revision"]).is_success
            assert (
                c.get("/api/admin").json()["events"][0]["event"] == "Validation humaine"
            )
            account = dict(login="manager", password="Testing-12345-Secret!")
            assert post(
                "admin/accounts",
                action="create",
                target="manager",
                reauth="Test-auth-12345",
                **account,
                role="magasin",
                store="MAG_01",
            ).is_success
            assert post("logout").is_success
            assert post("login", **account).is_success
            assert post("password/change", password="Personal-12345-Secret!").is_success
            assert {r["store"] for r in c.get("/api/inventory").json()["rows"]} == {
                "MAG_01"
            }
            assert (
                post("approve", **q, revision=proposal["revision"]).status_code == 403
            )
            assert post("search", store="MAG_02", part="M100", qty=1).status_code == 403
            assert (
                post("assistant", **q, question="Stock de MAG_02 ?").status_code == 403
            )
            assert c.get("/api/admin").status_code == 403
            result = post("search", **q).json()
            offer = result["suppliers"][0]
            purchase = dict(
                request=dict(**q, revision=result["revision"]),
                supplier=offer["supplier"],
                part=offer["part"],
            )
            assert (
                post("orders", **{**purchase, "supplier": "invalid"}).status_code == 409
            )
            oid = post("orders", **purchase).json()
            assert (
                c.get("/api/orders").json()[0]["details"]["offer"]["total"]
                == offer["total"]
            )
            assert post(f"orders/{oid}", state="Validée").status_code == 403
            assert post("login", login="admin", password="Test-auth-12345").is_success
            assert post(f"orders/{oid}", state="Validée").is_success
            assert post(f"orders/{oid}", state="Refusée").status_code == 409
    finally:
        isolated.dispose()
        with engine.begin() as db:
            db.exec_driver_sql("DROP SCHEMA " + schema + " CASCADE")
