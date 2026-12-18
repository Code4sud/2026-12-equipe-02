import { AddButton } from "./purchasing/Cart";
import { RequestButton } from "./transfers/TransferDesk";
import { Donors, donorStock } from "./stock/Guide";
import { PurchaseButton } from "./purchasing/Purchasing";
import { Link } from "react-router-dom";
import { useState, useRef, useEffect } from "react";
import { api, Inventory, Query, Solution, Row, euro, num } from "./api";
import { Forecast } from "./Views";
export type Message = {
  question: string;
  query: Query;
  intent?: string;
  status?: string;
  solution?: Solution;
  network?: Awaited<ReturnType<typeof donorStock>>;
  rows?: Row[];
};
export function Result({
  message: m,
  allow,
  selectedStore,
}: {
  message: Message;
  allow: boolean;
  selectedStore?: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const visibleRows = m.rows?.filter(
    (r) =>
      !selectedStore ||
      !["dormants", "alertes"].includes(m.intent || "") ||
      r.store === selectedStore,
  );
  const s = m.solution;
  const [notice, set] = useState("");
  return (
    <article>
      <h2>
        {m.question} ·{" "}
        {m.intent === "alertes" ? (
          <>{visibleRows?.length ?? 0} ligne(s) concernée(s)</>
        ) : (
          <>
            {m.query.store} / {m.query.part} × {m.query.qty}
          </>
        )}
      </h2>
      <p>{m.status}</p>
      {s ? (
        <>
          <h2 className="verdict">
            {s.choice} · {s.day}
          </h2>
          <p>
            Références compatibles selon le référentiel des équivalences :{" "}
            {s.parts.join(", ") || "aucune"}
          </p>
          {m.intent && (
            <p>
              Stocks disponibles ·{" "}
              {s.locations
                .map((l) => l.store + " / " + l.part + " × " + l.available)
                .join(", ") || "aucun dans votre périmètre"}
            </p>
          )}
          <h3>01 · Stock local</h3>
          {s.local.map((r) => (
            <p key={r.part}>
              {r.part} · {r.available} disponibles ·{" "}
              {r.sufficient ? "Suffisant" : "Insuffisant"}
            </p>
          ))}
          {!s.local.length && "Aucun stock compatible"}
          <h3>02 · Autres magasins</h3>
          {m.network ? (
            <Donors solution={s} query={m.query} network={m.network} />
          ) : (
            <>
              {s.transfers.map((r) => (
                <div className="offer" key={r.part + r.store}>
                  <b>
                    {r.store} · {r.part}
                  </b>{" "}
                  {r.spare != null && (
                    <>
                      {" "}
                      · {r.available} − ({num(r.rate)} × {r.lead} j × 1,5) →{" "}
                      {r.spare} cessibles
                    </>
                  )}{" "}
                  · {euro(r.fee)} / {r.days} j ·{" "}
                  <b className="text-teal-700">
                    Achat évité net {euro(r.saving)}
                  </b>
                  {s.revision && s.choice === "Transfert" && (
                    <>
                      {" "}
                      <AddButton
                        query={m.query}
                        revision={s.revision}
                        partner={r.store}
                        part={r.part}
                        kind="transfer"
                      />
                      <details>
                        <summary>Demande rapide · une seule ligne</summary>
                        <RequestButton
                          option={r}
                          query={m.query}
                          solution={s}
                        />
                      </details>
                    </>
                  )}
                </div>
              ))}
              {!s.transfers.length &&
                "Aucun donneur couvrant la demande avec sécurité connue."}
            </>
          )}
          <h3>03 · Offres fournisseurs</h3>
          <p>
            Prix · 60 × coût minimal / coût HT. Délai · 30 × (1 + délai minimal)
            / (1 + délai). Disponibilité · 10 en stock, 5 si faible, 0 sur
            commande. Quantité à confirmer auprès du fournisseur.
          </p>
          {s.suppliers.map((o, index) => (
            <div key={o.supplier + o.part} className="py-3 border-t">
              <b>
                #{index + 1} {o.supplier} · {o.part} · {euro(o.total)} HT
              </b>{" "}
              ({o.count} × {euro(o.price)}, minimum {o.minimum}) · {o.days} j ·{" "}
              {o.status
                .replace("STOCK_FAIBLE", "Stock faible")
                .replace("EN_STOCK", "En stock")
                .replace("SUR_COMMANDE", "Sur commande")}
              <br />
              {num(o.pricePoints)} + {num(o.delayPoints)} +{" "}
              {o.availabilityPoints} = <b>{num(o.score)} / 100</b>
              {s.revision && (
                <>
                  {" "}
                  <AddButton
                    query={m.query}
                    revision={s.revision}
                    partner={o.supplier}
                    part={o.part}
                    kind="order"
                  />
                  <details>
                    <summary>Demande rapide · une seule ligne</summary>
                    <PurchaseButton offer={o} query={m.query} solution={s} />
                  </details>
                </>
              )}
            </div>
          ))}
          {!s.suppliers.length && "Aucune offre disponible"}
          {allow && s.choice === "Transfert" && (
            <>
              <button
                disabled={!!notice}
                onClick={() => dialog.current?.showModal()}
              >
                Avis central sur la première proposition
              </button>
              <dialog ref={dialog} aria-label="Validation du transfert">
                <h2>Journaliser un avis sans transfert ?</h2>
                <p>
                  {s.transfers[0].store} → {m.query.store} · {m.query.qty} ×{" "}
                  {s.transfers[0].part}
                </p>
                <p>
                  Disponible avant transfert · {s.transfers[0].available} ·
                  après transfert estimé ·{" "}
                  {Number(s.transfers[0].available) - m.query.qty}
                </p>
                <p>
                  Sécurité · {num(s.transfers[0].safety)} · quantité cessible ·{" "}
                  {num(s.transfers[0].spare)}
                </p>
                <p>
                  Expédition · {euro(s.transfers[0].fee)} ·{" "}
                  {s.transfers[0].days} j · économie ·{" "}
                  {euro(s.transfers[0].saving)}
                </p>
                <p className="verdict">
                  Seule la décision sera enregistrée. Aucun stock ne sera
                  réservé ni déplacé.
                </p>
                <button
                  className="secondary"
                  onClick={() => dialog.current?.close()}
                >
                  Annuler
                </button>
                <button
                  onClick={async (e) => {
                    const btn = e.currentTarget;
                    btn.disabled = true;
                    try {
                      set(
                        await api<string>("approve", {
                          ...m.query,
                          revision: s.revision,
                        }),
                      );
                      window.dispatchEvent(new Event("orders-updated"));
                      dialog.current?.close();
                    } catch (err) {
                      alert(err);
                      btn.disabled = false;
                    }
                  }}
                >
                  Confirmer la validation
                </button>
              </dialog>
            </>
          )}
          {notice}
        </>
      ) : visibleRows?.length ? (
        visibleRows.map((r) => (
          <div key={r.part + r.store}>
            {m.intent === "prévisions" ? (
              <Forecast row={r} />
            ) : (
              <p>
                <b>
                  {r.part} · {r.label} · {r.store}
                </b>{" "}
                · {r.status} · {r.day} · {r.physical} − {r.reserved} ={" "}
                {r.available} ·{" "}
                {m.intent === "dormants" ? (
                  <>
                    sans sortie observée depuis {r.gap} j · {r.available} ×{" "}
                    {euro(r.price)} = {euro(r.locked)} · vers{" "}
                    {r.targets.join(", ") || "aucun site identifié"}
                  </>
                ) : (
                  <>
                    Couverture {num(r.cover)} j · délai {num(r.lead)} j · seuil{" "}
                    {r.minimum} ·{" "}
                    {r.alerts
                      .map((a) => a.reason + " → " + a.action)
                      .join(", ")}
                  </>
                )}
              </p>
            )}
          </div>
        ))
      ) : m.intent === "alertes" ? (
        "Aucune alerte correspondant à cette demande."
      ) : (
        "Aucun résultat ou question non reconnue."
      )}
      <details>
        <summary>Sources et calculs</summary>
        <footer>
          Sources · stocks, mouvements, équivalences, magasins et catalogue
          fournisseurs. Disponible = physique − réservé. Économie = achat classé
          premier − expédition.
        </footer>
      </details>
    </article>
  );
}
export function Search({ data, chat }: { data: Inventory; chat: boolean }) {
  const params = new URLSearchParams(location.search);
  const [messages, show] = useState<Message[]>([]),
    [busy, wait] = useState(false),
    [question, ask] = useState(""),
    [error, set] = useState("");
  const [vehicle, filterVehicle] = useState(params.get("vehicle") || "");
  const compatible = new Set(
    data.links
      .filter((l) => l.vehicles.split(/[|,; ]/).includes(vehicle))
      .map((l) => l.part),
  );
  const [part, choose] = useState(params.get("part") || data.catalog[0][0]);
  const form = useRef<HTMLFormElement>(null);
  const generation = useRef(0);
  useEffect(() => {
    if (!chat && params.has("part")) form.current?.requestSubmit();
  }, []);
  return (
    <>
      <article className={chat ? "assistant-panel" : "request-panel"}>
        {chat && (
          <>
            <h2>Posez votre question</h2>
            <p>
              Assistant Oreus · Les chiffres sont calculés à partir des données
              du stock.
            </p>
          </>
        )}
        {!chat && (
          <>
            <Link className="float-right" to="/vehicules">
              Liste par véhicule →
            </Link>
            <h2>Comparer les solutions</h2>
            <p>
              Choisissez une quantité et comparez les offres. Ajoutez les pièces
              au panier intermagasins au niveau 2 ou choisissez un fournisseur
              au niveau 3.
            </p>
          </>
        )}
        <form
          ref={form}
          onChange={() => {
            if (!chat) {
              generation.current++;
              show([]);
              wait(false);
            }
          }}
          onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            const ticket = ++generation.current;
            const query = {
              part: part.split(" · ")[0],
              store: String(f.get("store")),
              vehicle: String(f.get("vehicle")),
              qty: Number(f.get("qty")),
            };
            wait(true);
            set("");
            try {
              const matches = data.catalog.filter(
                ([, label]) =>
                  label.toLowerCase() === query.part.trim().toLowerCase(),
              );
              if (
                !chat &&
                matches.length === 1 &&
                !data.catalog.some(([part]) => part === query.part)
              )
                query.part = matches[0][0];
              const result = chat
                ? await api<Message>("assistant", { ...query, question })
                : await Promise.all([
                    api<Solution>("search", query),
                    donorStock(query),
                  ]).then(([solution, network]) => ({ solution, network }));
              if (ticket !== generation.current) return;
              show([
                { question: chat ? question : "Demande", query, ...result },
                ...(chat ? messages : []),
              ]);
            } catch (e) {
              if (ticket === generation.current) set(String(e));
            } finally {
              if (ticket === generation.current) wait(false);
            }
          }}
        >
          <div className="flex flex-wrap gap-3 items-end">
            <label>
              Magasin
              <select
                name="store"
                defaultValue={
                  data.stores.find((s) => s === params.get("store")) ||
                  data.stores[0]
                }
              >
                {data.stores.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
            <label>
              Référence ou désignation
              <input
                required
                list="parts"
                value={part}
                onChange={(e) => choose(e.target.value)}
              />
            </label>
            <datalist id="parts">
              {data.catalog
                .filter(([p]) => !vehicle || compatible.has(p))
                .map(([p, l]) => (
                  <option key={p + l} value={p + " · " + l} />
                ))}
            </datalist>
            <label>
              Quantité
              <input
                className="w-24"
                required
                type="number"
                min="1"
                defaultValue={params.get("qty") || "1"}
                name="qty"
              />
            </label>
            <label>
              Véhicule facultatif
              <input
                name="vehicle"
                value={vehicle}
                list="vehicles"
                onChange={(e) => filterVehicle(e.target.value)}
              />
            </label>
            <datalist id="vehicles">
              {[
                ...new Set(
                  data.links.flatMap((l) => l.vehicles.split(/[|,; ]/)),
                ),
              ].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </datalist>
            {vehicle && (
              <div className="w-full">
                <Link
                  to={
                    "/vehicules?" +
                    new URLSearchParams({
                      vehicle,
                      store: params.get("store") || data.stores[0],
                    })
                  }
                >
                  Afficher les {compatible.size} pièces et leur disponibilité →
                </Link>
                <div className="max-h-28 overflow-auto">
                  {Array.from(compatible)

                    .map((p) => (
                      <button
                        type="button"
                        className="secondary"
                        key={p}
                        onClick={() => {
                          choose(p);
                          if (!chat) {
                            generation.current++;
                            show([]);
                            wait(false);
                          }
                        }}
                      >
                        {p}
                      </button>
                    ))}
                </div>
              </div>
            )}
            {!chat && (
              <button disabled={busy}>{busy ? "Calcul…" : "Comparer"}</button>
            )}
          </div>
          {chat && (
            <>
              <p>
                Une référence, un magasin ou une quantité en pièces dans la
                question remplacent les champs correspondants. Seule la question
                est transmise si Oreus est configuré.
              </p>
              {[
                "Quel fournisseur choisir ?",
                "Quels risques de rupture ?",
                "Quels stocks dorment ?",
                "Consommation à trois mois ?",
              ].map((q) => (
                <button
                  type="button"
                  className="secondary"
                  key={q}
                  onClick={() => ask(q)}
                >
                  {q}
                </button>
              ))}
              <input
                className="w-full my-4"
                aria-label="Votre question"
                placeholder="Posez une question…"
                required
                value={question}
                onChange={(e) => ask(e.target.value)}
              />
              <button disabled={busy}>{busy ? "Recherche…" : "Envoyer"}</button>
            </>
          )}
        </form>
        <p className="text-red-600">{error}</p>
      </article>
      {busy && (
        <div role="status" className="skeleton">
          Consultation des données…
        </div>
      )}
      {chat && messages.length > 0 && (
        <div className="flex items-center justify-between">
          <b>Conversation · {messages.length} question(s)</b>
          <button className="secondary" onClick={() => show([])}>
            Effacer la conversation
          </button>
        </div>
      )}
      {messages.map((m, i) => (
        <Result
          key={messages.length - i}
          message={m}
          selectedStore={data.stores.length === 1 ? data.stores[0] : undefined}
          allow={!chat && !data.user.store}
        />
      ))}
    </>
  );
}
