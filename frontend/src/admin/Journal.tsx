import { useEffect, useState, useMemo } from "react";
import { api } from "../api";
import { download, type EventRow } from "./journalUtils";
export function stamp(s?: string) {
  return s ? new Date(s).toLocaleString("fr-FR") : "—";
}
export function Journal() {
  const [events, set] = useState<EventRow[]>([]),
    [error, fail] = useState(""),
    [page, move] = useState(0),
    [filters, filter] = useState<Record<string, string>>({});
  useEffect(() => {
    api<EventRow[]>("audit")
      .then(set)
      .catch((e) => fail(String(e)));
  }, []);
  function field(name: string) {
    return {
      value: filters[name] || "",
      onChange: (e: { target: { value: string } }) => {
        filter({ ...filters, [name]: e.target.value });
        move(0);
      },
    };
  }
  const rows = useMemo(() => {
    const f = filters;
    const list = events.filter((e) => {
      const d = new Date(e.stamp).toLocaleDateString("sv-SE");
      return (
        (!f.from || d >= f.from) &&
        (!f.to || d <= f.to) &&
        (!f.id || String(e.id) === f.id) &&
        (!f.actor || e.actor.toLowerCase().includes(f.actor.toLowerCase())) &&
        (!f.store || e.store.toLowerCase().includes(f.store.toLowerCase())) &&
        (!f.event || e.event === f.event) &&
        (!f.result || e.result === f.result) &&
        (!f.severity || e.severity === f.severity)
      );
    });
    return f.sort ? list.reverse() : list;
  }, [events, filters]);
  return (
    <article>
      <h2>Journal d’activité</h2>
      <div className="filters">
        {Object.entries({
          actor: "Utilisateur",
          store: "Magasin",
          id: "N° événement",
          from: "Du",
          to: "Au",
        }).map(([k, v]) => (
          <label key={k}>
            {v}
            <input
              type={["from", "to"].includes(k) ? "date" : "search"}
              {...field(k)}
            />
          </label>
        ))}
        {(["event", "result", "severity"] as const).map((k, i) => (
          <label key={k}>
            {["Action", "Résultat", "Gravité"][i]}
            <select {...field(k)}>
              <option value="">Tous</option>
              {[...new Set(events.map((e) => e[k]))].sort().map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
        ))}
        <label>
          Tri
          <select {...field("sort")}>
            <option value="">Plus récents</option>
            <option value="asc">Plus anciens</option>
          </select>
        </label>
      </div>
      <div className="adminTools">
        <b>{rows.length} événements</b>
        {["CSV", "PDF"].map((f) => (
          <button
            key={f}
            disabled={!rows.length}
            className="secondary"
            onClick={() => download(rows, f).catch((e) => fail(String(e)))}
          >
            Exporter en {f}
          </button>
        ))}
      </div>
      {error && <p role="alert">{error}</p>}
      <div className="overflow-auto">
        <table>
          <thead>
            <tr>
              {[
                "N°",
                "Date",
                "Utilisateur",
                "Magasin",
                "Action",
                "Résultat",
                "Gravité",
              ].map((t) => (
                <th key={t}>{t}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.slice(page * 20, page * 20 + 20).map((e) => (
              <tr key={e.id}>
                <td>{e.id}</td>
                <td>{stamp(e.stamp)}</td>
                <td>
                  {e.actor}
                  <small>{e.role}</small>
                </td>
                <td>{e.store || "—"}</td>
                <td>
                  {e.event}
                  <details>
                    <summary>Voir les détails</summary>
                    <pre>{JSON.stringify(e.details, null, 2)}</pre>
                  </details>
                </td>
                <td>{e.result}</td>
                <td>
                  <span className="badge" data-level={e.severity}>
                    {e.severity}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="adminTools">
        <button disabled={!page} onClick={() => move(page - 1)}>
          Précédent
        </button>
        Page {page + 1} / {Math.max(1, Math.ceil(rows.length / 20))}
        <button
          disabled={rows.length <= (page + 1) * 20}
          onClick={() => move(page + 1)}
        >
          Suivant
        </button>
      </div>
    </article>
  );
}
