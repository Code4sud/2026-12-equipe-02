import { useState, useMemo, Fragment } from "react";
import { Link } from "react-router-dom";
import { Inventory, Row, num } from "../api";
import { Forecast } from "../Views";
import "./forecast.css";

const hasOutput = (r: Row) => r.gap < r.span;
const truncated = (r: Row) => (r.rate ?? 0) > 0 && r.forecasts[0]?.qty === 0;
function missing(r: Row) {
  return hasOutput(r) ? "Historique insuffisant" : "Sans historique";
}

function Trend({ row: r }: { row: Row }) {
  const h = r.history,
    max = Math.max(1, ...h);
  if (truncated(r))
    return <small className="warnText">Sortie hors période complète</small>;
  if (!r.forecasts.length || !hasOutput(r)) return <small>{missing(r)}</small>;
  if (h.length < 2) return <small>Une période complète</small>;
  if (r.rate === 0) return <small>Aucune sortie récente</small>;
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
    [period, horizon] = useState(1),
    [view, selectView] = useState(""),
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
  const forecastAt = (r: Row, month: number) =>
    hasOutput(r) ? r.forecasts.find((f) => f.month === month) : undefined;
  const estimate = (r: Row) => forecastAt(r, period);
  const risks = rows.filter((r) => estimate(r)?.risk);
  const rank = (r: Row) =>
    estimate(r)?.risk
      ? 0
      : estimate(r)
        ? r.rate
          ? 1
          : 2
        : hasOutput(r)
          ? 3
          : 4;
  const shown = rows
    .filter((r) => {
      const f = estimate(r);
      switch (view) {
        case "":
          return true;
        case "risk":
          return f?.risk;
        case "yes":
          return !!f;
        case "none":
          return !hasOutput(r);
        case "short":
          return hasOutput(r) && !f;
        case "zero":
          return f && r.rate === 0;
        default:
          return f?.confidence === view;
      }
    })
    .sort(
      (a, b) =>
        rank(a) - rank(b) ||
        (estimate(b)?.qty ?? 0) - (estimate(a)?.qty ?? 0) ||
        a.part.localeCompare(b.part),
    );
  const estimates = rows.filter((r) => estimate(r));
  const demand = estimates.reduce((sum, r) => sum + estimate(r)!.qty, 0);
  const need = risks.reduce(
    (sum, r) => sum + Math.ceil(estimate(r)!.qty - r.available),
    0,
  );
  const dates = [...new Set(rows.map((r) => r.day))]
    .sort()
    .map((day) => day.split("-").reverse().join("/"));
  const reference =
    dates.length > 1 ? dates[0] + " – " + dates.at(-1) : dates[0] || "—";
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
              onClick={() => {
                horizon(m);
                more(15);
              }}
            >
              {m} mois
            </button>
          ))}
          <small className="ml-auto">Date de référence · {reference}</small>
        </div>
      </article>
      {estimates.some(truncated) && (
        <article className="warnText" role="status">
          {estimates.filter(truncated).length} référence(s) avec des sorties
          récentes hors des périodes complètes. La projection à zéro peut
          sous-estimer les besoins. Vérifiez les lignes signalées avant de
          commander.
        </article>
      )}
      <div className="forecastStats">
        <article>
          Références analysées<strong>{num(rows.length)}</strong>
          <small>Par magasin et par pièce</small>
        </article>
        <article>
          Avec prévision<strong>{num(estimates.length)}</strong>
          <small>
            {estimates.filter((r) => r.rate === 0).length} sans sortie récente
          </small>
        </article>
        <article>
          Sans historique de sortie
          <strong>{num(rows.filter((r) => !hasOutput(r)).length)}</strong>
          <small>
            Historique insuffisant ·{" "}
            {rows.filter((r) => hasOutput(r) && !estimate(r)).length}
          </small>
        </article>
        <article>
          Consommation à {period} mois
          <strong>{estimates.length ? num(demand) + " u" : "—"}</strong>
          <small>Sur les références calculables</small>
        </article>
        <article>
          Réapprovisionnement estimé
          <strong>{estimates.length ? num(need) + " u" : "—"}</strong>
          <small>Après déduction du disponible</small>
        </article>
        <article>
          Risques à {period} mois
          <strong className={risks.length ? "dangerText" : ""}>
            {estimates.length ? risks.length : "—"}
          </strong>
          <button
            className="secondary"
            aria-pressed={view === "risk"}
            onClick={() => {
              selectView(view === "risk" ? "" : "risk");
              more(15);
            }}
          >
            {view === "risk" ? "Tout afficher" : "Voir les risques"}
          </button>
        </article>
      </div>
      <article>
        <div className="filters mb-4">
          <label>
            Afficher dans le tableau
            <select
              value={view}
              onChange={(e) => {
                selectView(e.target.value);
                more(15);
              }}
            >
              <option value="">Toutes les pièces</option>
              <option value="yes">Pièces avec prévision</option>
              <option value="none">Pièces sans historique</option>
              <option value="short">Historique insuffisant</option>
              <option value="zero">Sans sortie récente</option>
              <option value="risk">Pièces à risque</option>
              <option value="élevé">Fiabilité élevée</option>
              <option value="moyen">Fiabilité moyenne</option>
              <option value="faible">Fiabilité faible</option>
            </select>
          </label>
          <strong>{num(shown.length)} résultat(s)</strong>
        </div>
        <details className="method">
          <summary>Comment lire ces prévisions ?</summary>
          <p>
            Les cartes suivent les filtres du haut. Le sélecteur du tableau
            affine uniquement la liste. Chaque ligne associe une référence à un
            magasin à la date d’extraction du stock.
          </p>
          <p>
            Seules les sorties enregistrées comptent. Sans sortie connue ou avec
            moins de 30 jours de recul, aucune projection. Le taux journalier
            porte sur 180 jours maximum. La prévision multiplie ce taux par 30
            jours et par le nombre de mois, y compris les sorties du début de
            série incomplet. Des données manquantes ou une rupture peuvent
            masquer la demande.
          </p>
          <p>
            La couverture divise le disponible par la consommation journalière
            avec un minimum de 0,01. Le risque apparaît si la consommation
            prévue dépasse le disponible actuel. Le besoin additionne les
            manques arrondis à l’unité supérieure par pièce, hors livraisons
            futures et marge de sécurité.
          </p>
          <p>
            La fiabilité compare les estimations des six périodes précédentes
            aux sorties observées. À l’horizon h, elle est élevée dès 12 + h
            périodes si l’erreur moyenne est inférieure à 25 % de la moyenne
            positive, moyenne dès 6 + h sous 100 %, faible sinon. Cet indice ne
            garantit pas la demande future.
          </p>
        </details>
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
                      <td>{hasOutput(r) ? num(r.rate) : "—"}</td>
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
                        const x = forecastAt(r, m);
                        return (
                          <td
                            key={m}
                            className={period === m ? "selectedPeriod" : ""}
                          >
                            {num(x?.qty)}
                            {x?.risk && (
                              <small>
                                <span className="badge riskFlag">Risque</span>
                              </small>
                            )}
                          </td>
                        );
                      })}
                      <td>
                        <Trend row={r} />
                      </td>
                      <td>
                        <span
                          className={"badge " + (f?.confidence || "missing")}
                        >
                          {f?.confidence === "élevé"
                            ? "Élevée"
                            : f?.confidence === "moyen"
                              ? "Moyenne"
                              : f
                                ? "Faible"
                                : "Indisponible"}
                        </span>
                      </td>
                    </tr>
                    {open === key && (
                      <tr>
                        <td colSpan={9}>
                          {f ? (
                            <Forecast row={r} />
                          ) : (
                            <p>
                              {missing(r)} ·{" "}
                              {hasOutput(r)
                                ? r.span + " jours observés sur 30 requis."
                                : "Aucune sortie rattachée à cette pièce dans ce magasin."}
                            </p>
                          )}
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
