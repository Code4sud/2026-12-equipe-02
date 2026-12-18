import hashlib
import re
import secrets
import time
from datetime import UTC, datetime, timedelta

from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError
from fastapi import Cookie, Depends, HTTPException, Request
from sqlalchemy import func, select

from . import db
from .db import engine
from .tables import audit, stores, users

hasher = PasswordHasher()


def now():
    return datetime.now(UTC).isoformat()


def digest(token):
    return hashlib.sha256(token.encode()).hexdigest()


def valid(encoded, value):
    try:
        return hasher.verify(encoded, value)
    except VerifyMismatchError:
        return False


def strong(value):
    return 20 <= len(value) <= 128 and all(
        re.search(pattern, value)
        for pattern in ("[A-Z]", "[a-z]", "[0-9]", r"[^a-zA-Z0-9\s]")
    )


def generate():
    while True:
        value = "".join(
            secrets.choice(
                "abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789!@#$%_-+"
            )
            for _ in range(24)
        )
        if strong(value):
            return value


def replacement(row, value):
    if not strong(value):
        raise HTTPException(
            422,
            "20 caractères minimum, majuscule, minuscule, chiffre et caractère spécial requis.",
        )
    previous = [row.password, *(row.previous or [])] if row else []
    if any(valid(h, value) for h in previous):
        raise HTTPException(422, "Choisissez un mot de passe inédit.")
    return dict(
        password=hasher.hash(value),
        previous=previous,
        changed=now(),
        token=None,
        expires=None,
    )


def enabled(c, row):
    return (
        row
        and not row.disabled
        and (
            not row.store
            or c.scalar(
                select(stores.c.id).where(
                    stores.c.id == row.store, stores.c.id.not_in(db.inactive())
                )
            )
        )
    )


def throttle(c, login):
    c.exec_driver_sql("SELECT pg_advisory_xact_lock(hashtext(%s))", (login,))
    since = (datetime.now(UTC) - timedelta(minutes=5)).isoformat()
    if (
        c.scalar(
            select(func.count())
            .select_from(audit)
            .where(
                audit.c.actor == login,
                audit.c.event == "Échec de connexion",
                audit.c.stamp > since,
            )
        )
        >= 6
    ):
        raise HTTPException(429, "Trop de tentatives. Réessayez dans cinq minutes.")


def issue(c, login):
    # Le navigateur reçoit le jeton opaque. PostgreSQL conserve uniquement son empreinte.
    token = secrets.token_urlsafe(32)
    c.execute(
        users.update()
        .where(users.c.login == login)
        .values(token=digest(token), expires=time.time() + 28800, last_login=now())
    )
    return token


def authenticate(c, credentials):
    login = credentials.login
    throttle(c, login)
    row = (
        c.execute(select(users).where(users.c.login == login).with_for_update())
        .mappings()
        .first()
    )
    if enabled(c, row) and valid(row.password, credentials.password.get_secret_value()):
        return issue(c, login)
    db.log(c, login, "Échec de connexion", {})
    return None


def session_user(request: Request, session: str = Cookie(default="")):
    if session:
        with engine.begin() as c:
            row = (
                c.execute(
                    select(
                        users.c.login,
                        users.c.store,
                        users.c.role,
                        users.c.disabled,
                        users.c.temporary,
                        users.c.expires,
                    ).where(users.c.token == digest(session))
                )
                .mappings()
                .first()
            )
            if enabled(c, row):
                if row.expires > time.time():
                    request.state.actor = row.login
                    request.state.token_hash = digest(session)
                    return row
                if c.execute(
                    users.update()
                    .where(users.c.token == digest(session))
                    .values(token=None)
                ).rowcount:
                    db.log(c, row.login, "Expiration de session", {})
    raise HTTPException(401, "Connexion requise")


def current(user=Depends(session_user)):
    if user.temporary:
        raise HTTPException(403, "Changement de mot de passe obligatoire")
    return user


def admin(user=Depends(current)):
    if user.role != "admin":
        raise HTTPException(403, "Administration réservée")
    return user
