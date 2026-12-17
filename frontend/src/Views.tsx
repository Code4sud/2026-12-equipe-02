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
  const dormant = page === "dormants",
    alerts = page === "alertes";
  const rows = data.rows
    .filter(
      (r) =>
        (!alerts || r.alerts.length) &&
        (!dormant || Number(r.locked) > 0) &&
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
  const columns: Partial<Record<keyof Row, string>> = {
    store: "Magasin",
    part: "Référence",
    label: "Désignation",
    ...(dormant
      ? { gap: "Sans sortie (j)", locked: "Valeur", targets: "Destinations" }
      : alerts
        ? {
            available: "Disponible",
            minimum: "Seuil",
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
                      ) : k === "locked" ? (
                        euro(r.locked)
                      ) : k === "targets" ? (
                        r.targets.join(", ") || "—"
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
      <p>
        Moyenne mobile sur 6 périodes au plus · {num(r.rate)} / jour · Écart du
        dernier mois {num(r.trend)} · Erreur absolue moyenne {num(r.error)}
      </p>
      {r.forecasts.map((f) => (
        <p key={f.month}>
          À {f.month} mois ≈ {f.qty} pièces · indice {f.confidence} ·{" "}
          {f.risk ? "Rupture possible" : "Stock suffisant estimé"}
        </p>
      ))}
      <small>
        Estimation hors réapprovisionnement, sans saisonnalité. La courbe verte
        montre la moyenne mensuelle prévue.
      </small>
    </>
  );
}
