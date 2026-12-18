import itertools
import os
import uuid

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, update

from app import db, main, security
from app.tables import meta, stocks

sites = ["MAG_01", "MAG_02", "MAG_03"]
password = "Test-transfer-2026"
pytestmark = pytest.mark.skipif(not os.getenv("PGHOST"), reason="PostgreSQL requis")


@pytest.fixture
def client(monkeypatch):
    schema = "test_" + uuid.uuid4().hex
    original = db.engine
    with original.begin() as conn:
        conn.exec_driver_sql("CREATE SCHEMA " + schema)
    engine = create_engine(
        original.url, connect_args={"options": "-csearch_path=" + schema}
    )
    try:
        for module in (db, security, main):
            monkeypatch.setattr(module, "engine", engine)
        monkeypatch.setenv("ADMIN_PASSWORD", password)
        meta.create_all(engine)
        with TestClient(main.app) as c:
            login(c, "admin")
            for site in sites:
                assert c.post(
                    "/api/admin/accounts",
                    json=dict(
                        action="create",
                        target=site,
                        reauth=password,
                        login=site,
                        password="Temporary-test-12345!",
                        role="magasin",
                        store=site,
                    ),
                ).is_success
            for site in sites:
                assert c.post(
                    "/api/login",
                    json=dict(login=site, password="Temporary-test-12345!"),
                ).is_success
                assert c.post(
                    "/api/password/change", json=dict(password=password + "-Personal!")
                ).is_success
            login(c, "admin")
            yield c
    finally:
        engine.dispose()
        with original.begin() as conn:
            conn.exec_driver_sql("DROP SCHEMA " + schema + " CASCADE")


def login(c, name):
    assert c.post(
        "/api/login",
        json=dict(
            login=name,
            password=password if name == "admin" else password + "-Personal!",
        ),
    ).is_success


def request(c, src, dst, qty=4):
    q = dict(store=dst, part="A500", qty=qty)
    result = c.post("/api/search", json=q).json()
    return c.post(
        "/api/transfers",
        json=dict(
            request=dict(**q, revision=result["revision"]), donor=src, part="A500"
        ),
    )


def act(c, oid, action, reason=""):
    extra = {}
    if action == "received":
        r = next((x for x in c.get("/api/transfers").json() if x["id"] == oid), None)
        if r:
            extra["quantities"] = {
                x["part"]: x["request"]["qty"] for x in r["lines"] or [r]
            }
    if action == "rejected" and reason:
        extra["email"] = "atelier@example.org"
    return c.post(
        f"/api/transfers/{oid}/actions",
        json=dict(action=action, reason=reason, **extra),
    )


def levels(c):
    r = next(r for r in c.get("/api/inventory").json()["rows"] if r["part"] == "A500")
    return r["physical"], r["reserved"]


@pytest.mark.parametrize("src,dst", list(itertools.permutations(sites, 2)))
def test_direction(client, src, dst):
    c = client
    with db.engine.begin() as conn:
        for site, count in [(src, 30), (dst, 0)]:
            conn.execute(
                update(stocks)
                .where(stocks.c.store == site, stocks.c.part == "A500")
                .values(physical=count, reserved=0)
            )
    login(c, dst)
    assert request(c, src, dst, 40).status_code == 409
    oid = request(c, src, dst).json()
    assert isinstance(oid, int)
    assert act(c, oid, "accepted").status_code == 403
    assert "available" not in c.get("/api/transfers").json()[0]["quote"]
    login(c, next(s for s in sites if s not in (src, dst)))
    assert not c.get("/api/transfers").json()
    assert act(c, oid, "accepted").status_code == 404
    login(c, src)
    assert levels(c) == (30, 0)
    assert act(c, oid, "accepted").is_success and levels(c) == (30, 4)
    assert act(c, oid, "preparing").is_success
    assert act(c, oid, "shipped").is_success and levels(c) == (26, 0)
    assert act(c, oid, "shipped").status_code == 409
    assert act(c, oid, "received").status_code == 403
    login(c, dst)
    assert levels(c) == (0, 0)
    assert (
        c.post(
            f"/api/transfers/{oid}/actions",
            json=dict(action="received", quantities={"A500": 2}),
        ).status_code
        == 409
    )
    assert levels(c) == (0, 0)
    assert act(c, oid, "received").is_success and levels(c) == (4, 0)
    assert act(c, oid, "received").status_code == 409
    assert len(c.get("/api/transfers").json()[0]["timeline"]) == 5
    assert c.get("/api/movements", params=dict(store=src)).status_code == 403
    login(c, "admin")
    assert (
        len(
            [
                r
                for r in c.get("/api/movements?part=A500").json()
                if r["id"].startswith("stock-ia:")
            ]
        )
        == 2
    )


