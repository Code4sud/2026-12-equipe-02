import csv
import hashlib
import re
from datetime import date
from decimal import Decimal, InvalidOperation
from pathlib import Path

from .schema import FIELDS
from .tables import links, moves, offers, parts, stocks, stores


def amount(s):
    v = Decimal(s.replace(",", "."))
    if not v.is_finite() or v < 0 or v >= 10**12 or v.as_tuple().exponent < -4:
        raise ValueError("montant invalide")
    return v


def natural(s):
    v = int(s)
    if not 0 <= v < 2**31:
        raise ValueError("quantité ou délai invalide")
    return v


formats = {
    "referentiel_magasins": (stores, [str, str, natural, amount]),
    "stocks_magasins": (
        stocks,
        [str, str, str, str, natural, natural, natural, amount, date.fromisoformat],
    ),
    "referentiel_equivalences": (links, [str] * 5),
    "catalogue_fournisseurs": (offers, [str, str, amount, natural, natural, str]),
    "mouvements_stocks": (moves, [str, str, str, str, natural, date.fromisoformat]),
}


def ingest(db, folder):
    errors = []
    batch = {}
    ids = set()
    sites = set()
    digest = hashlib.sha256()
    for name, (table, types) in formats.items():
        file = Path(folder) / (name + ".csv")
        digest.update(file.read_bytes())
        rows = batch[table] = []
        seen = set()
        with file.open(encoding="utf-8-sig", newline="") as stream:
            reader = csv.reader(stream, delimiter=";", strict=True)
            if next(reader, None) != FIELDS[name]:
                raise ValueError(name + " : colonnes invalides")
            for i, line in enumerate(reader, 2):
                try:
                    if len(line) != len(types) or not all(s.strip() for s in line):
                        raise ValueError("champ manquant ou en trop")
                    row = {
                        col.name: convert(value.strip())
                        for col, convert, value in zip(table.c, types, line)
                    }
                    pk = tuple(row[c.name] for c in table.primary_key)
                    if pk in seen:
                        raise ValueError("doublon")
                    if "store" in row and row["store"] not in sites:
                        raise ValueError("magasin inconnu")
                    if table is stores:
                        sites.add(row["id"])
                    if table is stocks and row["physical"] < row["reserved"]:
                        raise ValueError("réservé supérieur au physique")
                    if table is moves:
                        if row["part"] not in ids:
                            raise ValueError("pièce inconnue")
                        if row["kind"] not in ("SORTIE", "ENTREE", "TRANSFERT"):
                            raise ValueError("mouvement inconnu")
                    if table is offers and row["status"] not in (
                        "EN_STOCK",
                        "STOCK_FAIBLE",
                        "SUR_COMMANDE",
                        "INDISPONIBLE",
                        "RUPTURE",
                    ):
                        raise ValueError("disponibilité inconnue")
                    if "part" in row:
                        ids.add(row["part"])
                    seen.add(pk)
                    rows.append(row)
                except (ValueError, InvalidOperation) as exc:
                    errors.append(f"{name} L{i} : {exc}")
        if not rows:
            raise ValueError(name + " : aucune ligne valide. " + str(errors[:3]))
    labels = {}
    for row in batch[stocks]:
        label = re.sub(
            r"(?i)^(jeu +)?plaq(?:uettes)?[.]? +(frein +)?av(?:ant)?[.]?$",
            "Plaquettes de frein avant",
            " ".join(row["label"].split()),
        )
        p = row["part"]
        if len(label) > len(labels.get(p, "")):
            labels[p] = label
    for row in batch[stocks]:
        row["label"] = labels[row["part"]]
    batch = {parts: [dict(id=p) for p in sorted(ids)], **batch}
    for table in reversed(batch):
        db.execute(table.delete())
    for table, rows in batch.items():
        for i in range(0, len(rows), 2000):
            db.execute(table.insert(), rows[i : i + 2000])
    return dict(
        source=folder,
        sha256=digest.hexdigest(),
        counts={t.name: len(v) for t, v in batch.items()},
        errors=errors,
    )
