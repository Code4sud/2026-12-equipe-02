import csv
import hashlib
import hmac
import json
import os
import secrets
from contextlib import asynccontextmanager

import httpx
from fastapi import APIRouter, Depends, FastAPI, HTTPException, Response
from fastapi import Request as HTTPRequest
from fastapi.encoders import jsonable_encoder
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import BaseModel, SecretStr
from sqlalchemy import select

from . import administration as management
from .analysis import analyse
from .assistant import answer, models, rewrite
from .cascade import opportunities
from .db import engine, log, snapshot
from .importer import ingest
from .proposals import proposal, resolve_part
from .schemas import Approval, Chat, Login, Request, Rewrite, Turn
from .security import admin, authenticate, current, hasher, session_user
from .tables import profiles, stores, users
from .transfers import ensure_import_allowed
from .transfers import router as transfer_router


@asynccontextmanager
async def startup(app):
    with engine.begin() as db:
        if not db.scalar(select(users.c.login)):
            password = os.environ["ADMIN_PASSWORD"]
            if len(password) < 12:
                raise RuntimeError(
                    "ADMIN_PASSWORD doit comporter 12 caractères minimum"
                )
            db.execute(
                users.insert().values(
                    login="admin", role="admin", password=hasher.hash(password)
                )
            )
            log(db, "admin", "Import", ingest(db, os.getenv("DEMO_DIR", "/demo")))
    yield


app = FastAPI(lifespan=startup)
router = APIRouter(prefix="/api")
rewrite_secret = secrets.token_bytes(32)
router.include_router(management.router)
app.middleware("http")(management.monitor)


@app.exception_handler(RequestValidationError)
async def validation_error(request, exc):
    return JSONResponse(
        status_code=422,
        content={
            "detail": "Champs manquants ou invalides. Vérifiez les valeurs saisies."
        },
    )


@router.get("/health")
def health():
    with engine.connect() as db:
        return {"ok": bool(db.scalar(select(1)))}


@router.post("/login")
def login(body: Login, response: Response, request: HTTPRequest):
    with engine.begin() as db:
        token = authenticate(db, body)
        if token:
            temporary = db.scalar(
                select(users.c.temporary).where(users.c.login == body.login)
            )
            log(db, body.login, "Connexion", {})
    if not token:
        raise HTTPException(401, "Identifiants invalides")
    response.set_cookie(
        "session",
        token,
        httponly=True,
        samesite="strict",
        max_age=28800,
        secure=request.url.scheme == "https",
    )
    return {"temporary": True} if temporary else True


@router.post("/logout")
def logout(response: Response, user=Depends(session_user)):
    with engine.begin() as db:
        db.execute(users.update().where(users.c.login == user.login).values(token=None))
        log(db, user.login, "Déconnexion", {})
    response.delete_cookie("session")
    return True


def read(user, q=None):
    with engine.connect().execution_options(isolation_level="REPEATABLE READ") as db:
        data = snapshot(db)
    if q and (
        (user.store and user.store != q.store)
        or q.store not in {s["id"] for s in data[0]}
    ):
        raise HTTPException(403, "Magasin non autorisé")
    if q is not None and not data[1]:
        raise HTTPException(409, "Aucun stock actif disponible pour la comparaison.")
    return data


@router.get("/inventory")
def inventory(user=Depends(current)):
    data = read(user)
    known = {r["part"] for r in data[1]}
    rows = analyse(data, user.store)
    return dict(
        opportunities=opportunities(data, rows),
        user=dict(user),
        stores=[s["id"] for s in data[0] if not user.store or s["id"] == user.store],
        rows=rows,
        catalog=sorted(
            {(r["part"], r["label"]) for r in data[1]}
            | {(o["part"], "") for o in data[3] if o["part"] not in known}
        ),
        links=data[2],
    )


@router.post("/search")
def search(q: Request, user=Depends(current)):
    return proposal(read(user, q), user, q)