def test_refusal_cancel(client):
    c = client
    dst, _, src = sites
    oid = request(c, src, dst).json()
    assert c.post("/api/import", json=dict(reauth=password)).status_code == 409
    login(c, src)
    before = levels(c)
    assert act(c, oid, "rejected").status_code == 422
    assert act(c, oid, "rejected", "Besoin atelier").is_success and levels(c) == before
    login(c, dst)
    rejected = c.get("/api/transfers").json()[0]
    assert rejected["state"] == "rejected"
    assert rejected["timeline"][-1]["reason"] == "Besoin atelier"
    assert all(
        not x["id"].startswith("stock-ia:") for x in c.get("/api/movements").json()
    )
    oid = request(c, src, dst).json()
    login(c, src)
    assert act(c, oid, "accepted").is_success
    login(c, dst)
    assert act(c, oid, "cancelled").is_success
    login(c, src)
    assert levels(c) == before


def test_concurrent_needs(client):
    c = client
    dst, _, src = sites
    first = request(c, src, dst, 12).json()
    second = request(c, src, dst, 13).json()
    assert act(c, first, "accepted").is_success
    assert act(c, second, "accepted").status_code == 409
    assert act(c, first, "preparing").status_code == 403
    assert act(c, first, "cancelled").is_success
    assert act(c, second, "accepted").is_success


def add(c, part, partner="F1", qty=1, actual=None):
    q = dict(store=sites[0], part=part, qty=qty)
    rev = c.post("/api/search", json=q).json()["revision"]
    return c.post(
        "/api/drafts",
        json=dict(
            request=dict(**q, revision=rev),
            kind="transfer" if partner in sites else "order",
            partner=partner,
            part=actual or part,
        ),
    )


def edit(c, d, submit=False, **body):
    return c.post(
        "/api/drafts/" + str(d["id"]) + ("/submit" if submit else ""),
        json=dict(version=d["version"], **body),
    )


def test_cart(client):
    from app.tables import offers

    c = client
    login(c, sites[0])
    for part in ["A500", "A200", "M100"]:
        d = add(c, part).json()
    assert len(d["lines"]) == 3
    assert add(c, "M100").json()["lines"][2]["request"]["qty"] == 2
    assert edit(c, d, True).status_code == 409
    add(c, "A500", "F2")
    assert len(c.get("/api/drafts").json()) == 2
    d = c.get("/api/drafts").json()[1]
    d = edit(c, d, part="A500", qty=4).json()
    d = edit(c, d, part="A200", qty=0).json()
    assert sum(x["offer"]["total"] for x in d["lines"]) == 138
    d = add(c, "A200").json()
    login(c, sites[1])
    assert not c.get("/api/drafts").json()
    assert edit(c, d, True).status_code == 404
    login(c, sites[0])
    with db.engine.begin() as conn:
        conn.execute(update(offers).where(offers.c.part == "A200").values(price=29))
    d = edit(c, d, True).json()["changed"]
    assert not c.get("/api/orders").json()
    oid = edit(c, d, True).json()["id"]
    assert edit(c, d, True).status_code == 404
    assert len(c.get("/api/orders").json()[0]["lines"]) == 3
    login(c, sites[1])
    assert not c.get("/api/orders").json()
    login(c, "admin")
    assert c.post(f"/api/orders/{oid}", json={"state": "Validée"}).is_success


