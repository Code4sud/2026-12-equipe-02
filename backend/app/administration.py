"""Administration et audit. Les profils ne sont pas remplacés par les CSV."""

import os
import re
import time
from datetime import UTC, datetime, timedelta
from decimal import Decimal
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from fastapi.encoders import jsonable_encoder
from pydantic import BaseModel, Field, SecretStr
from sqlalchemy import func, or_, select
from sqlalchemy.dialects.postgresql import insert

from . import db
from . import security as sec
from .tables import (
    audit,
    drafts,
    moves,
    orders,
    profiles,
    stocks,
    stores,
    transfers,
    users,
)
from .transfers import STEPS, lock_inventory

router = APIRouter()


class Change(BaseModel):
    password: SecretStr


class Operation(BaseModel):
    reauth: SecretStr
    action: Literal["create", "edit", "disable", "enable", "delete", "reset", "revoke"]
    target: str = Field(max_length=100)
    confirmation: str = ""
    login: str = Field(default="", max_length=64)
    password: SecretStr | None = None
    role: Literal["admin", "central", "magasin"] = "magasin"
    store: str = ""
    name: str = Field(default="", max_length=120)
    email: str = Field(default="", max_length=254)
    phone: str = Field(default="", max_length=32)
    manager: str = Field(default="", max_length=120)
    address: str = Field(default="", max_length=300)
    zone: str = Field(default="", max_length=120)
    days: int = Field(default=0, ge=0, le=3650)
    fee: Decimal = Field(default=0, ge=0, lt=10**10, decimal_places=4)
    disabled: bool = False


def check(ok, message, code=409):
    if not ok:
        raise HTTPException(code, message)


def count(c, table, *clauses):
    return c.scalar(select(func.count()).select_from(table).where(*clauses))


def next_site(c):
    ids = set(c.scalars(select(stores.c.id))) | set(c.scalars(select(profiles.c.id)))
    return "MAG_%02d" % (
        1 + max([int(i[4:]) for i in ids if re.fullmatch("MAG_[0-9]+", i)] or [0])
    )


def impact(c, key):
    scope = or_(transfers.c.receiver == key, transfers.c.donor == key)
    return dict(
        comptes=count(c, users, users.c.store == key),
        références=count(c, stocks, stocks.c.store == key),
        commandes=count(c, orders, orders.c.store == key),
        attente=count(c, orders, orders.c.store == key, orders.c.state == "En attente"),
        transferts=count(c, transfers, scope),
        ouverts=count(c, transfers, scope, transfers.c.state.in_(STEPS)),
        mouvements=count(c, moves, moves.c.store == key),
        paniers=count(c, drafts, or_(drafts.c.store == key, drafts.c.partner == key)),
    )


def site(c, row):
    p = c.execute(select(profiles).where(profiles.c.id == row.id)).mappings().first()
    activity = c.scalar(
        select(func.max(audit.c.stamp)).where(
            or_(
                audit.c.actor.in_(select(users.c.login).where(users.c.store == row.id)),
                audit.c.details["payload"]["target"].as_string() == row.id,
                audit.c.details["site"].as_string() == row.id,
            )
        )
    )
    return dict(
        **row,
        **(p.info if p else {}),
        disabled=bool(p and p.disabled),
        impact=impact(c, row.id),
        activity=activity,
    )


def public(row):
    return {
        k: row[k]
        for k in (
            "login",
            "role",
            "store",
            "name",
            "email",
            "created",
            "last_login",
            "changed",
            "disabled",
            "temporary",
        )
    }


@router.post("/password/generate")
def generate(response: Response, user=Depends(sec.session_user)):
    check(user.temporary or user.role == "admin", "Action non autorisée", 403)
    response.headers["Cache-Control"] = "no-store"
    return dict(value=sec.generate())


@router.post("/password/change")
def change(
    body: Change, request: Request, response: Response, user=Depends(sec.session_user)
):
    with db.engine.begin() as c:
        row = (
            c.execute(
                select(users)
                .where(users.c.token == request.state.token_hash)
                .with_for_update()
            )
            .mappings()
            .first()
        )
        check(row and row.temporary, "Changement non autorisé", 403)
        c.execute(
            users.update()
            .where(users.c.login == user.login)
            .values(
                **sec.replacement(row, body.password.get_secret_value()),
                temporary=False,
            )
        )
        token = sec.issue(c, user.login)
        db.log(c, user.login, "Changement de mot de passe", {})
    response.set_cookie(
        "session",
        token,
        httponly=True,
        samesite="strict",
        max_age=28800,
        secure=request.url.scheme == "https",
    )
    return True


