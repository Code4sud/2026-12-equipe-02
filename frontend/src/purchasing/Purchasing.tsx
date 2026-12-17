import { orderDoc, total, type Info, type Line } from "./documents";
import { Summary, Download } from "./Cart";
import { reloadActivity } from "../flow";
import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams, useNavigate } from "react-router-dom";

import { Inventory, Query, Solution, api, euro } from "../api";

type Offer = Solution["suppliers"][number];
export type Order = {
  id: number;
  actor: string;
  store: string;
  stamp: string;
  state: string;
  reviewer: string | null;
  lines?: Line[];
  details: {
    info?: Info;
    reviewedAt?: string;
    offer: Offer;
    request: Query;
    choice: string;
    day: string;
  };
};

export function Vehicles({ data }: { data: Inventory }) {
  const [params, setParams] = useSearchParams();
  const store =
    data.stores.find((id) => id === params.get("store")) || data.stores[0];
  const vehicle = params.get("vehicle") || "";
  const [filter, setFilter] = useState("");
  const index = useMemo(() => {
    const map = new Map<string, Map<string, string>>();
    for (const l of data.links)
      for (const id of l.vehicles.split(/[|,;\s]+/).filter(Boolean)) {
        if (!map.has(id)) map.set(id, new Map());
        map.get(id)!.set(l.part, l.brand);
      }
    return map;
  }, [data]);
  const labels = new Map(data.catalog.map(([p, l]) => [p, l]));
  const stocks = new Map(
    data.rows.filter((r) => r.store === store).map((r) => [r.part, r]),
  );
  const matches = Array.from(index.get(vehicle) || []).filter(([p, b]) =>
    [p, b, labels.get(p)]
      .join(" ")
      .toLowerCase()
      .includes(filter.toLowerCase()),
  );
  const ids = [...index.keys()].sort();
  return (
    <>
      <article>
        <h2>Quel véhicule équipez-vous ?</h2>
        <p>
          Choisissez son identifiant pour afficher toutes les références
          compatibles, y compris celles absentes du magasin.
        </p>
        <div className="flex flex-wrap gap-4">
          <label>
            Magasin
            <select
              value={store}
              onChange={(e) => setParams({ store: e.target.value, vehicle })}
            >
              {data.stores.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
          <label>
            Véhicule · {ids.length} disponibles
            <input
              type="search"
              list="fleet"
              placeholder="Saisir ou choisir un véhicule"
              value={vehicle}
              onChange={(e) => {
                setFilter("");
                setParams(
                  { store, vehicle: e.target.value },
                  { replace: true },
                );
              }}
            />
          </label>
          <datalist id="fleet">
            {ids.map((id) => (
              <option key={id}>{id}</option>
            ))}
          </datalist>
          {index.has(vehicle) && (
            <label>
              Filtrer les pièces
              <input
                type="search"
                value={filter}
                placeholder="Pièce, fabricant…"
                onChange={(e) => setFilter(e.target.value)}
              />
            </label>
          )}
        </div>
        {!index.has(vehicle) && (
          <div className="mt-4 max-h-60 overflow-auto">
            {ids
              .filter((id) => id.toLowerCase().includes(vehicle.toLowerCase()))
              .map((id) => (
                <button
                  key={id}
                  className="secondary"
                  onClick={() => setParams({ store, vehicle: id })}
                >
                  {id} · {index.get(id)?.size} réf.
                </button>
              ))}
            {vehicle &&
              !ids.some((id) =>
                id.toLowerCase().includes(vehicle.toLowerCase()),
              ) &&
              "Aucun véhicule trouvé."}
          </div>
        )}
      </article>
      {index.has(vehicle) && (
        <article>
          <h2>
            {vehicle} · {matches.length} référence(s) sur{" "}
            {index.get(vehicle)?.size}
          </h2>
          {!matches.length && "Aucune pièce avec ce filtre."}
          {matches.map(([part, brand]) => {
            const row = stocks.get(part);
            return (
              <div
                key={part}
                className="flex flex-wrap gap-3 items-center py-4 border-t"
              >
                <div className="flex-1 min-w-48">
                  <b>{labels.get(part) || part}</b>
                  <div className="text-slate-500">
                    {part} · {brand}
                  </div>
                </div>
                <span
                  className={
                    row?.available ? "text-teal-700" : "text-orange-700"
                  }
                >
                  {row
                    ? row.available + " disponible(s)"
                    : "Stock non renseigné"}
                </span>
                <Link
                  className="secondary px-3 py-2 rounded-lg"
                  to={
                    "/recherche?" +
                    new URLSearchParams({ store, part, vehicle })
                  }
                >
                  Comparer et commander →
                </Link>
              </div>
            );
          })}
        </article>
      )}
    </>
  );
}

export function PurchaseButton({
  offer,
  query,
  solution,
}: {
  offer: Offer;
  query: Query;
  solution: Solution;
}) {
  const navigate = useNavigate();
  const [busy, set] = useState(false);
  return (
    <button
      className="block mt-2"
      disabled={busy}
      onClick={async () => {
        if (
          !confirm(
            [
              "Demander une commande pour " + query.store + " ?",
              offer.count +
                " × " +
                offer.part +
                " chez " +
                offer.supplier +
                " · " +
                euro(offer.total) +
                " HT",
              "Recommandation initiale · " + solution.choice,
              "Validation centrale requise. Aucun envoi au fournisseur.",
            ].join("\n"),
          )
        )
          return;
        set(true);
        try {
          await api("orders", {
            request: { ...query, revision: solution.revision },
            supplier: offer.supplier,
            part: offer.part,
          });
          reloadActivity();
          navigate("/commandes");
        } catch (e) {
          alert(e);
          set(false);
        }
      }}
    >
      {busy ? "Enregistrement…" : "Commander · " + euro(offer.total) + " HT"}
    </button>
  );
}

export function Orders({
  data,
  entries,
  pendingOnly = false,
}: {
  data: Inventory;
  entries?: Order[];
  pendingOnly?: boolean;
}) {
  const [status, stateFilter] = useState(""),
    [partner, supplier] = useState(""),
    [day, dateFilter] = useState(""),
    [site, storeFilter] = useState(""),
    [term, search] = useState("");
  const target = new URLSearchParams(location.search).get("id");
  useEffect(() => {
    if (target)
      document
        .getElementById("order-" + target)
        ?.scrollIntoView({ block: "center" });
  }, [target, !!entries]);
  const orders = entries?.filter(
    (o) =>
      data.stores.includes(o.store) &&
      (!status || o.state === status) &&
      (!partner || o.details.offer.supplier === partner) &&
      (!day || o.stamp.slice(0, 10) === day) &&
      (!site || site === o.store) &&
      [
        String(o.id),
        ...orderDoc(o).lines.flatMap((x) => [x.part, x.request.part]),
      ]
        .join(" ")
        .toLowerCase()
        .includes(term.toLowerCase()) &&
      (!pendingOnly || o.state === "En attente"),
  );
  const [error, fail] = useState("");
  async function decide(id: number, state: string) {
    if (
      !confirm(
        "Passer la commande n°" +
          id +
          " au statut « " +
          state +
          " » ? La décision concerne toutes les lignes. Aucun achat externe.",
      )
    )
      return;
    try {
      await api("orders/" + id, { state });
      window.dispatchEvent(new Event("orders-updated"));
    } catch (e) {
      fail(String(e));
      window.dispatchEvent(new Event("orders-updated"));
    }
  }
  return (
    <>
      <article>
        <div className="flex gap-4 items-center flex-wrap">
          <Link to="/panier">Brouillons</Link>
          <Link to="/recherche">+ Nouvelle commande</Link>
          <Link to="/vehicules">Par véhicule</Link>
          <button className="secondary ml-auto" onClick={reloadActivity}>
            Actualiser
          </button>
        </div>
        <p>
          Les demandes sont soumises à validation centrale. Le suivi est
          interne, sans envoi au fournisseur ni modification du stock.
        </p>
        {!pendingOnly && (
          <div className="filters">
            <label>
              Statut
              <select onChange={(e) => stateFilter(e.target.value)}>
                <option value="">Toutes les commandes</option>
                {["En attente", "Validée", "Annulée", "Refusée"].map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
            <label>
              Fournisseur
              <select onChange={(e) => supplier(e.target.value)}>
                <option value="">Tous</option>
                {Array.from(
                  new Set(entries?.map((x) => x.details.offer.supplier)),
                ).map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
            <label>
              Magasin
              <select onChange={(e) => storeFilter(e.target.value)}>
                <option value="">Tous</option>
                {data.stores.map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
            <label>
              Date
              <input type="date" onChange={(e) => dateFilter(e.target.value)} />
            </label>
            <label>
              Référence ou numéro
              <input type="search" onChange={(e) => search(e.target.value)} />
            </label>
          </div>
        )}
        {error ||
          (!orders
            ? "Chargement…"
            : orders.length === 0
              ? "Aucune commande."
              : orders.filter((o) => o.state === "En attente").length +
                " en attente")}
      </article>
      {orders?.map((o) => {
        const doc = orderDoc(o);
        return (
          <article id={"order-" + o.id} key={o.id}>
            <span className="badge float-right">{o.state}</span>
            <h2>
              N° {o.id} · {doc.partner} → {o.store}
            </h2>
            <p>
              {doc.lines.length} réf. · {euro(total(doc))} HT · {o.actor} ·{" "}
              {new Date(o.stamp).toLocaleString("fr-FR")}
            </p>
            <Download doc={doc} />
            <details
              open={
                pendingOnly || location.search === "?id=" + o.id || undefined
              }
            >
              <summary>Voir les détails</summary>
              <Summary doc={doc} />
              {o.state === "En attente" && (
                <div className="flex gap-2">
                  {(data.user.store ? ["Annulée"] : ["Validée", "Refusée"]).map(
                    (state) => (
                      <button
                        key={state}
                        className={state === "Validée" ? "" : "secondary"}
                        onClick={() => decide(o.id, state)}
                      >
                        {state === "Validée"
                          ? "Confirmer la commande"
                          : state === "Refusée"
                            ? "Refuser"
                            : "Annuler la demande"}
                      </button>
                    ),
                  )}
                </div>
              )}
            </details>
          </article>
        );
      })}
    </>
  );
}