def test_batch_transfer(client):
    c = client
    login(c, sites[0])
    add(c, "A500", sites[2], 2)
    d = add(c, "M100", sites[2], 4, "M101").json()
    assert len(d["lines"]) == 2 and all(
        "available" not in x["quote"] for x in d["lines"]
    )
    assert edit(c, d, part="A500", qty=99999).status_code == 409
    d = edit(c, d, reason="Réparation").json()
    oid = edit(c, d, True).json()["id"]
    login(c, sites[2])
    before = levels(c)
    where = (stocks.c.store == sites[2]) & (stocks.c.part == "M101")
    with db.engine.begin() as conn:
        conn.execute(update(stocks).where(where).values(physical=0, reserved=0))
    assert act(c, oid, "accepted").status_code == 409 and levels(c) == before
    with db.engine.begin() as conn:
        conn.execute(update(stocks).where(where).values(physical=40))
    for action in ["accepted", "preparing", "shipped"]:
        assert act(c, oid, action).is_success
    assert levels(c)[0] == before[0] - 2
    login(c, sites[0])
    assert c.get("/api/transfers").json()[0]["state"] == "shipped"
    assert act(c, oid, "received").is_success
    assert act(c, oid, "received").status_code == 409
    assert (
        len(
            [
                r
                for r in c.get("/api/movements").json()
                if r["id"].startswith("stock-ia:")
            ]
        )
        == 2
    )


def test_separate_sites_and_minimum(client):
    c = client
    for site in sites:
        q = dict(store=site, part="A500", qty=1)
        revision = c.post("/api/search", json=q).json()["revision"]
        for n in (1, 2):
            r = c.post(
                "/api/drafts",
                json=dict(
                    request=dict(**q, revision=revision),
                    kind="order",
                    partner="F3",
                    part="A500",
                ),
            ).json()
            assert r["lines"][0]["request"]["qty"] == n
            assert r["lines"][0]["offer"]["count"] == 3
    assert {d["store"] for d in c.get("/api/drafts").json()} == set(sites)


def test_conversation(client):
    c = client
    dst, other, src = sites
    login(c, dst)
    body = dict(
        store=dst,
        donor=src,
        pieces=[dict(part="A500", qty=5), dict(part="M100", vehicle="V1", qty=4)],
    )
    avail = c.post("/api/transfers/availability", json=body).json()
    assert avail["sites"] == sites[1:] and avail["options"][0][0]["spare"] >= 5
    assert (
        c.post("/api/transfers/availability", json=dict(body, store=other)).status_code
        == 403
    )
    oid = c.post(
        "/api/transfers",
        json=dict(
            **body, reason="Atelier", priority="Haute", selected=["A500", "M101"]
        ),
    ).json()
    assert isinstance(oid, int)

    def send(kind, v, **args):
        return c.post(
            f"/api/transfers/{oid}/messages", json=dict(kind=kind, version=v, **args)
        )

    def read():
        return c.get("/api/transfers").json()[0]

    login(c, other)
    assert send("reply", 1, text="x").status_code == 404
    login(c, src)
    before = levels(c)
    assert send("reply", 1, text="Disponibilité réduite").is_success
    assert send("offer", 2, text="Trois pièces", part="A500", qty=3).is_success
    assert send("confirm", 3).status_code == 403
    assert "accepted" not in read()["actions"]
    assert act(c, oid, "accepted").status_code == 403
    login(c, dst)
    assert read()["messages"][0]["reason"] == "Disponibilité réduite"
    assert send("confirm", 3).is_success
    assert send("confirm", 3).status_code == 409
    assert read()["qty"] == 3
    login(c, "admin")
    assert len(read()["messages"]) == 3
    assert send("reply", 4, text="x").status_code == 403
    login(c, src)
    assert levels(c) == before
    assert act(c, oid, "accepted").status_code == 409
    assert c.post(
        f"/api/transfers/{oid}/actions?version=4", json=dict(action="accepted")
    ).is_success
    assert levels(c) == (before[0], before[1] + 3)
    assert act(c, oid, "preparing").is_success and act(c, oid, "shipped").is_success
    login(c, dst)
    assert act(c, oid, "received").is_success
    assert levels(c) == (3, 0)
    assert send("reply", 8, text="x").status_code == 409


