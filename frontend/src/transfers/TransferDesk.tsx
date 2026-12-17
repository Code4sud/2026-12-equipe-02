import { Thread } from "./Thread";
import { transferDoc } from "../purchasing/documents";
import { Summary, Download } from "../purchasing/Cart";
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api, euro, Inventory, Query, Solution } from "../api";
import { Action, Transfer, reloadActivity, states } from "../flow";

const verbs: Record<Action, string> = {
  accepted: "Accepter la demande",
  preparing: "Confirmer la préparation",
  shipped: "Confirmer l’expédition",
  received: "Confirmer la livraison",
  cancelled: "Annuler la demande",
  rejected: "Refuser la demande",
};
const effects: Record<Action, string> = {
  accepted:
    "La quantité sera réservée chez le donneur après un nouveau contrôle de sécurité.",
  preparing: "Les pièces restent réservées, sans sortie physique.",
  shipped:
    "Confirmez uniquement après le départ des pièces. Le stock du donneur sera débité.",
  received:
    "Confirmez uniquement après contrôle du colis. Les pièces seront ajoutées au stock destinataire.",
  cancelled: "Toute réservation associée sera libérée.",
  rejected: "La demande sera close sans mouvement de stock.",
};

export function RequestButton({
  query,
  solution,
  option,
}: {
  query: Query;
  solution: Solution;
  option: Solution["transfers"][number];
}) {
  const navigate = useNavigate();
  const [busy, set] = useState(false);
  const [error, fail] = useState("");
  const modal = useRef<HTMLDialogElement>(null);
  async function send() {
    set(true);
    fail("");
    try {
      const id = await api<number>("transfers", {
        request: { ...query, revision: solution.revision },
        donor: option.store,
        part: option.part,
      });
      reloadActivity();
      navigate("/reception?id=" + id, { state: { sent: option.store } });
    } catch (e) {
      fail(String(e));
    } finally {
      set(false);
    }
  }
  return (
    <>
      <button
        className="secondary mt-3"
        onClick={() => modal.current?.showModal()}
      >
        Demander un transfert
      </button>
      <dialog ref={modal} aria-label="Demande de transfert">
        <h2>
          {option.store} → {query.store}
        </h2>
        <p>
          {query.qty} × {option.part} pour la référence {query.part} ·{" "}
          {option.days} j · {euro(option.fee)}
        </p>
        <p>
          La demande sera transmise au donneur. Les pièces seront réservées
          après validation.
        </p>
        {error && <p role="alert">{error}</p>}
        <button className="secondary" onClick={() => modal.current?.close()}>
          Retour
        </button>
        <button disabled={busy} onClick={send}>
          Envoyer la demande
        </button>
      </dialog>
    </>
  );
}

