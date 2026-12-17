import { Guide, InventoryAdd } from "./stock/Guide";
import { useMemo, useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { Inventory, Row, num, euro } from "./api";
import { Badge } from "./Views";

function references(data: Inventory) {
  const map = new Map<
    string,
    { brands: Set<string>; vehicles: Set<string>; groups: Set<string> }
  >();
  for (const l of data.links) {
    const info = map.get(l.part) ?? {
      brands: new Set<string>(),
      vehicles: new Set<string>(),
      groups: new Set<string>(),
    };
    info.brands.add(l.brand);
    info.groups.add(l.group_id);
    for (const v of l.vehicles.split(/[|,;\s]+/)) if (v) info.vehicles.add(v);
    map.set(l.part, info);
  }
  return map;
}
const columns = {
  part: "Référence",
  label: "Désignation",
  store: "Magasin",
  available: "Disponible",
  status: "Statut",
  physical: "Physique",
  reserved: "Réservé",
  safety: "Sécurité",
  spare: "Cessible",
  minimum: "Seuil",
  price: "PMP",
  cover: "Couverture (j)",
  category: "Catégorie",
};
type Key = keyof typeof columns;
export function Stocks({ data }: { data: Inventory }) {
  const [guided, tab] = useState(true);
  const index = useMemo(() => references(data), [data]);
  return (
    <>
      <div className="flex flex-wrap gap-2">
        {["Rechercher une pièce", "Inventaire complet"].map((x, i) => (
          <button
            key={x}
            className={guided === (i === 0) ? "" : "secondary"}
            aria-pressed={guided === (i === 0)}
            onClick={() => tab(i === 0)}
          >
            {x}
          </button>
        ))}
      </div>
      <div hidden={!guided}>
        <Guide data={data} links={index} />
      </div>
      <div hidden={guided}>
        <Full data={data} links={index} />
      </div>
    </>
  );
}
function Full({
  data,
  links,
}: {
  data: Inventory;
  links: ReturnType<typeof references>;
}) {
  const [expanded, expand] = useState(false);
  const [filters, set] = useState<Record<string, string>>({}),
    [compare, switchView] = useState(false),
    [page, go] = useState(0),
    [sort, order] = useState<Key>("part"),
    [dir, reverse] = useState(1);

  const vehicles = useMemo(
    () =>
      [
        ...new Set(
          Array.from(links.values()).flatMap((l) => Array.from(l.vehicles)),
        ),
      ].sort(),
    [links],
  );
  const update = (key: string, value: string) => {
    set({ ...filters, [key]: value });
    go(0);
  };
  const [delayed, commit] = useState(filters);
  useEffect(() => {
    const timer = setTimeout(() => commit(filters), 180);
    return () => clearTimeout(timer);
  }, [filters]);
  const { text, vehicle, qty, stock, brand } = filters;
  const keys = ["store", "category", "status"] as const;
  const rows = useMemo(() => {
    const { text, vehicle, qty, stock, brand } = delayed;
    const collator = new Intl.Collator("fr", { numeric: true });
    return data.rows
      .filter((r) => {
        const info = links.get(r.part);
        return (
          keys.every((k) => !delayed[k] || r[k] === delayed[k]) &&
          (!vehicle || info?.vehicles.has(vehicle)) &&
          (!brand || info?.brands.has(brand)) &&
          (!qty || r.available >= Number(qty)) &&
          (!stock || (stock === "oui" ? r.available > 0 : r.available === 0)) &&
          (!text ||
            [r.part, r.label, ...(info?.groups || [])]
              .join(" ")
              .toLowerCase()
              .includes(text.toLowerCase()))
        );
      })
      .sort((a, b) => {
        const x = a[sort],
          y = b[sort];
        return (
          dir *
          (typeof x === "number" && typeof y === "number"
            ? x - y
            : collator.compare(String(x ?? ""), String(y ?? "")))
        );
      });
  }, [data.rows, links, delayed, sort, dir]);
  const refs = useMemo(() => [...new Set(rows.map((r) => r.part))], [rows]);
  const lookup = useMemo(
    () => new Map(data.rows.map((r) => [r.store + "|" + r.part, r])),
    [data.rows],
  );
  const count = compare ? refs.length : rows.length;
  const start = page * 15;
  return (
    <article>
      <div className="flex flex-wrap gap-2 mb-4">
        <button
          aria-pressed={!compare}
          className={compare ? "secondary" : ""}
          onClick={() => {
            switchView(false);
            go(0);
          }}
        >
          Détail des stocks
        </button>
        {data.stores.length > 1 && (
          <button
            aria-pressed={compare}
            className={compare ? "" : "secondary"}
            onClick={() => {
              switchView(true);
              go(0);
            }}
          >
            Comparer les magasins
          </button>
        )}
      </div>
      <button
        className="secondary md:hidden mb-3"
        aria-expanded={expanded}
        onClick={() => expand(!expanded)}
      >
        {expanded ? "Replier les filtres" : "Plus de filtres"} ·{" "}
        {Object.values(filters).filter(Boolean).length} actif(s)
      </button>
      <div className={expanded ? "filters" : "filters compact"}>
        <label>
          Rechercher
          <input
            type="search"
            value={text || ""}
            placeholder="Référence, pièce, groupe"
            onChange={(e) => update("text", e.target.value)}
          />
        </label>
        <label>
          Compatibilité
          <input
            type="search"
            list="vehicle-list"
            placeholder="Identifiant véhicule"
            value={vehicle || ""}
            onChange={(e) => update("vehicle", e.target.value)}
          />
        </label>
        <datalist id="vehicle-list">
          {vehicles.map((v) => (
            <option key={v}>{v}</option>
          ))}
        </datalist>
        {keys.map((k) => (
          <label key={k}>
            {columns[k]}
            <select
              value={filters[k] || ""}
              onChange={(e) => update(k, e.target.value)}
            >
              <option value="">Tous</option>
              {[...new Set(data.rows.map((r) => r[k]))].sort().map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
        ))}
        <label>
          Fabricant de pièce
          <select
            value={brand || ""}
            onChange={(e) => update("brand", e.target.value)}
          >
            <option value="">Tous</option>
            {[...new Set(data.links.map((l) => l.brand))].sort().map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
        <label>
          Disponibilité
          <select
            value={stock || ""}
            onChange={(e) => update("stock", e.target.value)}
          >
            <option value="">Toutes</option>
            <option value="oui">En stock</option>
            <option value="non">En rupture</option>
          </select>
        </label>
        <label>
          Quantité disponible minimum
          <input
            type="number"
            min={0}
            value={qty || ""}
            onChange={(e) => update("qty", e.target.value)}
          />
        </label>
      </div>
      <div className="flex justify-between items-center my-3">
        <b>{num(count)} résultat(s)</b>
        <button
          className="secondary"
          onClick={() => {
            set({});
            go(0);
          }}
        >
          Effacer les filtres
        </button>
      </div>
      {compare && (
        <p>
          Les filtres sélectionnent les références. Les colonnes indiquent
          ensuite les disponibilités de tous les sites autorisés. Un tiret
          indique un stock inconnu.
        </p>
      )}
      <div className="overflow-auto">
        <table>
          <thead>
            <tr>
              {compare
                ? ["Référence", ...data.stores, "Total connu"].map((k) => (
                    <th key={k}>{k}</th>
                  ))
                : (Object.keys(columns) as Key[]).map((k) => (
                    <th
                      key={k}
                      tabIndex={0}
                      aria-sort={
                        k === sort
                          ? dir === 1
                            ? "ascending"
                            : "descending"
                          : "none"
                      }
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          e.currentTarget.click();
                        }
                      }}
                      onClick={() => {
                        order(k);
                        reverse(sort === k ? -dir : 1);
                        go(0);
                      }}
                    >
                      {columns[k]} {sort === k ? (dir === 1 ? "↑" : "↓") : "↕"}
                    </th>
                  ))}
            </tr>
          </thead>
          <tbody>
            {compare
              ? refs.slice(start, start + 15).map((p) => {
                  const values = data.stores.map((s) =>
                    lookup.get(s + "|" + p),
                  );
                  return (
                    <tr key={p}>
                      <td>{p}</td>
                      {values.map((r, i) => (
                        <td key={data.stores[i]}>
                          {r ? (
                            <Link
                              to={
                                "/recherche?" +
                                new URLSearchParams({
                                  store: r.store,
                                  part: p,
                                  vehicle: vehicle || "",
                                })
                              }
                            >
                              {r.available}
                            </Link>
                          ) : (
                            "—"
                          )}
                        </td>
                      ))}
                      <td>
                        {values.reduce((n, r) => n + (r?.available ?? 0), 0)}
                      </td>
                    </tr>
                  );
                })
              : rows.slice(start, start + 15).map((r) => {
                  const info = links.get(r.part);
                  return (
                    <tr key={r.store + r.part}>
                      {(Object.keys(columns) as Key[]).map((k) => (
                        <td key={k}>
                          {k === "part" ? (
                            <details className="piece">
                              <summary>{r.part}</summary>
                              <p>
                                Fabricant ·{" "}
                                {[...(info?.brands || [])].join(", ") || "—"}
                              </p>
                              <p>
                                Véhicules ·{" "}
                                {[...(info?.vehicles || [])].join(", ") || "—"}
                              </p>
                              <p>
                                Groupes d’équivalence ·{" "}
                                {[...(info?.groups || [])].join(", ") || "—"}
                              </p>
                              <Link
                                to={
                                  "/recherche?" +
                                  new URLSearchParams({
                                    store: r.store,
                                    part: r.part,
                                    vehicle: vehicle || "",
                                  })
                                }
                              >
                                Ajouter à la commande · Demander un transfert →
                              </Link>
                              <InventoryAdd
                                key={r.store + r.part + vehicle}
                                query={{
                                  store: r.store,
                                  part: r.part,
                                  vehicle: vehicle || "",
                                  qty: 1,
                                }}
                              />
                            </details>
                          ) : k === "status" ? (
                            <Badge value={r.status} />
                          ) : k === "price" ? (
                            euro(r.price)
                          ) : k === "available" ? (
                            <b
                              className={
                                r.available
                                  ? "text-emerald-700"
                                  : "text-rose-700"
                              }
                            >
                              {r.available}
                            </b>
                          ) : ["safety", "cover"].includes(k) ? (
                            num(r[k] as number | null)
                          ) : (
                            r[k]
                          )}
                        </td>
                      ))}
                    </tr>
                  );
                })}
          </tbody>
        </table>
      </div>
      {!count && <p>Aucun stock ne correspond aux filtres.</p>}
      <footer>
        Page {page + 1} sur {Math.max(1, Math.ceil(count / 15))}
        <button disabled={!page} onClick={() => go(page - 1)}>
          Précédent
        </button>
        <button disabled={start + 15 >= count} onClick={() => go(page + 1)}>
          Suivant
        </button>
      </footer>
    </article>
  );
}
