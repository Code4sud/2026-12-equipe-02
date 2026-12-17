import { useState, useMemo, Fragment } from "react";
import { Link } from "react-router-dom";
import { Inventory, Row, num } from "../api";
import { Forecast } from "../Views";
import "./forecast.css";

function Trend({ row: r }: { row: Row }) {
  const h = r.history,
    max = Math.max(1, ...h);
  if (h.length < 2) return <small>Historique insuffisant</small>;
  const trend = r.trend ?? 0;
  return (
    <div className="trend">
      <svg
        role="img"
        aria-label={"Consommation sur " + h.length + " périodes"}
        viewBox="0 0 150 40"
      >
        <polyline
          points={h
            .map((n, i) =>
              [2 + (146 * i) / (h.length - 1), 37 - (34 * n) / max].join(","),
            )
            .join(" ")}
          fill="none"
          strokeWidth="2"
          stroke={
            trend > 0
              ? "var(--accent)"
              : trend < 0
                ? "var(--warn)"
                : "var(--ok)"
          }
        />
      </svg>
      <small>
        {trend > 0 ? "↗ +" : trend < 0 ? "↘ " : "→ "}
        {num(trend)} ce mois
      </small>
    </div>
  );
}

export function Previsions({ data }: { data: Inventory }) {
  const params = new URLSearchParams(location.search);
  const [filters, set] = useState({
      store: data.stores.find((s) => s === params.get("store")) || "",
      category: "",
      status: "",
      vehicle: "",
      search: params.get("part") || "",
    }),
    [period, horizon] = useState(3),
    [risk, only] = useState(false),
    [limit, more] = useState(15),
    [open, expand] = useState("");
  const vehicles = useMemo(() => {
    const map = new Map<string, Set<string>>();
    for (const l of data.links)
      for (const v of l.vehicles.split(/[|,;\s]+/).filter(Boolean)) {
        if (!map.has(v)) map.set(v, new Set());
        map.get(v)!.add(l.part);
      }
    return map;
  }, [data.links]);
  const rows = data.rows.filter(
    (r) =>
      (!filters.vehicle || vehicles.get(filters.vehicle)?.has(r.part)) &&
      (!filters.store || filters.store === r.store) &&
      (!filters.category || filters.category === r.category) &&
      (!filters.status || filters.status === r.status) &&
      (r.part + " " + r.label)
        .toLowerCase()
        .includes(filters.search.trim().toLowerCase()),
  );
  const estimate = (r: Row) => r.forecasts.find((f) => f.month === period);
  const risks = rows.filter((r) => estimate(r)?.risk);
  const shown = risk ? risks : rows;
  const estimates = rows.flatMap((r) =>
    r.forecasts.filter((f) => f.month === period),
  );
  function filter(k: keyof typeof filters, v: string) {
    set({ ...filters, [k]: v });
    more(15);
  }
  return (
    <div className="forecast">
      <article>
        <div className="filters">
          {(["store", "category", "status"] as const).map((k, i) => (
            <label key={k}>
              {["Magasin", "Catégorie", "Gravité"][i]}
              <select
                value={filters[k]}
                onChange={(e) => filter(k, e.target.value)}
              >
                <option value="">Tous</option>
                {[...new Set(data.rows.map((r) => r[k]))].sort().map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
          ))}
          <label>
            Référence ou désignation
            <input
              type="search"
              value={filters.search}
              onChange={(e) => filter("search", e.target.value)}
            />
          </label>
          <label>
            Véhicule
            <input
              list="forecast-vehicles"
              type="search"
              value={filters.vehicle}
              onChange={(e) => filter("vehicle", e.target.value)}
            />
            <datalist id="forecast-vehicles">
              {[...vehicles.keys()].sort().map((v) => (
                <option key={v}>{v}</option>
              ))}
            </datalist>
          </label>
        </div>
        <div className="flex items-center flex-wrap gap-2 mt-4">
          {[1, 3, 6].map((m) => (
            <button
              key={m}
              aria-pressed={period === m}
              className={period === m ? "" : "secondary"}
              onClick={() => horizon(m)}
            >
              {m} mois
            </button>
          ))}
          <small className="ml-auto">
            Moyenne des 6 dernières périodes au maximum · hors
            réapprovisionnement
          </small>
        </div>
      </article>
      <div className="forecastStats">
        <article>
          Pièces avec prévision
          <strong>
            {estimates.length} / {rows.length}
          </strong>
        </article>
        <article>
          Besoin à {period} mois
          <strong>
            {estimates.length
              ? num(estimates.reduce((n, f) => n + f.qty, 0)) + " unités"
              : "—"}
          </strong>
        </article>
        <article>
          Ruptures possibles
          <strong className="dangerText">{risks.length}</strong>
          <button
            className="secondary"
            aria-pressed={risk}
            onClick={() => only(!risk)}
          >
            {risk ? "Tout afficher" : "Voir les risques"}
          </button>
        </article>
      </div>
      <article>
        <div className="overflow-auto">
          <table>
            <thead>
              <tr>
                {[
                  "Pièce",
                  "Conso / jour",
                  "Dispo",
                  "Couverture",
                  "1 mois",
                  "3 mois",
                  "6 mois",
                  "Tendance · 24 mois max.",
                  "Fiabilité à " + period + " mois",
                ].map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {shown.slice(0, limit).map((r) => {
                const key = r.store + "/" + r.part,
                  f = estimate(r);
                return (
                  <Fragment key={key}>
                    <tr>
                      <td>
                        <button
                          className="partDetail"
                          aria-expanded={open === key}
                          onClick={() => expand(open === key ? "" : key)}
                        >
                          {r.label} {open === key ? "−" : "+"}
                        </button>
                        <small>
                          {r.part} · {r.store}
                        </small>
                      </td>
                      <td>{num(r.rate)}</td>
                      <td
                        className={
                          r.available === 0
                            ? "dangerText"
                            : f?.risk
                              ? "warnText"
                              : "okText"
                        }
                      >
                        {r.available}
                      </td>
                      <td>{r.cover == null ? "—" : num(r.cover) + " j"}</td>
                      {[1, 3, 6].map((m) => {
                        const x = r.forecasts.find((v) => v.month === m);
                        return (
                          <td
                            key={m}
                            className={period === m ? "selectedPeriod" : ""}
                          >
                            {num(x?.qty)}
                            {x?.risk && (
                              <small className="dangerText">Risque</small>
                            )}
                          </td>
                        );
                      })}
                      <td>
                        <Trend row={r} />
                      </td>
                      <td>
                        <span className={"badge " + f?.confidence}>
                          {f?.confidence || "Indisponible"}
                        </span>
                      </td>
                    </tr>
                    {open === key && (
                      <tr>
                        <td colSpan={9}>
                          <Forecast row={r} />
                          <Link
                            to={
                              "/recherche?" +
                              new URLSearchParams({
                                part: r.part,
                                store: r.store,
                                vehicle: filters.vehicle,
                              })
                            }
                          >
                            Comparer les solutions →
                          </Link>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
        {!shown.length && <p>Aucune pièce pour ces critères.</p>}
        {limit < shown.length && (
          <button onClick={() => more(limit + 15)}>
            Afficher la suite · {shown.length - limit}
          </button>
        )}
        <p>
          Ouvrez une pièce pour consulter son historique. La fiabilité dépend
          des périodes observées et de l’erreur de prévision. Un tiret indique
          une donnée manquante.
        </p>
      </article>
    </div>
  );
}