export function statusOf(t: Transfer) {
  if (t.state === "pending") return "En attente de validation";
  if (t.state === "rejected") return "Refusée";
  if (t.state === "cancelled") return "Annulée";
  if (t.state === "received")
    return (
      (t.side === "donor"
        ? "Livraison confirmée par " + t.receiver
        : "Livraison confirmée") + " — Transfert terminé"
    );
  if (t.side === "receiver") return "En attente de livraison";
  return t.state === "accepted"
    ? "Acceptée — Transfert à préparer"
    : states[t.state];
}
export function Ticket({
  item: t,
  opened,
  renderRow,
}: {
  item: Transfer;
  opened: boolean;
  renderRow?: (
    actions: React.ReactNode,
    details: React.ReactNode,
  ) => React.ReactElement;
}) {
  const inbox = !!renderRow;
  const [action, choose] = useState<Action>(),
    [version, review] = useState(t.version),
    [busy, wait] = useState(false),
    [error, fail] = useState(""),
    [notice, show] = useState("");
  const [phone, call] = useState(""),
    [email, mail] = useState(""),
    [reason, comment] = useState(""),
    [counts, count] = useState<Record<string, number>>({});
  const [live, inventory] = useState<Inventory>();
  const modal = useRef<HTMLDialogElement>(null);
  const doc = transferDoc(t),
    refusal = t.timeline.find((e) => e.state === "rejected");
  const exceptional = !!t.quote.exceptional && action === "accepted";
  const valid =
    !!reason.trim() &&
    !!(phone.trim() || email.trim()) &&
    (!phone.trim() ||
      /^(?:0[1-9][0-9]{8}|[+][1-9][0-9]{7,14})$/.test(
        phone.replace(/[ .()-]/g, ""),
      )) &&
    (!email.trim() ||
      /^[a-zA-Z0-9_+%-]+(?:[.][a-zA-Z0-9_+%-]+)*@(?:[a-zA-Z0-9](?:[a-zA-Z0-9-]*[a-zA-Z0-9])?[.])+[a-zA-Z]{2,63}$/.test(
        email.trim(),
      ));
  const gap =
    action === "received" &&
    doc.lines.some((x) => counts[x.part] !== x.request.qty);
  const incomplete =
    gap &&
    doc.lines.some(
      (x) => !Number.isInteger(counts[x.part]) || counts[x.part] < 0,
    );
  const checked = live
    ? {
        ...doc,
        lines: doc.lines.map((x) => {
          const r = live.rows.find(
            (r) => r.store === t.donor && r.part === x.part,
          );
          return {
            ...x,
            quote: {
              ...x.quote!,
              physical: r?.physical,
              reserved: r?.reserved,
              available: r?.available ?? 0,
              safety: r?.safety ?? undefined,
              spare: r?.spare ?? 0,
            },
          };
        }),
      }
    : doc;
  const actions = (
    <div className="flex flex-wrap gap-2 mt-3">
      {t.actions.map((a) => (
        <button
          key={a}
          title={verbs[a]}
          className={"decision " + a}
          onClick={() => {
            review(t.version);
            choose(a);
            fail("");
            comment("");
            mail("");
            call("");
            count({});
            inventory(undefined);
            if (a === "accepted")
              api<Inventory>("inventory")
                .then(inventory)
                .catch((e) => fail(String(e)));
            modal.current?.showModal();
          }}
        >
          {t.quote.exceptional && a === "accepted"
            ? "Accepter exceptionnellement"
            : t.quote.exceptional && a === "rejected"
              ? "Refuser la demande"
              : inbox
                ? {
                    accepted: "Valider",
                    rejected: "Refuser",
                    received: "Réception OK",
                    preparing: "Préparer",
                    shipped: "Expédier",
                    cancelled: "Annuler",
                  }[a]
                : verbs[a]}
        </button>
      ))}
    </div>
  );
  const label =
    action === "accepted"
      ? "Confirmer l’acceptation"
      : action === "rejected"
        ? "Confirmer le refus"
        : gap
          ? "Signaler l’écart au magasin"
          : action
            ? verbs[action]
            : "";
  const details = (
    <div className="transferRecord">
      {refusal && (
        <details className="refusal">
          <summary>Détails du refus ▼</summary>
          <div className="fade-in">
            <b>Commentaire du refus</b>
            <p>{refusal.reason}</p>
            <p>
              {refusal.site || t.donor} · {refusal.actor} ·{" "}
              {new Date(refusal.stamp).toLocaleString("fr-FR")}
            </p>
            {refusal.phone && (
              <a href={"tel:" + refusal.phone.replace(/[ .()-]/g, "")}>
                Téléphone professionnel · {refusal.phone}
              </a>
            )}
            {refusal.email && (
              <a href={"mailto:" + refusal.email}>
                Adresse e-mail professionnelle · {refusal.email}
              </a>
            )}
          </div>
        </details>
      )}
      <details className="ticket" open={opened || undefined}>
        <summary>
          {!inbox && (
            <span>
              #{t.id} · {t.donor} → {t.receiver}
            </span>
          )}
          <b>
            {doc.lines.map((x) => x.request.qty + " × " + x.part).join(", ")}
          </b>
          {!inbox && (
            <span
              className={
                "state " +
                (t.side === "receiver" && t.state === "shipped"
                  ? "accepted"
                  : t.state)
              }
            >
              {statusOf(t)}
            </span>
          )}
          {t.state === "shipped" && (
            <span className="state shipped">Matériel expédié</span>
          )}
          {!inbox && (
            <small>
              {doc.info.priority || "Normale"} ·{" "}
              {new Date(doc.stamp).toLocaleString("fr-FR")}
            </small>
          )}
          <span className="detailsLink">Voir les détails</span>
        </summary>
        <Summary doc={doc} />
        <div className="flex flex-wrap gap-2">
          <Download doc={doc} />
          {t.timeline
            .filter((e) => e.state === "accepted" || e.state === "shipped")
            .filter(
              (e) =>
                e.state !== t.state &&
                !(e.state === "accepted" && t.state === "preparing"),
            )
            .map((e) => (
              <Download
                key={e.state}
                label={
                  e.state === "accepted" ? "Bon validé PDF" : "Expédition PDF"
                }
                doc={{
                  ...doc,
                  status: states[e.state],
                  timeline: t.timeline.slice(0, t.timeline.indexOf(e) + 1),
                }}
              />
            ))}
        </div>
        <ol>
          {t.timeline.map((e) => (
            <li key={e.state}>
              <b>
                {e.state === "pending"
                  ? "Demande envoyée · En attente"
                  : states[e.state]}
              </b>{" "}
              · {e.actor} · {e.site} ·{" "}
              {new Date(e.stamp).toLocaleString("fr-FR")}{" "}
              {e.reason && e.state !== "rejected" && " — " + e.reason}
            </li>
          ))}
        </ol>
        {!inbox && actions}
        <Thread item={t} />
      </details>
    </div>
  );
  const controls = (
    <div className="transferControls">
      {inbox && actions}
      <div role="status">{notice}</div>
      <dialog
        className="review"
        ref={modal}
        aria-label="Confirmer une décision"
      >
        {action && (
          <form
            key={action}
            onSubmit={async (e) => {
              e.preventDefault();
              wait(true);
              fail("");
              try {
                if (gap) {
                  const text =
                    "Anomalie de livraison · " +
                    doc.lines
                      .filter((x) => counts[x.part] !== x.request.qty)
                      .map(
                        (x) =>
                          x.part +
                          " reçu " +
                          counts[x.part] +
                          " sur " +
                          x.request.qty,
                      )
                      .join(", ") +
                    " · " +
                    reason;
                  await api("transfers/" + t.id + "/messages", {
                    kind: "reply",
                    text:
                      text.length > 1000
                        ? text.slice(0, 940) +
                          "… (suite à préciser dans le fil)"
                        : text,
                    version,
                  });
                  show(
                    "Écart signalé. Livraison en attente, aucun mouvement enregistré.",
                  );
                } else {
                  await api(
                    "transfers/" + t.id + "/actions?version=" + version,
                    {
                      action,
                      exceptional,
                      reason,
                      phone,
                      email,
                      quantities: action === "received" ? counts : undefined,
                    },
                  );
                  show("Décision enregistrée · " + states[action]);
                }
                modal.current?.close();
                reloadActivity();
              } catch (err) {
                fail(String(err));
                reloadActivity();
              } finally {
                wait(false);
              }
            }}
          >
            <h2>
              {verbs[action]} · #{t.id}
            </h2>
            <p>
              Magasin demandeur · {t.receiver} · Donneur · {t.donor}
            </p>
            {action === "accepted" && !live ? (
              <p>Contrôle des stocks…</p>
            ) : (
              <Summary doc={action === "accepted" ? checked : doc} />
            )}
            <p>{effects[action]}</p>
            {exceptional && (
              <label className="exception">
                <input type="checkbox" required /> Je confirme le dépassement du
                stock de sécurité et le risque de rupture.
              </label>
            )}
            {version !== t.version && (
              <p role="alert">
                Demande mise à jour. Fermez puis vérifiez les lignes.
              </p>
            )}
            {action === "received" && (
              <>
                <h3>Contrôlez chaque quantité reçue</h3>
                <div className="filters">
                  {doc.lines.map((x) => (
                    <label key={x.part}>
                      {x.part} · {x.request.qty} attendues
                      <input
                        aria-label={"Reçu " + x.part}
                        value={
                          Number.isFinite(counts[x.part]) ? counts[x.part] : ""
                        }
                        required
                        type="number"
                        min={0}
                        max={100000}
                        onChange={(e) =>
                          count({ ...counts, [x.part]: e.target.valueAsNumber })
                        }
                      />
                    </label>
                  ))}
                </div>
                {gap && !incomplete && (
                  <p role="alert">
                    Quantités différentes. Signalez l’écart dans le fil. La
                    livraison restera ouverte et le stock inchangé.
                  </p>
                )}
              </>
            )}
            {["shipped", "received"].includes(action) && (
              <p>
                Date de {action === "shipped" ? "l’expédition" : "réception"} ·{" "}
                {new Date().toLocaleDateString("fr-FR")} · Horodatage à la
                confirmation
              </p>
            )}
            <div className="filters">
              <label>
                {action === "rejected"
                  ? "Commentaire du refus"
                  : exceptional
                    ? "Justification obligatoire"
                    : "Commentaire facultatif"}
                <input
                  required={exceptional || action === "rejected"}
                  maxLength={500}
                  value={reason}
                  onChange={(e) => comment(e.target.value)}
                />
              </label>
              {action === "rejected" && (
                <>
                  <label>
                    Numéro de téléphone professionnel
                    <input
                      type="tel"
                      maxLength={32}
                      value={phone}
                      onChange={(e) => call(e.target.value)}
                    />
                  </label>
                  <label>
                    Adresse e-mail professionnelle
                    <input
                      type="email"
                      maxLength={254}
                      value={email}
                      onChange={(e) => mail(e.target.value)}
                    />
                  </label>
                </>
              )}
            </div>
            {action === "rejected" && !valid && (
              <p>
                Indiquez le motif et au moins un contact professionnel valide.
              </p>
            )}
            {error && <p role="alert">{error}</p>}
            <div className="flex gap-2 mt-4">
              <button
                type="button"
                className="secondary"
                onClick={() => modal.current?.close()}
              >
                Annuler
              </button>
              <button
                disabled={
                  busy ||
                  version !== t.version ||
                  (action === "rejected" && !valid) ||
                  (exceptional && !reason.trim()) ||
                  (action === "accepted" && !live) ||
                  incomplete
                }
                className={"decision " + action}
              >
                {busy ? "Enregistrement…" : label}
              </button>
            </div>
          </form>
        )}
      </dialog>
    </div>
  );
  return renderRow ? (
    renderRow(controls, details)
  ) : (
    <>
      {details}
      {controls}
    </>
  );
}
const tabs = [
  "Toutes",
  "Demandes envoyées",
  "Demandes reçues",
  "En attente de réponse",
  "Transferts en cours",
  "Terminés",
  "Demandes refusées",
  "Historique",
  "Demandes acceptées",
];
export function Desk({
  items,
  store,
  sites,
  validation = false,
}: {
  items?: Transfer[];
  store: string;
  sites: string[];
  validation?: boolean;
}) {
  const [tab, select] = useState(0),
    [filter, set] = useState(""),
    [status, state] = useState(""),
    [from, start] = useState(""),
    [to, end] = useState(""),
    [site, focus] = useState(""),
    [limit, more] = useState(20);
  const id = new URLSearchParams(location.search).get("id");
  const selected = store || site;
  const filtered = items?.filter((t) => {
    const day = t.timeline[0].stamp.slice(0, 10);
    const closed = ["received", "rejected", "cancelled"].includes(t.state);
    if (validation) return t.actions.includes("accepted");
    return (
      (!selected || [t.donor, t.receiver].includes(selected)) &&
      (!status || status === t.state) &&
      (!from || day >= from) &&
      (!to || day <= to) &&
      [
        t.part,
        t.request.part,
        String(t.id),
        ...transferDoc(t).lines.flatMap((x) => [x.part, x.request.part]),
      ]
        .join(" ")
        .toLowerCase()
        .includes(filter.toLowerCase()) &&
      [
        true,
        !selected || t.receiver === selected,
        !selected || t.donor === selected,
        t.state === "pending",
        !closed && t.state !== "pending",
        t.state === "received",
        t.state === "rejected",
        closed,
        t.state === "accepted",
      ][tab]
    );
  });
  return (
    <article>
      <div className="flex gap-3 items-center flex-wrap mb-3">
        <h2 className="mr-auto">Demandes intermagasins</h2>
        <Link to="/panier">Brouillons</Link>
        <Link to="/recherche">Demander un transfert</Link>
        <button className="secondary" onClick={reloadActivity}>
          Actualiser
        </button>
      </div>
      {!validation && (
        <>
          <div className="flex flex-wrap gap-2 mb-4">
            {tabs.map((label, i) => (
              <button
                key={label}
                aria-pressed={tab === i}
                className={tab === i ? "" : "secondary"}
                onClick={() => {
                  select(i);
                  more(20);
                  state("");
                }}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="filters">
            {!store && (
              <label>
                Magasin
                <select
                  value={site}
                  onChange={(e) => {
                    focus(e.target.value);
                    if (!e.target.value) select(0);
                  }}
                >
                  <option value="">Tous</option>
                  {sites.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </label>
            )}
            <label>
              Référence ou numéro
              <input
                type="search"
                value={filter}
                onChange={(e) => set(e.target.value)}
              />
            </label>
            <label>
              Statut
              <select
                value={status}
                onChange={(e) => {
                  state(e.target.value);
                  select(0);
                }}
              >
                <option value="">Tous</option>
                {Object.entries(states).map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Demandé depuis
              <input type="date" onChange={(e) => start(e.target.value)} />
            </label>
            <label>
              Jusqu’au
              <input type="date" onChange={(e) => end(e.target.value)} />
            </label>
          </div>
        </>
      )}
      {!filtered ? (
        <p>Chargement…</p>
      ) : !filtered.length ? (
        <p>Aucune demande pour cette sélection.</p>
      ) : (
        filtered
          .slice(0, limit)
          .map((t) => (
            <Ticket key={t.id} item={t} opened={String(t.id) === id} />
          ))
      )}
      {filtered && filtered.length > limit && (
        <button onClick={() => more(limit + 20)}>Afficher la suite</button>
      )}
    </article>
  );
}

type Movement = {
  id: string;
  day: string;
  part: string;
  store: string;
  kind: string;
  qty: number;
};
export function Movements({ store }: { store: string }) {
  const [rows, set] = useState<Movement[]>(),
    [offset, page] = useState(0),
    [part, filter] = useState(""),
    [error, fail] = useState("");
  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      fail("");
      set(undefined);
      api<Movement[]>(
        "movements?" +
          new URLSearchParams({ store, part, offset: String(offset) }),
      )
        .then((v) => {
          if (active) set(v);
        })
        .catch((e) => {
          if (active) fail(String(e));
        });
    }, 250);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [store, offset, part]);
  return (
    <article>
      <label>
        Référence exacte
        <input
          type="search"
          onChange={(e) => {
            filter(e.target.value);
            page(0);
          }}
        />
      </label>
      {error ||
        (!rows ? (
          "Chargement…"
        ) : !rows.length ? (
          "Aucun mouvement."
        ) : (
          <div className="overflow-auto">
            <table>
              <thead>
                <tr>
                  {[
                    "Date",
                    "Magasin",
                    "Référence",
                    "Mouvement",
                    "Quantité",
                    "Identifiant",
                  ].map((k) => (
                    <th key={k}>{k}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.slice(0, 50).map((r) => (
                  <tr key={r.id}>
                    <td>{r.day}</td>
                    <td>{r.store}</td>
                    <td>{r.part}</td>
                    <td>
                      {r.id.endsWith(":shipped")
                        ? "Expédition"
                        : r.id.endsWith(":received")
                          ? "Réception"
                          : r.kind}
                    </td>
                    <td>{r.qty}</td>
                    <td>{r.id}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
      <footer>
        <button disabled={!offset} onClick={() => page(offset - 50)}>
          Précédent
        </button>
        <button
          disabled={rows?.length !== 51}
          onClick={() => page(offset + 50)}
        >
          Suivant
        </button>
      </footer>
    </article>
  );
}
