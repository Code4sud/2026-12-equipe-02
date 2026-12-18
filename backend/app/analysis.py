from collections import defaultdict
from decimal import Decimal as D
from math import ceil, floor


def levels(physical, reserved, rate, lead):
    # Les réservations restent physiquement présentes mais ne peuvent pas être cédées.
    available = physical - reserved
    # Sans délai ou historique fiable, le donneur ne propose aucun excédent.
    safety = rate * lead * D("1.5") if lead is not None and rate is not None else None
    return dict(
        available=available,
        safety=safety,
        spare=max(0, floor(available - safety)) if safety is not None else 0,
        cover=available / max(D("0.01"), rate) if rate is not None else None,
    )


def prediction(history, available, rate=None):
    n = len(history)
    if not n:
        return dict(trend=None, forecasts=[], error=None)
    mean = float(rate * 30) if rate is not None else sum(history[-6:]) / min(n, 6)
    errors = [abs(history[i] - sum(history[i - 6 : i]) / 6) for i in range(6, n)]
    error = sum(errors) / len(errors) if errors else None
    forecasts = []
    for h in (1, 3, 6):
        grade = "faible"
        if n >= 6 and mean and error is not None:
            if error < mean * 0.25 and n >= 12 + h:
                grade = "élevé"
            elif error < mean and n >= 6 + h:
                grade = "moyen"
        forecasts.append(
            dict(
                month=h,
                qty=mean * h,
                confidence=grade,
                risk=mean * h > available,
            )
        )
    return dict(trend=round(history[-1] - mean, 1), forecasts=forecasts, error=error)


def analyse(data, scope=None):
    stores, stocks, links, offers, moves = data
    flows = defaultdict(list)
    leads = {}
    active = defaultdict(list)
    fees = {s["id"]: s["fee"] for s in stores}
    for o in offers:
        if o["status"] in ("EN_STOCK", "STOCK_FAIBLE"):
            p = o["part"]
            leads[p] = min(leads.get(p, o["days"]), o["days"])
    for m in moves:
        flows[m["store"], m["part"]].append(m)
    result = []
    for stock in stocks:
        r = stock.copy()
        p = r["part"]
        s = r["store"]
        lead = leads.get(p)
        events = [
            ((r["day"] - m["day"]).days, m) for m in flows[s, p] if m["day"] <= r["day"]
        ]
        span = max((age + 1 for age, m in events), default=0)
        history = [0] * min(24, span // 30)
        outputs = [(age, m["qty"]) for age, m in events if m["kind"] == "SORTIE"]
        for age, q in outputs:
            if age // 30 < len(history):
                history[age // 30] += q
        gap = min((age for age, q in outputs), default=span)
        rate = (
            D(sum(q for age, q in outputs if age < 180)) / min(span, 180)
            if span >= 30
            else None
        )
        r.update(levels(r["physical"], r["reserved"], rate, lead))
        a = r["available"]
        c = r["cover"]
        dormant = next(
            (k for k in (24, 12, 6) if outputs and gap >= 30 * k and a > 0), 0
        )
        locked = a * r["price"] if dormant or rate and c and c > 540 else D(0)
        alerts = []

        def warn(level, reason, action):
            alerts.append(dict(level=level, reason=reason, action=action))

        if not a:
            warn("Critique", "Rupture", "Chercher un équivalent")
        elif lead is not None and c is not None and c < lead:
            warn("Critique", "Couverture inférieure au délai", "Transfert urgent")
        if a < r["minimum"]:
            warn("Élevée", "Sous le seuil", "Réapprovisionner")
        if r["safety"] is not None and a < r["safety"]:
            warn("Élevée", "Sécurité insuffisante", "Comparer les offres")
        if len(history) >= 4 and history[0] * 2 > sum(history[1:4]):
            warn("Élevée", "Hausse supérieure à 50 %", "Vérifier les sorties")
        if dormant or rate and c and c > 540:
            warn("Modérée", "Immobilisation", "Redistribuer")
        elif rate and c and c > 180:
            warn("Modérée", "Surstock", "Suspendre les achats")
        if span < 30 or lead is None:
            warn("Modérée", "Historique ou délai insuffisant", "Compléter les données")
        history.reverse()
        r.update(
            history=history,
            rate=rate,
            lead=lead,
            gap=gap,
            span=span,
            dormant=dormant,
            locked=locked,
            alerts=alerts,
            status=alerts[0]["level"] if alerts else "Stable",
            **prediction(history if outputs else [], a, rate),
            partial=sum(
                q for age, q in outputs if len(history) * 30 <= age < min(span, 180)
            ),
        )
        if rate:
            active[p].append(r)
        result.append(r)
    for r in result:
        r["targets"] = []
        if scope or not r["spare"] or r["store"] not in fees:
            continue
        r["redistribution"] = []
        for target in active[r["part"]]:
            if target["store"] == r["store"]:
                continue
            # Exact reference only. Limit shipment to expected net demand in 30 days.
            from .cascade import compatible, rank

            qty = min(r["spare"], ceil(target["rate"] * 30) - target["available"])
            if qty <= 0:
                continue
            options = rank(offers, compatible(links, r["part"], ""), qty)
            fee = fees[r["store"]]
            if not options or options[0]["total"] <= fee:
                continue
            r["targets"].append(target["store"])
            r["redistribution"].append(
                dict(
                    store=target["store"],
                    qty=qty,
                    rate=target["rate"],
                    cover=target["cover"],
                    available=target["available"],
                    fee=fee,
                    supplier=options[0]["supplier"],
                    total=options[0]["total"],
                    saving=options[0]["total"] - fee,
                )
            )
    return [r for r in result if not scope or r["store"] == scope]