def test_read_and_contacts(client):
    c = client
    src, other, dst = sites
    with db.engine.begin() as conn:
        for site, count in [(src, 30), (dst, 0)]:
            conn.execute(
                update(stocks)
                .where(stocks.c.store == site, stocks.c.part == "A500")
                .values(physical=count, reserved=0)
            )
    login(c, dst)
    oid = request(c, src, dst).json()
    key = f"t{oid}"
    path = f"/api/transfers/{oid}/actions"

    def read():
        return c.post("/api/inbox/read", json=dict(versions={key: 1}))

    def inbox():
        return c.get("/api/inbox").json()

    assert not inbox()[key]["unread"]
    login(c, other)
    assert key not in inbox() and read().status_code == 404
    login(c, src)
    assert len(inbox()[key]["unread"]) == 1 and read().is_success
    assert not inbox()[key]["unread"]
    before = levels(c)
    for reason, phone, email in [
        ("", "0123456789", ""),
        ("non", "", ""),
        ("non", "123", ""),
        ("non", "", "un@"),
    ]:
        assert (
            c.post(
                path,
                json=dict(action="rejected", reason=reason, phone=phone, email=email),
            ).status_code
            == 422
        )
    assert c.post(
        path,
        json=dict(action="rejected", reason="Besoin local", phone="01 23 45 67 89"),
    ).is_success
    assert before == levels(c)
    login(c, dst)
    assert inbox()[key]["unread"][0]["state"] == "rejected"
    assert (
        c.get("/api/transfers").json()[0]["timeline"][-1]["phone"] == "01 23 45 67 89"
    )
    login(c, src)
    assert not inbox()[key]["unread"]


def test_notifications_follow_shared_transfer(client):
    c = client
    dst, src, other = sites
    login(c, dst)
    oid = request(c, src, dst, 2).json()
    key = f"t{oid}"

    def unread():
        return [x["state"] for x in c.get("/api/inbox").json()[key]["unread"]]

    def mark(version):
        return c.post("/api/inbox/read", json={"versions": {key: version}})

    login(c, src)
    assert unread() == ["pending"]
    assert mark(1).is_success
    assert act(c, oid, "accepted").is_success
    assert act(c, oid, "preparing").is_success
    assert act(c, oid, "shipped", "Colis expédié").is_success
    login(c, other)
    assert key not in c.get("/api/inbox").json()
    assert act(c, oid, "received").status_code == 404
    login(c, dst)
    assert unread() == ["accepted", "preparing", "shipped"]
    assert mark(3).is_success and mark(2).is_success
    assert unread() == ["shipped"]
    assert mark(4).is_success
    assert (
        c.post(
            f"/api/transfers/{oid}/actions", json=dict(action="received")
        ).status_code
        == 409
    )
    assert c.post(
        f"/api/transfers/{oid}/messages",
        json=dict(kind="reply", text="Écart de livraison", version=4),
    ).is_success
    assert c.get("/api/transfers").json()[0]["state"] == "shipped"
    assert act(c, oid, "received").is_success
    login(c, src)
    assert unread() == ["reply", "received"]
    login(c, dst)
    assert not unread()
    assert c.get("/api/transfers").json()[0]["timeline"][-1]["quantities"] == {
        "A500": 2
    }


