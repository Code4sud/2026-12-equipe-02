import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Inventory, api, euro, Query, Solution, num } from "./api";
export function Network({
  data,
  store,
  pending,
}: {
  data: Inventory;
  store: string;
  pending?: number;
}) {
  const stats = data.stores.map((id) => {
    const rows = data.rows.filter((r) => r.store === id);
    return {
      id,
      value: rows.reduce((n, r) => n + r.physical * r.price, 0),
      locked: rows.reduce((n, r) => n + Number(r.locked), 0),
      risk: rows.filter((r) => r.status === "Critique").length,
      empty: rows.filter((r) => !r.available).length,
    };
  });
  const total = stats.reduce((n, s) => n + s.value, 0);
  const incoming = data.opportunities.filter(
    (o) => !store || o.store === store,
  );
  const outgoing = data.opportunities.filter((o) => o.donor === store);
  return (
    <div className="network grid md:grid-cols-2 gap-4">
      <article>
        <h2>Valeur du stock par magasin</h2>
        {stats.map((s) => (
          <div key={s.id} className="mt-4">
            <div className="flex justify-between">
              <b>{s.id}</b>
              {euro(s.value)}
            </div>
            <div className="track">
              <div
                style={{ width: total ? (s.value / total) * 100 + "%" : "0" }}
              />
            </div>
            <span className="muted">
              {s.empty} ruptures · {s.risk} critiques · {euro(s.locked)}{" "}
              dormants
            </span>
          </div>
        ))}
      </article>
      <article>
        <h2>Suivi des demandes</h2>
        <Link
          className="priority"
          to={data.user.store ? "/commandes" : "/validations"}
        >
          Commandes en attente <b className="ml-auto">{pending ?? "—"}</b>
        </Link>
        <Link className="priority" to="/transferts">
          Transferts à étudier
        </Link>
        {data.user.store ? (
          <p>
            Recherchez une pièce pour vérifier si un autre magasin peut la
            céder.
          </p>
        ) : (
          <p>
            {store
              ? incoming.length +
                " vers ce magasin · " +
                outgoing.length +
                " depuis ce magasin"
              : incoming.length + " pistes dans le réseau"}{" "}
            · pour une unité par rupture
          </p>
        )}
        {incoming.slice(0, 3).map((o) => (
          <Link
            className="priority"
            key={o.store + o.part}
            to={
              "/recherche?" +
              new URLSearchParams({ store: o.store, part: o.part })
            }
          >
            {o.part} · {o.donor} → {o.store}
            <b className="ml-auto text-emerald-700">{euro(o.saving)}</b>
          </Link>
        ))}
      </article>
    </div>
  );
}

type Event = {
  id: number;
  actor: string;
  stamp: string;
  event: string;
  details: [Query, Solution];
};
export function Transfers({ data, store }: { data: Inventory; store: string }) {
  const [events, set] = useState<Event[]>(),
    [error, fail] = useState("");
  const admin = data.user.role === "admin";
  useEffect(() => {
    if (!admin) return;
    const load = () =>
      api<{ events: Event[] }>("admin")
        .then((res) =>
          set(
            res.events.filter(
              (e) =>
                e.event === "Validation humaine" &&
                e.details[1]?.choice === "Transfert",
            ),
          ),
        )
        .catch((e) => fail(String(e)));
    load();
    window.addEventListener("orders-updated", load);
    return () => window.removeEventListener("orders-updated", load);
  }, [admin]);
  const visible = events?.filter(
    (e) =>
      !store ||
      e.details[0].store === store ||
      e.details[1].transfers[0]?.store === store,
  );
  return (
    <>
      <article>
        <h2>Propositions de transfert</h2>
        <p>
          Une unité par rupture, à vérifier avec la quantité demandée. La
          validation enregistre la décision sans déplacer de stock.
        </p>
        {(store ? ["Entrantes", "Sortantes"] : ["Réseau"]).map((direction) => {
          const rows = data.opportunities.filter(
            (o) =>
              !store ||
              (direction === "Entrantes" ? o.store : o.donor) === store,
          );
          return (
            <details key={direction} open={direction !== "Sortantes"}>
              <summary>
                {direction} · {rows.length} pistes
              </summary>
              {!rows.length && (
                <p>
                  Aucune piste dans cette vue. Utilisez la recherche ci-dessous.
                </p>
              )}
              {rows.map((o) => (
                <div className="priority" key={o.part + o.store}>
                  <b>{o.part}</b> {o.donor} → {o.store}
                  <span className="ml-auto text-emerald-700">
                    {euro(o.saving)}
                  </span>
                  {(!store || o.store === store) && (
                    <Link
                      to={
                        "/recherche?" +
                        new URLSearchParams({ store: o.store, part: o.part })
                      }
                    >
                      Demander un transfert →
                    </Link>
                  )}
                </div>
              ))}
            </details>
          );
        })}
      </article>
      {admin && (
        <article>
          <h2>Décisions de transfert · journal récent</h2>
          <p>Parmi les 100 derniers événements administratifs</p>
          {error ||
            (!visible
              ? "Chargement…"
              : !visible.length
                ? "Aucune validation enregistrée dans cette vue."
                : "")}
          {visible?.map((e) => {
            const [q, s] = e.details,
              t = s.transfers[0];
            return (
              <details key={e.id}>
                <summary>
                  #{e.id} · {t.store} → {q.store} · {q.qty} × {t.part} · Validé
                </summary>
                <p>
                  {new Date(e.stamp).toLocaleString("fr-FR")} · {e.actor} ·
                  référence demandée {q.part}
                </p>
                <p>
                  {num(t.spare)} cessibles · sécurité {num(t.safety)} ·{" "}
                  {euro(t.fee)} · {t.days} j · économie {euro(t.saving)}
                </p>
              </details>
            );
          })}
        </article>
      )}
    </>
  );
}