def create_user(c, b, store, role, name):
    check(re.fullmatch(r"[a-zA-Z0-9._-]{2,64}", b.login), "Identifiant invalide", 422)
    check(
        not count(c, users, users.c.login == b.login)
        and not count(c, audit, audit.c.actor == b.login, audit.c.event == "Connexion"),
        "Identifiant déjà utilisé",
    )
    check(b.password, "Mot de passe requis", 422)
    c.execute(
        users.insert().values(
            login=b.login,
            role=role,
            store=store,
            name=name,
            email=b.email,
            created=sec.now(),
            temporary=True,
            **sec.replacement(None, b.password.get_secret_value()),
        )
    )


def account(c, b, actor):
    key = b.target
    row = (
        c.execute(select(users).where(users.c.login == key).with_for_update())
        .mappings()
        .first()
    )
    a = b.action
    if a in ("create", "edit") and b.role == "magasin":
        check(
            c.scalar(
                select(stores.c.id).where(
                    stores.c.id == b.store, stores.c.id.not_in(db.inactive())
                )
            ),
            "Magasin actif requis",
            422,
        )
    if a == "create":
        check(key == b.login, "Identifiant incohérent")
        create_user(c, b, b.store if b.role == "magasin" else None, b.role, b.name)
    else:
        check(row, "Compte inconnu", 404)
        change_role = a == "edit" and (
            row.role != b.role
            or row.store != (b.store if b.role == "magasin" else None)
        )
        if a in ("disable", "delete") or change_role:
            check(
                row.role != "admin"
                or row.disabled
                or count(c, users, users.c.role == "admin", ~users.c.disabled) > 1,
                "Dernier administrateur actif",
            )
            check(key != actor, "Utilisez un autre compte administrateur.")
            if (
                row.store
                and not row.disabled
                and count(c, users, users.c.store == row.store, ~users.c.disabled) <= 1
            ):
                impact_now = impact(c, row.store)
                check(
                    not impact_now["ouverts"],
                    "Un transfert requiert un responsable actif.",
                )
        if a == "delete":
            check(
                not count(c, drafts, drafts.c.owner == key)
                and not count(c, audit, audit.c.actor == key)
                and not count(
                    c, orders, or_(orders.c.actor == key, orders.c.reviewer == key)
                ),
                "Historique ou panier associé. Désactivez ce compte.",
            )
            c.execute(users.delete().where(users.c.login == key))
        else:
            changes = dict(token=None, expires=None)
            if a == "edit":
                if change_role:
                    check(
                        not count(c, drafts, drafts.c.owner == key),
                        "Traitez les paniers avant la réaffectation.",
                    )
                else:
                    changes = {}
                changes.update(
                    name=b.name,
                    email=b.email,
                    role=b.role,
                    store=b.store if b.role == "magasin" else None,
                )
            elif a == "reset":
                check(b.password, "Mot de passe requis", 422)
                changes.update(
                    **sec.replacement(row, b.password.get_secret_value()),
                    temporary=True,
                )
            elif a in ("disable", "enable"):
                changes.update(disabled=a == "disable")
            c.execute(users.update().where(users.c.login == key).values(**changes))
    after = c.execute(select(users).where(users.c.login == key)).mappings().first()
    return dict(
        before=public(row) if row else None,
        after=public(after) if after else None,
        store=(after or row).store,
    )