@pytest.mark.parametrize("src,dst", list(itertools.permutations(sites, 2)))
def test_exception(client, src, dst):
    c = client
    with db.engine.begin() as conn:
        for site, n in [(src, 15), (dst, 0)]:
            conn.execute(
                update(stocks)
                .where(stocks.c.store == site, stocks.c.part == "A500")
                .values(physical=n, reserved=3 if n else 0)
            )
    login(c, dst)

    def add(n, token=""):
        q = dict(store=dst, part="A500", qty=n)
        rev = c.post("/api/search", json=q).json()["revision"]
        return c.post(
            "/api/drafts",
            json=dict(
                request=dict(**q, revision=rev),
                kind="transfer",
                partner=src,
                part="A500",
                confirmation=token,
            ),
        )

    assert add(2).is_success
    assert add(11).status_code == 409
    preview = add(10).json()
    assert c.get("/api/drafts").json()[0]["lines"][0]["request"]["qty"] == 2
    assert preview["preview"]["qty"] == 12
    d = add(10, preview["confirmation"]).json()
    path = "/api/drafts/" + str(d["id"])
    v = c.post(path, json=dict(version=d["version"], reason="Urgence")).json()[
        "version"
    ]
    assert c.post(path + "/submit", json=dict(version=v)).status_code == 409
    oid = c.post(path + "/submit", json=dict(version=v, exceptional=True)).json()["id"]
    url = f"/api/transfers/{oid}/actions?version=1"
    decision = dict(action="accepted", exceptional=True, reason="Réassort en cours")
    for who in [dst, "admin"]:
        login(c, who)
        assert c.post(url, json=decision).status_code == 403
    login(c, src)
    assert c.get("/api/transfers").json()[0]["quote"]["exceptional"]
    assert c.post(url, json=dict(decision, reason=" ")).status_code == 422
    assert c.post(url, json=dict(decision, exceptional=False)).status_code == 422
    assert levels(c) == (15, 3)
    if src > dst:
        assert act(c, oid, "rejected", "Stock prioritaire").is_success
        login(c, dst)
        assert (
            c.get("/api/transfers").json()[0]["timeline"][-1]["email"]
            == "atelier@example.org"
        )
        assert (
            c.get("/api/inbox").json()["t" + str(oid)]["unread"][-1]["state"]
            == "rejected"
        )
    else:
        assert c.post(url, json=decision).is_success
        assert levels(c) == (15, 15)
        assert act(c, oid, "preparing").is_success and act(c, oid, "shipped").is_success
        assert levels(c) == (3, 3)
        login(c, dst)
        assert act(c, oid, "received").is_success and levels(c) == (12, 0)


