import hashlib,json
from fastapi import HTTPException
from fastapi.encoders import jsonable_encoder
from .schemas import Request
from .cascade import solve

def resolve_part(data, q: Request):
    ids = {row["part"] for table in data[1:4] for row in table}
    if q.part in ids:
        return
    matches = {r["part"] for r in data[1] if r["label"].casefold() == q.part.casefold()}
    if len(matches) == 1:
        q.part = matches.pop()
    elif matches:
        raise HTTPException(
            422, "Plusieurs références correspondent. Choisissez une référence."
        )
    else:
        raise HTTPException(
            422, "Référence inconnue. Utilisez la liste de suggestions."
        )


def proposal(data, user, q: Request):
    resolve_part(data, q)
    result = solve(data, q.store, q.part, q.qty, q.vehicle, user.store)
    result["revision"] = hashlib.sha256(
        json.dumps(
            jsonable_encoder([q.model_dump(exclude={"revision"}), result]),
            sort_keys=True,
        ).encode()
    ).hexdigest()
    return result


