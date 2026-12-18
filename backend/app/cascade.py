import re
from decimal import Decimal as D

from .analysis import analyse


def compatible(links, part, vehicle):
    def matches(link):
        return not vehicle or vehicle in re.split(r"[|,;\s]+", link["vehicles"])

    groups = {l["group_id"] for l in links if l["part"] == part and matches(l)}
    return {
        l["part"]
        for l in links
        if matches(l)
        and (
            l["group_id"] in groups
            or l["part"] in groups
            or l["group_id"] == part
            and not vehicle
        )
    } | ({part} if not vehicle or groups else set())


def rank(offers, parts, qty):
    rows = []
    for o in offers:
        if o["part"] in parts and o["status"] in (
            "EN_STOCK",
            "STOCK_FAIBLE",
            "SUR_COMMANDE",
        ):
            count = max(qty, o["minimum"])
            rows.append(dict(**o, count=count, total=count * o["price"]))
    if not rows:
        return []
    # Le minimum de commande est déjà inclus dans le coût comparé.
    cost = min(o["total"] for o in rows)
    lead = min(o["days"] for o in rows)
    for o in rows:
        price = round(60 * cost / o["total"], 3) if o["total"] else D(60)
        delay = round(D(30 * (1 + lead)) / (1 + o["days"]), 3)
        availability = {"EN_STOCK": 10, "STOCK_FAIBLE": 5, "SUR_COMMANDE": 0}[
            o["status"]
        ]
        o.update(
            pricePoints=price,
            delayPoints=delay,
            availabilityPoints=availability,
            score=price + delay + availability,
        )
    return sorted(rows, key=lambda o: (-o["score"], o["total"], o["supplier"]))


def solve(data, store, part, qty, vehicle="", scope=None):
    sites, stocks, links, offers, _ = data
    parts = compatible(links, part, vehicle)
    suppliers = rank(offers, parts, qty)
    locations = []
    local = []
    transfers = []
    for r in analyse(data):
        if r["part"] not in parts:
            continue
        if r["available"] and (not scope or r["store"] == scope):
            locations.append({k: r[k] for k in ("store", "part", "available", "day")})
        if r["store"] == store:
            local.append(
                dict(
                    part=r["part"],
                    available=r["available"],
                    sufficient=r["available"] >= qty,
                    day=r["day"],
                )
            )
        elif r["spare"] >= qty:
            site = next(s for s in sites if s["id"] == r["store"])
            fee = site["fee"]
            proof = (
                {}
                if scope
                else {k: r[k] for k in ("available", "rate", "lead", "safety", "spare")}
            )
            transfers.append(
                dict(
                    **proof,
                    store=r["store"],
                    part=r["part"],
                    day=r["day"],
                    days=site["days"],
                    fee=fee,
                    saving=suppliers[0]["total"] - fee if suppliers else None,
                )
            )
    local.sort(key=lambda r: (not r["sufficient"], r["part"] != part))
    transfers.sort(key=lambda r: (r["part"] != part, r["fee"], r["days"]))
    # Une seule source doit couvrir le besoin. La dérogation reste hors classement.
    choice = (
        "Local"
        if local and local[0]["sufficient"]
        else "Transfert"
        if transfers
        else "Achat à confirmer"
        if suppliers
        else "Aucune solution complète"
    )
    return dict(
        choice=choice,
        locations=locations,
        local=local,
        transfers=transfers,
        suppliers=suppliers,
        parts=sorted(parts),
        day=max(r["day"] for r in stocks),
    )


def opportunities(data, rows):
    """Hypothèse indépendante par rupture : remplacer une unité exacte."""
    from collections import defaultdict

    sites, _, _, offers, _ = data
    fees = {s["id"]: s["fee"] for s in sites}
    donors = defaultdict(list)
    catalog = defaultdict(list)
    for r in rows:
        if r["spare"] >= 1:
            donors[r["part"]].append(r["store"])
    for o in offers:
        catalog[o["part"]].append(o)
    results = []
    for r in rows:
        p = r["part"]
        if r["available"] or not donors[p]:
            continue
        options = rank(catalog[p], {p}, 1)
        if not options:
            continue
        donor = min(donors[p], key=fees.get)
        gain = options[0]["total"] - fees[donor]
        if gain > 0:
            results.append(dict(store=r["store"], donor=donor, part=p, saving=gain))
    return sorted(results, key=lambda r: -r["saving"])