def test_administration(client):
    c = client

    def post(route, **data):
        return c.post("/api/" + route, json=data)

    def manage(action, target="MAG_04", kind="sites", **kw):
        return post(
            "admin/" + kind, action=action, target=target, reauth=password, **kw
        )

    def generated():
        value = post("password/generate").json()["value"]
        assert security.strong(value)
        return value

    def inventory():
        return c.get("/api/inventory")

    temp = generated()
    assert c.get("/api/admin").json()["next"] == "MAG_04"
    assert manage(
        "create", name="Nord", login="chef4", password=temp, fee=5, days=2
    ).is_success
    assert "MAG_04" in inventory().json()["stores"]
    assert manage("edit", name="Nord 2", zone="Centre", days=3).is_success
    assert post("login", login="chef4", password=temp).is_success
    assert inventory().status_code == 403
    personal = generated()
    assert post("password/change", password=personal).is_success
    assert inventory().json()["rows"] == []
    assert c.get("/api/admin").status_code == 403
    assert c.get("/api/audit").status_code == 403
    assert set(post("transfers/availability", store="MAG_04").json()["sites"]) == set(
        sites
    )
    oid = request(c, "MAG_02", "MAG_04", 2).json()
    assert isinstance(oid, int)
    old = c.cookies.get("session")
    login(c, "admin")
    assert manage("disable").status_code == 409
    assert manage("delete", confirmation="MAG_04").status_code == 409
    assert act(c, oid, "rejected", "Test de refus").is_success
    new = generated()
    assert manage("reset", "chef4", "accounts", password=new).is_success
    assert (
        c.get("/api/inventory", headers={"Cookie": "session=" + old}).status_code == 401
    )
    assert post("login", login="chef4", password=personal).status_code == 401
    assert post("login", login="chef4", password=new).is_success
    assert inventory().status_code == 403
    assert post("password/change", password=personal).status_code == 422
    final = generated()
    assert post("password/change", password=final).is_success
    login(c, "admin")
    assert manage("disable").is_success
    assert "MAG_04" not in inventory().json()["stores"]
    assert post("login", login="chef4", password=final).status_code == 401
    assert manage("enable").is_success
    assert post("login", login="chef4", password=final).is_success
    login(c, "admin")
    assert (
        manage("delete", "admin", "accounts", confirmation="admin").status_code == 409
    )
    assert manage("disable", "admin", "accounts").status_code == 409
    assert manage(
        "create", "MAG_05", name="Sud", login="chef5", password=generated()
    ).is_success
    assert manage("delete", "chef5", "accounts", confirmation="chef5").is_success
    assert manage("delete", "MAG_05", confirmation="MAG_05").is_success
    events = c.get("/api/audit")
    assert all(
        x not in events.text
        for x in [temp, personal, new, final, password, old, "argon2", "OREUS_API_KEY"]
    )
    assert any(e["event"] == "Échec de connexion" for e in events.json())
    assert any(e["event"] == "Création · magasin" for e in events.json())


def test_access_controls(client):
    c = client

    def op(action, **fields):
        return c.post(
            "/api/admin/accounts",
            json=dict(dict(target="tester", reauth=password, action=action), **fields),
        )

    temporary = security.generate()
    assert (
        op(
            "create",
            login="tester",
            store="MAG_03",
            password=temporary,
            reauth="Invalid-admin-secret",
        ).status_code
        == 403
    )
    assert (
        op("create", login="tester", store="MAG_03", password="weak").status_code == 422
    )
    assert op("create", login="tester", store="MAG_03", password=temporary).is_success
    assert c.post("/api/login", json=dict(login="tester", password=temporary)).json()[
        "temporary"
    ]
    personal = security.generate()
    assert c.post("/api/password/change", json=dict(password=personal)).is_success
    old = c.cookies.get("session")
    login(c, "admin")
    assert op("revoke").is_success
    assert (
        c.get("/api/inventory", headers={"Cookie": "session=" + old}).status_code == 401
    )
    assert op("edit", role="central", name="Test").is_success
    assert op("disable").is_success
    assert (
        c.post("/api/login", json=dict(login="tester", password=personal)).status_code
        == 401
    )
    assert op("enable").is_success
    assert c.post("/api/login", json=dict(login="tester", password=personal)).is_success
    assert c.get("/api/inventory").json()["user"]["role"] == "central"
    assert op("edit", role="admin").status_code == 403
    login(c, "admin")
    assert op("delete", confirmation="tester").status_code == 409
    for i in range(7):
        resp = c.post(
            "/api/login", json=dict(login="missing", password=security.generate())
        )
        assert resp.status_code == (429 if i == 6 else 401)


def test_disabled_source(client):
    c = client
    body = dict(action="disable", target="MAG_02", reauth=password)
    assert c.post("/api/admin/sites", json=body).is_success
    assert c.get("/api/admin/sites/MAG_02/stock").json()
    assert all(
        x["store"] != "MAG_02"
        for x in c.post(
            "/api/search", json=dict(store="MAG_01", part="A500", qty=1)
        ).json()["transfers"]
    )
    assert (
        c.post(
            "/api/login", json=dict(login="MAG_02", password=password + "-Personal!")
        ).status_code
        == 401
    )
    assert c.post("/api/admin/sites", json=dict(body, action="enable")).is_success
    login(c, "MAG_02")
    assert c.get("/api/admin/sites/MAG_02/stock").status_code == 403


