import os
import re

import httpx
from .schemas import Question

from .analysis import analyse
from .cascade import solve


def classify(question):
    words = question.lower()
    if re.search(r"\bcritiques?\b", words):
        return "alertes", "Filtre local · articles critiques"
    intents = {
        "dormants": "dorm|immobil",
        "alertes": "rupt|alerte|risqu",
        "prévisions": "prévi|consom|mois|estim",
        "recherche": "stock|magasin|équiv|fourn|économ|transf|pièce|prix|trouv",
    }
    url, key, model = [
        os.getenv("OREUS_" + k) for k in ("BASE_URL", "API_KEY", "MODEL")
    ]
    status = "Oreus non configuré · analyse locale"
    if url and key and model and url.startswith("https://"):
        try:
            response = httpx.post(
                url.rstrip("/") + "/api/v1/external/inference/chat/completions",
                headers={
                    "Authorization": "Bearer " + key,
                    "X-Oreus-Allow-Extra-Ai-Token": "false",
                },
                json={
                    "model": model,
                    "messages": [
                        {
                            "role": "system",
                            "content": "Classe cette demande. Réponds uniquement par un de ces mots : dormants, alertes, prévisions, recherche, inconnu.",
                        },
                        {"role": "user", "content": question},
                    ],
                },
                timeout=8,
            )
            intent = (
                response.raise_for_status()
                .json()["choices"][0]["message"]["content"]
                .strip()
                .lower()
            )
            if intent in intents:
                return intent, "Oreus · classification"
            status = "Oreus · catégorie non reconnue · analyse locale"
        except httpx.HTTPStatusError as exc:
            try:
                error_type = exc.response.json()["error"]["type"]
            except (ValueError, KeyError, TypeError):
                error_type = None
            if error_type == "budget_exceeded":
                status = (
                    "Oreus · requête refusée par le contrôle de budget de l’API · analyse locale"
                )
            elif exc.response.status_code == 404:
                status = "Oreus · ressource introuvable (404). Vérifiez l’adresse et le modèle ou agent associé à la clé · analyse locale"
            else:
                status = (
                    f"Oreus · erreur HTTP {exc.response.status_code} · analyse locale"
                )
        except httpx.TimeoutException:
            status = "Oreus indisponible · délai dépassé · analyse locale"
        except httpx.HTTPError:
            status = "Oreus indisponible · erreur réseau · analyse locale"
        except (
            ValueError,
            KeyError,
            IndexError,
            TypeError,
            AttributeError,
        ):
            status = "Oreus · format de réponse invalide · analyse locale"
    return next(
        (k for k, v in intents.items() if re.search(v, words)), "inconnu"
    ), status


def interpret(data, q: Question) -> Question:
    """N'accepter dans le texte que des paramètres connus du référentiel."""
    tokens = set(re.findall(r"[\w-]+", q.question.casefold()))
    refs = {
        row["part"]
        for table in data[1:4]
        for row in table
        if row["part"].casefold() in tokens
    }
    sites = {row["id"] for row in data[0] if row["id"].casefold() in tokens}
    if len(refs) > 1 or len(sites) > 1:
        raise ValueError("Précisez une seule référence et un seul magasin.")
    values = q.model_dump()
    if refs:
        values["part"] = refs.pop()
    if sites:
        values["store"] = sites.pop()
    qty = re.search(
        r"\b(\d{1,6})\s*(?:unités?|pièces?|exemplaires?)\b", q.question.lower()
    )
    if qty:
        if not 1 <= int(qty[1]) <= 100000:
            raise ValueError("Quantité hors limites")
        values["qty"] = int(qty[1])
    return Question.model_validate(values)


def answer(data, scope, q: Question) -> dict:
    intent, status = classify(q.question)
    result = dict(
        intent=intent, status=status, query=q.model_dump(exclude={"question"})
    )
    if intent == "recherche":
        result["solution"] = solve(data, q.store, q.part, q.qty, q.vehicle, scope)
    else:
        rows = analyse(data, scope)
        if intent == "alertes":
            if re.search(r"\bcritiques?\b", q.question, re.I):
                rows = [r for r in rows if r["status"] == "Critique"]
            tokens = set(re.findall(r"[\w-]+", q.question.casefold()))
            for field in ("store", "part"):
                value = getattr(q, field)
                if value.casefold() in tokens:
                    rows = [r for r in rows if r[field] == value]
        min_age = re.search(r"\b(6|12|24)\s*mois", q.question.lower())
        if min_age and intent == "dormants":
            rows = [r for r in rows if r["gap"] >= int(min_age[1]) * 30]
        result["rows"] = [
            r
            for r in rows
            if (intent == "dormants" and r["locked"])
            or (intent == "alertes" and r["status"] in ("Critique", "Élevée"))
            or (
                intent == "prévisions" and r["part"] == q.part and r["store"] == q.store
            )
        ]
    return result


def models():
    url, key = [os.getenv("OREUS_" + k) for k in ("BASE_URL", "API_KEY")]
    if not url or not url.startswith("https://") or not key:
        raise ValueError("URL HTTPS et clé Oreus requises")
    response = httpx.get(
        url.rstrip("/") + "/api/v1/external/inference/models",
        headers={"Authorization": "Bearer " + key},
        timeout=8,
    )
    payload = response.raise_for_status().json()
    return [model["id"] for model in payload["data"]]