@router.post("/approve")
def approve(q: Approval, user=Depends(current)):
    if user.store:
        raise HTTPException(403, "Validation centrale requise")
    with engine.begin() as db:
        db.exec_driver_sql("LOCK TABLE stocks IN SHARE MODE")
        data = snapshot(db)
        result = proposal(data, user, q)
        if (
            q.store not in {s["id"] for s in data[0]}
            or result["revision"] != q.revision
            or result["choice"] not in ("Transfert", "Achat à confirmer")
        ):
            raise HTTPException(409, "Proposition invalide ou expirée")
        log(db, user.login, "Validation humaine", jsonable_encoder([q, result]))
    return "Validation enregistrée sans exécution"


@router.post("/assistant")
def assistant(q: Chat, user=Depends(current)):
    data = read(user)
    if not data[1]:
        raise HTTPException(409, "Aucun stock actif disponible.")
    def activity():
        from .orders import visible as visible_orders
        from .transfers import allowed
        from .transfers import visible as visible_transfers

        with engine.connect() as db:
            rows = [dict(r) for r in db.execute(visible_transfers(user)).mappings()]
            orders = [dict(r) for r in db.execute(visible_orders(user)).mappings()]
        for r in rows:
            r["actions"] = allowed(r, user)
        return dict(transfers=rows, orders=orders)

    try:
        result = answer(data, user.store, q, activity)
        if result.get("write"):
            draft = result.get("draft")
            facts = (draft["facts"] if draft else result["lines"])[:14]
            result["rewrite_proof"] = sign_rewrite(user.login, q.question, Turn(**result["context"]),
                                                   facts, "message" if draft else "answer")
        return result
    except PermissionError:
        raise HTTPException(403, "Magasin non autorisé")


def sign_rewrite(login, question, context, facts, kind):
    payload = json.dumps([login, question, context.model_dump(), facts, kind],
                         ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode()
    return hmac.new(rewrite_secret, payload, hashlib.sha256).hexdigest()


@router.post("/assistant/write")
def assistant_write(body: Rewrite, user=Depends(current)):
    if any(len(f) > 600 for f in body.facts):
        raise HTTPException(422, "Faits trop longs")
    expected = sign_rewrite(user.login, body.question, body.context, body.facts, body.kind)
    if not hmac.compare_digest(body.proof.encode(), expected.encode()):
        raise HTTPException(403, "La réponse calculée a changé. Relancez la question.")
    return rewrite(body.question, body.context, body.facts, body.kind)


class ImportConfirmation(BaseModel):
    reauth: SecretStr


@router.post("/import")
def load(body: ImportConfirmation, request: HTTPRequest, user=Depends(admin)):

    try:
        with engine.begin() as db:
            ensure_import_allowed(db)
            if not management.verify(db, request, user, body.reauth.get_secret_value()):
                db.commit()
                raise HTTPException(403, "Réauthentification incorrecte")
            existing = db.execute(select(stores)).mappings().all()
            configured = set(db.scalars(select(profiles.c.id)))
            from .tables import moves

            if db.scalar(
                select(moves.c.id).where(moves.c.id.like("stock-ia:%")).limit(1)
            ):
                raise HTTPException(
                    409,
                    "Rapprochez les mouvements opérationnels avant un remplacement.",
                )
            report = ingest(db, "/raw")
            imported = set(db.scalars(select(stores.c.id)))
            if imported.intersection(configured - {s.id for s in existing}):
                raise HTTPException(409, "Ce lot réutilise un identifiant supprimé.")
            for old in existing:
                if old.id not in imported:
                    if old.id not in configured:
                        raise HTTPException(409, "Magasin absent du nouveau lot")
                    db.execute(stores.insert().values(**old))
                elif old.id in configured:
                    db.execute(
                        stores.update().where(stores.c.id == old.id).values(**old)
                    )
            log(db, user.login, "Import", report)
            return report
    except (ValueError, OSError, csv.Error) as e:
        raise HTTPException(422, str(e))


@router.get("/models")
def list_models(user=Depends(admin)):
    try:
        return models()
    except (ValueError, httpx.HTTPError, KeyError, TypeError):
        raise HTTPException(503, "Oreus indisponible, vérifier la configuration")


from .drafts import router as drafts_router
from .orders import router as orders_router

router.include_router(drafts_router)
router.include_router(orders_router)
router.include_router(transfer_router)
app.include_router(router)