def test_no_active_stores(client):
    for site in sites:
        assert client.post(
            "/api/admin/sites",
            json=dict(action="disable", target=site, reauth=password),
        ).is_success
    assert client.get("/api/inventory").json()["stores"] == []
    assert len(client.get("/api/admin").json()["sites"]) == 3
    assert client.post(
        "/api/admin/sites", json=dict(action="enable", target=sites[0], reauth=password)
    ).is_success
    assert client.get("/api/inventory").json()["stores"] == [sites[0]]


@pytest.mark.parametrize("src,dst", list(itertools.permutations(sites, 2)))
def test_manual_cart_with_local_and_unknown_threshold(client, src, dst):
    from app.tables import moves

    c = client
    with db.engine.begin() as conn:
        conn.execute(
            update(stocks)
            .where(stocks.c.part.in_(["A500", "A300"]))
            .values(physical=12, reserved=2)
        )
        conn.execute(moves.delete().where(moves.c.store == src, moves.c.part == "A500"))
    login(c, dst)
    for part in ["A300", "A500"]:
        q = dict(store=dst, part=part, qty=3)
        s = c.post("/api/search", json=q).json()
        assert s["choice"] == "Local"
        option = c.post(
            "/api/transfers/availability", json=dict(store=dst, donor=src, pieces=[q])
        ).json()["options"][0][0]
        body = dict(
            part=part,
            partner=src,
            kind="transfer",
            request=dict(q, revision=s["revision"]),
        )
        result = c.post("/api/drafts", json=body).json()
        if part == "A500":
            assert (
                option["exceptional"]
                and not option["eligible"]
                and option["safety"] is None
            )
            assert result["preview"]["safety"] is None
            result = c.post(
                "/api/drafts", json=dict(body, confirmation=result["confirmation"])
            ).json()
        else:
            assert option["eligible"] and not option["exceptional"]
        assert result["partner"] == src
    draft = c.get("/api/drafts").json()[0]
    assert len(draft["lines"]) == 2
    assert edit(c, draft, part="A500", qty=11).status_code == 409
    draft = edit(c, draft, reason="Réassort préventif").json()
    assert edit(c, draft, True).status_code == 409
    oid = edit(c, draft, True, exceptional=True).json()["id"]
    login(c, src)
    assert "t" + str(oid) in c.get("/api/inbox").json()
    assert c.get("/api/transfers").json()[0]["state"] == "pending"
    url = f"/api/transfers/{oid}/actions?version=1"
    decision = dict(action="accepted", exceptional=True)
    assert c.post(url, json=decision).status_code == 422
    assert c.post(url, json=dict(decision, reason="Inventaire vérifié")).is_success
    assert levels(c) == (12, 5)
    assert act(c, oid, "preparing").is_success
    assert act(c, oid, "shipped").is_success
    assert act(c, oid, "shipped").status_code == 409
    assert levels(c) == (9, 2)
    login(c, dst)
    assert levels(c) == (12, 2)
    assert act(c, oid, "received").is_success
    assert act(c, oid, "received").status_code == 409
    assert levels(c) == (15, 2)
    assert c.get("/api/transfers").json()[0]["state"] == "received"


def test_direct_exception_requires_confirmation(client):
    c = client
    login(c, sites[0])
    body = dict(
        store=sites[0],
        donor=sites[1],
        pieces=[dict(part="A500", qty=13)],
        reason="Urgent",
        priority="Haute",
        selected=["A500"],
    )
    assert c.post("/api/transfers", json=body).status_code == 409
    assert c.post("/api/transfers", json=dict(body, exceptions=["A500"])).is_success
    login(c, sites[1])
    assert c.get("/api/transfers").json()[0]["quote"]["exceptional"]