def manage_site(c, b, actor):
    key = b.target
    row = c.execute(select(stores).where(stores.c.id == key)).mappings().first()
    before = site(c, row) if row else {}
    info = {
        k: v
        for k, v in before.items()
        if k in ("name", "address", "manager", "phone", "email", "created")
    }
    a = b.action
    check(a not in ("reset", "revoke"), "Sélectionnez un compte", 422)
    if a == "create":
        check(key == next_site(c), "Identifiant déjà attribué. Actualisez la page.")
        info["created"] = sec.now()
    else:
        check(row, "Magasin inconnu", 404)
    disabled = b.disabled if a == "create" else before["disabled"]
    if a in ("disable", "delete"):
        stats = before["impact"]
        check(
            not stats["ouverts"] and not stats["attente"],
            "Régularisez les transferts et commandes en attente.",
        )
        disabled = True
        if a == "delete":
            check(not any(stats.values()), "Données liées. Désactivez ce magasin.")
            c.execute(stores.delete().where(stores.c.id == key))
            info = {"deleted": True}
        else:
            c.execute(
                users.update()
                .where(users.c.store == key)
                .values(token=None, expires=None)
            )
    elif a == "enable":
        disabled = False
    else:
        check(b.name.strip(), "Nom requis", 422)
        info.update(
            b.model_dump(include={"name", "address", "manager", "phone", "email"})
        )
        values = dict(zone=b.zone, days=b.days, fee=b.fee)
        if a == "create":
            c.execute(stores.insert().values(id=key, **values))
            create_user(c, b, key, "magasin", b.manager)
        else:
            c.execute(stores.update().where(stores.c.id == key).values(**values))
    values = dict(disabled=disabled, info=info)
    c.execute(
        insert(profiles)
        .values(id=key, **values)
        .on_conflict_do_update(index_elements=["id"], set_=values)
    )
    after = c.execute(select(stores).where(stores.c.id == key)).mappings().first()
    if a == "create":
        db.log(c, actor, "Création de compte", dict(target=b.login, store=key))
    return dict(before=before, after=site(c, after) if after else None, store=key)


def verify(c, request, user, value):
    sec.throttle(c, user.login)
    row = (
        c.execute(
            select(users)
            .where(
                users.c.token == request.state.token_hash,
                users.c.role == "admin",
                ~users.c.disabled,
                ~users.c.temporary,
            )
            .with_for_update()
        )
        .mappings()
        .first()
    )
    if not row or row.expires <= time.time() or not sec.valid(row.password, value):
        db.log(c, user.login, "Échec de connexion", {"resource": "Administration"})
        return False
    return True


@router.post("/admin/{kind}")
def manage(
    kind: Literal["sites", "accounts"],
    body: Operation,
    request: Request,
    user=Depends(sec.admin),
):
    with db.engine.begin() as c:
        lock_inventory(c)
        if verify(c, request, user, body.reauth.get_secret_value()):
            if body.action == "delete":
                check(
                    body.confirmation == body.target,
                    "Saisissez l’identifiant exact.",
                    422,
                )
            if body.email:
                check(
                    re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", body.email),
                    "Adresse e-mail invalide",
                    422,
                )
            if body.phone:
                check(
                    re.fullmatch(r"[+0-9 ()-]{8,32}", body.phone),
                    "Téléphone invalide",
                    422,
                )
            details = (manage_site if kind == "sites" else account)(c, body, user.login)
            label = {
                "create": "Création",
                "edit": "Modification",
                "delete": "Suppression",
                "reset": "Réinitialisation du mot de passe",
                "disable": "Désactivation",
                "enable": "Réactivation",
                "revoke": "Révocation des sessions",
            }[body.action]
            db.log(
                c,
                user.login,
                label + (" · magasin" if kind == "sites" else " · compte"),
                jsonable_encoder(dict(target=body.target, **details)),
            )
            return True
    raise HTTPException(403, "Réauthentification incorrecte")


def describe(row):
    raw = row.details if isinstance(row.details, dict) else {}
    payload = raw.get("payload", row.details)
    info = payload if isinstance(payload, dict) else {}
    event = row.event
    failure = (
        event
        in (
            "Échec de connexion",
            "Accès refusé",
            "Erreur technique",
            "Opération bloquée",
        )
        or info.get("http", 200) >= 400
    )
    security = (
        event in ("Échec de connexion", "Accès refusé", "Expiration de session")
        or "mot de passe" in event
        or "Révocation" in event
    )
    severity = (
        "Sécurité"
        if security
        else "Erreur"
        if failure
        else "Avertissement"
        if info.get("errors")
        or info.get("state") in ("rejected", "cancelled")
        or info.get("exceptional")
        else "Information"
        if event in ("Déconnexion", "Assistant Oreus")
        else "Succès"
    )
    if event == "Transfert":
        event = {
            "accepted": "Acceptation exceptionnelle"
            if info.get("exceptional")
            else "Acceptation",
            "rejected": "Refus",
            "shipped": "Expédition · sortie",
            "received": "Réception · entrée",
            "cancelled": "Annulation",
            "preparing": "Préparation",
        }.get(info.get("state"), event)
    site = (
        info.get("store")
        or raw.get("site")
        or (info.get("request") or {}).get("store")
        or ""
    )
    return dict(
        id=row.id,
        stamp=row.stamp,
        actor=row.actor,
        role=raw.get("role", ""),
        store=site,
        event=event,
        result="Échec" if failure else "Succès",
        severity=severity,
        details=payload,
    )


