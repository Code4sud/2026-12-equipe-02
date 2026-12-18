import { useState } from "react";
import { lazy, Suspense } from "react";
const HistoryChart = lazy(() => import("./HistoryChart"));
export function Chart(props: { rows: Row[]; future?: boolean }) {
  return (
    <Suspense
      fallback={<div className="skeleton">Chargement du graphique…</div>}
    >
      <HistoryChart {...props} />
    </Suspense>
  );
}
import { Link } from "react-router-dom";
import { Inventory, Row, euro, num } from "./api";
export function Badge({ value }: { value: string }) {
  return <span className={"badge " + value}>{value}</span>;
}
export function Listing({ data, page }: { data: Inventory; page: string }) {
  const params = new URLSearchParams(location.search);
  const [text, setText] = useState(params.get("part") || ""),
    [filters, set] = useState<Record<string, string>>({
      status: params.get("status") || "",
      store: data.stores.find((s) => s === params.get("store")) || "",
    }),
    [offset, go] = useState(0),
    [sort, order] = useState<keyof Row>("part"),
    [dir, reverse] = useState(1);
  const [months, period] = useState(12);
  const dormant = page === "dormants",
    alerts = page === "alertes";
  const rows = data.rows
    .filter(
      (r) =>
        (!alerts || r.alerts.length) &&
        (!dormant || r.dormant >= months) &&
        [r.label, r.part]
          .join(" ")
          .toLowerCase()
          .includes(text.toLowerCase()) &&
        Object.entries(filters).every(
          ([k, v]) => !v || String(r[k as keyof Row]) === v,
        ),
    )
    .sort(
      (a, b) =>
        dir *
        String(a[sort]).localeCompare(String(b[sort]), "fr", { numeric: true }),
    );
  const urgent = (r: Row) =>
    r.available > 0 && r.cover != null && r.lead != null && r.cover < r.lead;
  if (alerts) rows.sort((a, b) => Number(urgent(b)) - Number(urgent(a)));
  if (dormant) rows.sort((a, b) => b.targets.length - a.targets.length);
  const columns: Partial<Record<keyof Row, string>> = {
    store: "Magasin",
    part: "Référence",
    label: "Désignation",
    ...(dormant
      ? {
          physical: "Physique",
          available: "Dispo",
          gap: "Dernière sortie",
          price: "PMP",
          locked: "Valeur",
          targets: "Redistribution",
        }
      : alerts
        ? {
            available: "Disponible",
            minimum: "Seuil",
            rate: "Sorties / j",
            cover: "Couverture",
            lead: "Délai",
            alerts: "Diagnostic et action",
          }
        : {
            physical: "Physique",
            reserved: "Réservé",
            available: "Disponible",
            safety: "Sécurité",
            spare: "Cessible",
            cover: "Jours",
          }),
    status: "Statut",
  };
  const size = 15;
  return (
    <article>
      <div className="flex flex-wrap gap-2 mb-5">
        <input
          placeholder="Référence ou désignation"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            go(0);
          }}
        />
        {(["store", "category", "status"] as const).map((k, i) => (
          <select
            key={k}
            value={filters[k] || ""}
            onChange={(e) => {
              set({ ...filters, [k]: e.target.value });
              go(0);
            }}
          >
            <option value="">{["Magasins", "Catégories", "Gravité"][i]}</option>
            {[...new Set(data.rows.map((r) => r[k]))].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        ))}
      </div>
      {alerts && (
        <p className="mb-4">
          <b>{rows.filter(urgent).length} rupture(s) anticipée(s)</b> · Stock
          positif avec couverture inférieure au plus court délai fournisseur en
          stock. {rows.filter((r) => !r.available).length} rupture(s) déjà
          constatée(s). Couverture = disponible ÷ max(0,01, sorties/jour).
        </p>
      )}
      {dormant && (
        <div className="flex flex-wrap items-center gap-2 mb-4">
          {[6, 12, 24].map((m) => (
            <button
              key={m}
              aria-pressed={months === m}
              className={months === m ? "" : "secondary"}
              onClick={() => {
                period(m);
                go(0);
              }}
            >
              {m} mois
            </button>
          ))}
          <b>
            {rows.length} lignes ·{" "}
            {euro(rows.reduce((n, r) => n + Number(r.locked), 0))}
          </b>
          <small>
            Disponible × PMP · au moins {months * 30} jours depuis une sortie
            observée. Sans sortie connue, ancienneté non démontrée.
          </small>
        </div>
      )}
      {!rows.length ? (
        "Aucun résultat"
      ) : (
        <div className="overflow-auto">
          <table>
            <thead>
              <tr>
                {Object.entries(columns).map(([k, v]) => (
                  <th
                    key={k}
                    onClick={() => {
                      order(k as keyof Row);
                      reverse(-dir);
                    }}
                  >
                    {v} ↕
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.slice(offset, offset + size).map((r) => (
                <tr key={r.store + r.part}>
                  {(Object.keys(columns) as (keyof Row)[]).map((k) => (
                    <td key={k}>
                      {k === "status" ? (
                        <Badge value={r.status} />
                      ) : k === "alerts" ? (
                        r.alerts.map((a) => (
                          <p key={a.reason}>
                            {a.level} · {a.reason} → {a.action}
                          </p>
                        ))
                      ) : k === "price" ? (
                        euro(r.price)
                      ) : k === "rate" ? (
                        num(r.rate)
                      ) : k === "gap" ? (
                        <>
                          {new Date(
                            Date.parse(r.day) - 86400000 * r.gap,
                          ).toLocaleDateString("fr-FR", { timeZone: "UTC" })}
                          <br />
                          {r.gap} j
                        </>
                      ) : k === "locked" ? (
                        euro(r.locked)
                      ) : k === "targets" ? (
                        r.redistribution?.length ? (
                          r.redistribution.map((v) => (
                            <div
                              key={v.store}
                              style={{ minWidth: 245, whiteSpace: "normal" }}
                            >
                              <b>
                                {v.qty} → {v.store} · {euro(v.saving)} évités
                              </b>
                              <br />
                              {num(v.rate)} / j · {v.available} dispo ·{" "}
                              {num(v.cover)} j de couverture. Besoin net à 30 j,{" "}
                              {r.spare} cessibles. {v.supplier} {euro(v.total)}{" "}
                              − port {euro(v.fee)}.
                            </div>
                          ))
                        ) : data.user.store ? (
                          "Analyse centrale"
                        ) : (
                          "Aucune cible démontrée"
                        )
                      ) : k === "part" ? (
                        <Link
                          to={
                            "/recherche?" +
                            new URLSearchParams({
                              store:
                                dormant &&
                                r.targets.length &&
                                data.stores.includes(r.targets[0])
                                  ? r.targets[0]
                                  : r.store,
                              part: r.part,
                              ...(dormant && r.redistribution?.length
                                ? { qty: String(r.redistribution[0].qty) }
                                : {}),
                            })
                          }
                        >
                          {r.part}
                          <div className="text-xs">
                            Ajouter à la commande · Demander un transfert →
                          </div>
                        </Link>
                      ) : ["cover", "safety"].includes(k) ? (
                        num(Number(r[k] ?? NaN)).replace("NaN", "—")
                      ) : (
                        String(r[k] ?? "—")
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <footer>
        {rows.length} résultats · page {1 + offset / size}{" "}
        <button disabled={!offset} onClick={() => go(offset - size)}>
          ←
        </button>
        <button
          disabled={offset + size >= rows.length}
          onClick={() => go(offset + size)}
        >
          →
        </button>
      </footer>
    </article>
  );
}
export function Forecast({ row: r }: { row: Row }) {
  return (
    <>
      <h2>
        {r.store} · {r.part} · {r.label}
      </h2>
      <Chart rows={[r]} future />
      {!!r.partial && (
        <p>
          Début de série · {r.partial} sortie(s) sur {r.span % 30} jours
          supplémentaires incluses dans la moyenne.
        </p>
      )}
      <p>
        Disponible {r.available} · {num(r.rate)} / jour sur{" "}
        {Math.min(r.span, 180)} jours · Écart du dernier mois {num(r.trend)} ·
        Erreur absolue moyenne {num(r.error)}
      </p>
      {r.forecasts.map((f) => (
        <p key={f.month}>
          À {f.month} mois ≈ {num(f.qty)} pièces · indice {f.confidence} ·{" "}
          {f.risk
            ? "Rupture possible · prévoir " +
              Math.ceil(f.qty - r.available) +
              " u"
            : "Stock restant estimé · " + num(r.available - f.qty) + " u"}
        </p>
      ))}
      <small>
        Les quantités à 1, 3 et 6 mois sont cumulées. Estimation sans
        saisonnalité.
      </small>
    </>
  );
}