@pytest.mark.parametrize(
    "available,spare,qty,expected",
    [
        (2, 0, 1, "exceptional"),
        (2, 0, 2, "exceptional"),
        (2, 0, 3, "blocked"),
        (10, 5, 3, "eligible"),
        (10, 5, 7, "exceptional"),
        (10, 5, 11, "blocked"),
        (0, 0, 1, "blocked"),
    ],
)
def test_review_thresholds(client, available, spare, qty, expected):
    from datetime import timedelta

    from app.tables import moves

    c = client
    src, dst = sites[:2]
    with db.engine.begin() as conn:
        day = conn.scalar(
            update(stocks)
            .where(stocks.c.store == src, stocks.c.part == "A500")
            .values(physical=available + 1, reserved=1)
            .returning(stocks.c.day)
        )
        conn.execute(moves.delete().where(moves.c.store == src, moves.c.part == "A500"))
        conn.execute(
            moves.insert().values(
                id="sample",
                store=src,
                part="A500",
                kind="SORTIE",
                qty=180,
                day=day - timedelta(days=179),
            )
        )
    login(c, dst)
    body = dict(
        store=dst,
        donor=src,
        pieces=[dict(part="A500", qty=qty)],
        selected=["A500"],
        priority="Normale",
        reason="Atelier",
    )
    option = c.post("/api/transfers/availability", json=body).json()["options"][0][0]
    assert (option["available"], option["spare"]) == (available, spare)
    for status in ("eligible", "exceptional"):
        assert option[status] == (expected == status)
    response = c.post("/api/transfers", json=body)
    if expected != "eligible":
        assert response.status_code == 409
        response = c.post("/api/transfers", json=dict(body, exceptions=["A500"]))
    if expected == "blocked":
        assert response.status_code == 409
        return
    assert response.is_success
    login(c, src)
    assert levels(c) == (available + 1, 1)
    assert "t" + str(response.json()) in c.get("/api/inbox").json()


def test_exceptional_counter_offer(client):
    from app.tables import moves

    c = client
    src, dst = sites[:2]
    match = (stocks.c.store == src) & (stocks.c.part == "A500")
    with db.engine.begin() as conn:
        conn.execute(update(stocks).where(match).values(physical=3, reserved=1))
        conn.execute(moves.delete().where(moves.c.store == src, moves.c.part == "A500"))
    login(c, dst)
    body = dict(
        store=dst,
        donor=src,
        pieces=[dict(part="A500", qty=2)],
        selected=["A500"],
        exceptions=["A500"],
        priority="Normale",
        reason="Atelier",
    )
    duplicate = dict(body, pieces=body["pieces"] * 2, selected=body["selected"] * 2)
    assert c.post("/api/transfers", json=duplicate).status_code == 422
    oid = c.post("/api/transfers", json=body).json()
    login(c, src)
    path = f"/api/transfers/{oid}/messages"
    offer = dict(kind="offer", version=1, text="Une unité", part="A500", qty=1)
    assert c.post(path, json=dict(offer, qty=3)).status_code == 409
    assert c.post(path, json=offer).is_success
    assert levels(c) == (3, 1)
    login(c, dst)
    assert c.get("/api/transfers").json()[0]["proposal"]["exceptional"]
    confirm = dict(kind="confirm", version=2)
    with db.engine.begin() as conn:
        conn.execute(update(stocks).where(match).values(reserved=3))
    assert c.post(path, json=confirm).status_code == 409
    with db.engine.begin() as conn:
        conn.execute(update(stocks).where(match).values(reserved=1))
    assert c.post(path, json=confirm).is_success
    login(c, src)
    assert levels(c) == (3, 1)
    decision = f"/api/transfers/{oid}/actions?version=3"
    assert c.post(decision, json=dict(action="accepted")).status_code == 422
    assert c.post(
        decision,
        json=dict(action="accepted", exceptional=True, reason="Réassort prévu"),
    ).is_success
    assert levels(c) == (3, 2)
