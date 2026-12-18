import { useState, useMemo, useRef } from "react";
import { api, Inventory, Query, Solution, euro, num } from "../api";
import { AddButton } from "../purchasing/Cart";
import { RequestButton } from "../transfers/TransferDesk";
import { Search, Warehouse, Truck, Factory } from "lucide-react";
import "./guide.css";

type Stock = {
  part: string;
  label: string;
  physical: number;
  reserved: number;
  available: number;
  safety: number | null;
  spare: number;
  days: number;
  fee: number;
  eligible: boolean;
  exceptional?: boolean;
};
type Result = {
  query: Query;
  solution: Solution;
  network: { site: string; rows: Stock[] }[];
};
export type Index = Map<
  string,
  { brands: Set<string>; groups: Set<string>; vehicles: Set<string> }
>;
function Facts({
  r,
}: {
  r: Pick<Stock, "physical" | "available" | "reserved" | "safety">;
}) {
  return (
    <div className="facts">
      {[
        ["Physique", r.physical],
        ["Réservé", r.reserved],
        ["Disponible", r.available],
        ["Sécurité", r.safety],
      ].map(([k, v]) => (
        <div key={k}>
          <small>{k}</small>
          <b>{num(v as number | null)}</b>
        </div>
      ))}
    </div>
  );
}
export function Guide({
  data,
  links,
  initial,
}: {
  data: Inventory;
  links: Index;
  initial?: Query;
}) {
  const [text, search] = useState(initial?.part || ""),
    [vehicle, select] = useState(initial?.vehicle || ""),
    [store, site] = useState(initial?.store || data.stores[0]),
    [qty, count] = useState(initial?.qty || 1),
    [category, filter] = useState(""),
    [brand, make] = useState("");
  const [result, display] = useState<Result>(),
    [busy, wait] = useState(false),
    [error, fail] = useState("");
  const labels = useMemo(
    () => new Map(data.catalog.map(([p, l]) => [p, l] as const)),
    [data],
  );
  const local = useMemo(
    () =>
      new Map(
        data.rows.filter((r) => r.store === store).map((r) => [r.part, r]),
      ),
    [data, store],
  );
  const vehicles = useMemo(
    () =>
      [...new Set([...links.values()].flatMap((x) => [...x.vehicles]))].sort(),
    [links],
  );
  const brands = useMemo(
    () =>
      [...new Set([...links.values()].flatMap((x) => [...x.brands]))].sort(),
    [links],
  );
  const matches = useMemo(() => {
    const term = text.trim().toLowerCase();
    return [...labels].filter(([p, l]) => {
      const info = links.get(p);
      return (
        (!category || local.get(p)?.category === category) &&
        (!brand || info?.brands.has(brand)) &&
        (!vehicle || info?.vehicles.has(vehicle)) &&
        term
          .split(/\s+/)
          .every((w) =>
            [p, l, ...(info?.groups || [])].join(" ").toLowerCase().includes(w),
          )
      );
    });
  }, [text, vehicle, category, brand, local, labels, links]);
  const exact =
    matches.find(([p]) => p.toLowerCase() === text.trim().toLowerCase()) ||
    (matches.length === 1 ? matches[0] : undefined);
  async function run() {
    if (!exact) {
      fail(
        matches.length
          ? "Sélectionnez une référence dans les résultats."
          : "Aucune référence compatible avec ces filtres.",
      );
      return;
    }
    const query = { part: exact[0], store, qty, vehicle };
    wait(true);
    fail("");
    display(undefined);
    try {
      const [solution, network] = await Promise.all([
        api<Solution>("search", query),
        donorStock(query),
      ]);
      display({ query, solution, network });
      if (window.innerWidth <= 860)
        requestAnimationFrame(() =>
          results.current?.scrollIntoView({ block: "start" }),
        );
    } catch (e) {
      fail(String(e));
    } finally {
      wait(false);
    }
  }
  const results = useRef<HTMLDivElement>(null);
  const s = result?.solution,
    q = result?.query,
    top = s?.transfers[0];
  return (
    <div className="guide">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          run();
        }}
        onChange={() => {
          display(undefined);
          fail("");
        }}
      >
        <fieldset disabled={busy}>
          <article>
            <h2>1 · Que recherchez-vous ?</h2>
            <input
              aria-label="Recherche de pièce"
              type="search"
              placeholder="Nom de la pièce ou référence"
              value={text}
              onChange={(e) => search(e.target.value)}
            />
            <div className="criteria">
              <label>
                Catégorie
                <select
                  value={category}
                  onChange={(e) => filter(e.target.value)}
                >
                  <option value="">Auto et moto</option>
                  {[...new Set(data.rows.map((r) => r.category))].map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </label>
              <label>
                Véhicule
                <input
                  list="guideVehicles"
                  placeholder="Identifiant"
                  value={vehicle}
                  onChange={(e) => select(e.target.value)}
                />
                <datalist id="guideVehicles">
                  {vehicles.map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </datalist>
              </label>
              <label>
                Fabricant
                <select value={brand} onChange={(e) => make(e.target.value)}>
                  <option value="">Tous</option>
                  {brands.map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </label>
            </div>
            <small>
              {matches.length} référence(s) · précisez votre recherche pour
              affiner
            </small>
            <div className="hits">
              {matches.slice(0, 40).map(([p, l]) => (
                <button
                  type="button"
                  className="search-hit"
                  aria-pressed={p === exact?.[0]}
                  key={p}
                  onClick={() => {
                    search(p);
                    display(undefined);
                    fail("");
                  }}
                >
                  <b>{l || p}</b>
                  <span>
                    {p} ·{" "}
                    {local.has(p)
                      ? local.get(p)!.available + " disponibles ici"
                      : "Stock local non renseigné"}
                  </span>
                </button>
              ))}
            </div>
            {exact && (
              <small>
                Véhicules ·{" "}
                {[...(links.get(exact[0])?.vehicles || [])].join(", ") || "—"}
                <br />
                Groupes équivalents ·{" "}
                {[...(links.get(exact[0])?.groups || [])].join(", ") || "—"}
              </small>
            )}
          </article>
          <article>
            <h2>2 · Combien en faut-il ?</h2>
            <div className="flex items-center gap-3">
              <button
                type="button"
                className="secondary"
                aria-label="Diminuer"
                disabled={qty <= 1}
                onClick={() => {
                  count(qty - 1);
                  display(undefined);
                }}
              >
                −
              </button>
              <input
                aria-label="Quantité demandée"
                type="number"
                min={1}
                max={100000}
                required
                value={qty || ""}
                onChange={(e) => count(Number(e.target.value))}
              />
              <button
                type="button"
                className="secondary"
                aria-label="Augmenter"
                disabled={qty >= 100000}
                onClick={() => {
                  count(qty + 1);
                  display(undefined);
                }}
              >
                +
              </button>{" "}
              unités
            </div>
          </article>
          <article>
            <h2>3 · Pour quel magasin ?</h2>
            <select
              aria-label="Magasin demandeur"
              value={store}
              disabled={!!data.user.store}
              onChange={(e) => site(e.target.value)}
            >
              {data.stores.map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
            <button className="find">
              <Search size={17} />
              {busy ? "Recherche…" : "Trouver la pièce"}
            </button>
            {error && <p role="alert">{error}</p>}
          </article>
        </fieldset>
      </form>
      <div ref={results} className="results" aria-live="polite">
        {!s || !q ? (
          <article>
            <h2>Les 3 niveaux de recherche</h2>
            {[
              "Votre stock · disponibilité immédiate",
              "Autres magasins · surplus transférables",
              "Fournisseurs · offres classées",
            ].map((x, i) => (
              <div className="step-row" key={x}>
                <b className="step-num">{i + 1}</b>
                {x}
              </div>
            ))}
            <p>
              {busy
                ? "Vérification des stocks et des offres…"
                : "Sélectionnez une pièce puis lancez la recherche pour comparer les solutions."}
            </p>
          </article>
        ) : (
          <>
            <div
              className={
                "verdict fade-in " +
                (s.choice === "Local" || s.choice === "Transfert"
                  ? "good"
                  : s.suppliers.length
                    ? "warn"
                    : "bad")
              }
            >
              <h2>
                {s.choice === "Local"
                  ? "Disponible immédiatement · " + q.store
                  : s.choice === "Transfert"
                    ? "Disponible chez " + top!.store
                    : s.choice}
              </h2>
              {q.qty} × {labels.get(q.part) || q.part} · {q.part} {q.vehicle}
              {s.choice === "Transfert" && (
                <div>
                  {top!.days} j · {euro(top!.fee)} · Économie potentielle{" "}
                  {euro(top!.saving)}
                </div>
              )}
            </div>
            <article>
              <h2>
                <Warehouse />1 · Votre stock {q.store}
              </h2>
              {s.local.map((x) => (
                <div className="choice" key={x.part}>
                  <b>
                    {x.part} · {labels.get(x.part)}{" "}
                    {x.part !== q.part && "· Équivalent"}
                  </b>{" "}
                  <span className={"badge " + (x.sufficient ? "good" : "bad")}>
                    {x.sufficient ? "Disponible immédiatement" : "Insuffisant"}
                  </span>
                  {local.get(x.part) && <Facts r={local.get(x.part)!} />}
                </div>
              ))}
              {!s.local.length && <p>Aucun stock local compatible.</p>}
              <small>Références compatibles · {s.parts.join(", ")}</small>
            </article>
            <article>
              <h2>
                <Truck />2 · Autres magasins
              </h2>
              <Donors query={q} solution={s} network={result.network} />
            </article>
            <article>
              <h2>
                <Factory />3 · Fournisseurs
              </h2>
              {s.suppliers.map((o, i) => (
                <div className="choice" key={o.supplier + o.part}>
                  <b>
                    {i + 1}. {o.supplier} · {o.part}
                  </b>{" "}
                  <span className="badge">{num(o.score)} / 100</span>
                  <p>
                    {o.status.replaceAll("_", " ").toLowerCase()} · {o.days} j ·
                    minimum {o.minimum} · demandé {q.qty}
                  </p>
                  <b>
                    {o.count} × {euro(o.price)} = {euro(o.total)} HT
                  </b>
                  <AddButton
                    label="Ajouter au panier fournisseur"
                    kind="order"
                    partner={o.supplier}
                    part={o.part}
                    query={q}
                    revision={s.revision}
                  />
                </div>
              ))}
              {!s.suppliers.length && "Aucune offre disponible."}
            </article>
          </>
        )}
      </div>
    </div>
  );
}

export async function donorStock(query: Query) {
  const store = query.store;
  const { sites } = await api<{ sites: string[] }>("transfers/availability", {
    store,
  });
  return Promise.all(
    sites.map(async (donor) => ({
      site: donor,
      rows: (
        await api<{ options: Stock[][] }>("transfers/availability", {
          store,
          donor,
          pieces: [query],
        })
      ).options[0],
    })),
  );
}
export function Donors({
  query: q,
  solution: s,
  network,
}: {
  query: Query;
  solution: Solution;
  network: Result["network"];
}) {
  return (
    <>
      {!network.length && <p>Aucun autre magasin actif.</p>}
      {s.choice === "Local" && (
        <p>
          Le stock local suffit. Vous pouvez aussi demander un transfert manuel.
        </p>
      )}
      {network.map((n) => (
        <div key={n.site}>
          <h3>{n.site}</h3>
          {!n.rows.length && <p>Aucun stock compatible renseigné.</p>}
          {n.rows.map((r) => {
            const option = s.transfers.find(
                (o) => o.part === r.part && o.store === n.site,
              ),
              ok = r.eligible && option;
            return (
              <div className="choice" key={r.part}>
                <b>
                  {r.part} · {r.label} {r.part !== q.part && "· Équivalent"}
                </b>
                <Facts r={r} />
                <p>
                  <b>
                    {r.safety == null
                      ? "Surplus non calculable"
                      : r.spare + " transférables"}
                  </b>{" "}
                  · {r.days} j · {euro(r.fee)}{" "}
                  {ok &&
                    " · Reste " +
                      (r.available - q.qty) +
                      " · Économie estimée " +
                      euro(option!.saving)}
                </p>
                {ok && (
                  <small>
                    {option?.rate != null && (
                      <>
                        Sécurité · {num(option.rate)} / j × {option.lead} j ×
                        1,5 ≈ {num(r.safety)}.{" "}
                      </>
                    )}
                    Après transfert, {r.available - q.qty} disponibles, seuil
                    préservé.{" "}
                    {s.suppliers[0] && (
                      <>
                        Achat comparable {s.suppliers[0].supplier} ·{" "}
                        {euro(s.suppliers[0].total)} − port {euro(r.fee)} ={" "}
                        {euro(option.saving)}.
                      </>
                    )}
                  </small>
                )}
                {ok || r.exceptional ? (
                  <>
                    {r.exceptional && (
                      <span className="exception">
                        {r.safety == null
                          ? "Seuil inconnu · validation exceptionnelle"
                          : "Dépassement du stock de sécurité"}
                      </span>
                    )}
                    <AddButton
                      label="Ajouter au panier intermagasins"
                      kind="transfer"
                      partner={n.site}
                      part={r.part}
                      query={q}
                      revision={s.revision}
                    />
                    {ok && s.choice === "Transfert" && (
                      <RequestButton option={option!} query={q} solution={s} />
                    )}
                  </>
                ) : (
                  <>
                    <small>
                      {r.available <= 0
                        ? "Aucune unité disponible après réservations."
                        : r.available < q.qty
                          ? "Quantité supérieure au disponible."
                          : "Transfert non autorisé pour cette référence."}
                    </small>
                    <button disabled className="secondary">
                      Ajouter au panier intermagasins
                    </button>
                  </>
                )}
              </div>
            );
          })}
        </div>
      ))}
    </>
  );
}
export function InventoryAdd({ query }: { query: Query }) {
  const [qty, count] = useState(query.qty),
    [result, set] = useState<Result>(),
    [busy, wait] = useState(false),
    [error, fail] = useState("");
  return (
    <div>
      <label>
        Quantité souhaitée
        <input
          type="number"
          min={1}
          max={100000}
          disabled={busy}
          value={qty || ""}
          onChange={(e) => {
            count(e.target.valueAsNumber);
            set(undefined);
            fail("");
          }}
        />
      </label>
      <button
        className="secondary"
        type="button"
        disabled={busy}
        onClick={async () => {
          if (!Number.isInteger(qty) || qty < 1 || qty > 100000) {
            fail("Choisissez une quantité entière entre 1 et 100 000.");
            return;
          }
          const q = { ...query, qty };
          wait(true);
          fail("");
          set(undefined);
          try {
            const [solution, network] = await Promise.all([
              api<Solution>("search", q),
              donorStock(q),
            ]);
            set({ query: q, solution, network });
          } catch (e) {
            fail(String(e));
          } finally {
            wait(false);
          }
        }}
      >
        {busy ? "Contrôle…" : "Vérifier les disponibilités"}
      </button>
      {result && <Donors {...result} />}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