@router.get("/admin")
def dashboard(response: Response, user=Depends(sec.admin)):
    response.headers["Cache-Control"] = "no-store"
    with db.engine.connect() as c:
        accounts = []
        for r in c.execute(select(users).order_by(users.c.login)).mappings():
            entry = public(r)
            if not entry["last_login"]:
                entry["last_login"] = c.scalar(
                    select(func.max(audit.c.stamp)).where(
                        audit.c.actor == r.login, audit.c.event == "Connexion"
                    )
                )
            accounts.append(entry)
        return dict(
            sites=[
                site(c, r)
                for r in c.execute(select(stores).order_by(stores.c.id)).mappings()
            ],
            users=accounts,
            next=next_site(c),
            running=count(c, transfers, transfers.c.state.in_(STEPS)),
            pending=count(c, orders, orders.c.state == "En attente"),
            refused=count(c, transfers, transfers.c.state == "rejected"),
            events=[
                describe(r)
                for r in c.execute(
                    select(audit).order_by(audit.c.id.desc()).limit(100)
                ).mappings()
            ],
            alerts=[
                describe(r)
                for r in c.execute(
                    select(audit)
                    .where(
                        audit.c.event.in_(
                            ["Échec de connexion", "Accès refusé", "Erreur technique"]
                        )
                    )
                    .order_by(audit.c.id.desc())
                    .limit(5)
                ).mappings()
            ],
        )


@router.get("/audit")
def journal(response: Response, user=Depends(sec.admin)):
    response.headers["Cache-Control"] = "no-store"
    days = max(1, int(os.getenv("AUDIT_VIEW_DAYS", "365")))
    since = (datetime.now(UTC) - timedelta(days=days)).isoformat()
    with db.engine.connect() as c:
        return [
            describe(r)
            for r in c.execute(
                select(audit).where(audit.c.stamp >= since).order_by(audit.c.id.desc())
            ).mappings()
        ]


async def monitor(request, call_next):
    from starlette.concurrency import run_in_threadpool

    start = time.monotonic()
    status = 500
    try:
        response = await call_next(request)
        status = response.status_code
        return response
    finally:
        path = getattr(request.scope.get("route"), "path", "")
        if (
            path == "/api/assistant"
            or status >= 500
            or status in (403, 429)
            or (
                status >= 400
                and (path.startswith("/api/admin") or path == "/api/import")
            )
        ):
            action = (
                "Erreur technique"
                if status >= 500
                else "Accès refusé"
                if status in (403, 429)
                else "Assistant Oreus"
                if path == "/api/assistant"
                else "Opération bloquée"
            )

            def record():
                with db.engine.begin() as c:
                    db.log(
                        c,
                        getattr(request.state, "actor", "Anonyme"),
                        action,
                        dict(
                            resource=path,
                            http=status,
                            ms=round(1000 * (time.monotonic() - start)),
                        ),
                    )

            await run_in_threadpool(record)


@router.get("/admin/sites/{site_id}/stock")
def archive(site_id: str, user=Depends(sec.admin)):
    with db.engine.connect() as c:
        return [
            dict(r)
            for r in c.execute(
                select(
                    stocks.c.part, stocks.c.label, stocks.c.physical, stocks.c.reserved
                )
                .where(stocks.c.store == site_id)
                .order_by(stocks.c.part)
            ).mappings()
        ]


@router.post("/users")
def create_account(body: Operation, request: Request, user=Depends(sec.admin)):
    check(body.action == "create", "Création uniquement", 422)
    return manage("accounts", body, request, user)


@router.delete("/users/{login}")
def delete_account(
    login: str, body: Operation, request: Request, user=Depends(sec.admin)
):
    check(
        body.action == "delete" and body.target == login, "Identifiant incohérent", 422
    )
    return manage("accounts", body, request, user)
