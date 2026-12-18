import "./inbox.css";
import { useEffect, useState, useMemo, Fragment, type ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  MailOpen,
  RefreshCw,
  SlidersHorizontal,
  ChevronDown,
} from "lucide-react";
import { api, euro } from "./api";
import { type Mail, Transfer, reloadActivity } from "./flow";
import { Ticket, statusOf } from "./transfers/TransferDesk";
import { Order } from "./purchasing/Purchasing";
import {
  date,
  total,
  orderDoc,
  transferDoc,
  count,
} from "./purchasing/documents";
import { Download, Summary } from "./purchasing/Cart";

const tabs = [
  "Tout",
  "Demandes reçues",
  "Demandes envoyées",
  "Commandes fournisseurs",
  "En attente de validation",
  "En attente de livraison",
  "Livraisons à confirmer",
  "Refusées",
  "Terminées",
];
function notice(t: Transfer, state: string, actor: string) {
  const event = t.timeline.find((e) => e.state === state);
  const source = event?.site || t.donor;
  switch (state) {
    case "pending":
      return "Nouvelle demande de transfert provenant de " + t.receiver + ".";
    case "accepted":
      return t.side === "receiver"
        ? "Votre demande de transfert a été acceptée par " +
            source +
            ". Votre matériel est en attente de livraison."
        : "Transfert accepté par " + source + ".";
    case "rejected":
      return (
        (t.side === "receiver"
          ? "Votre demande de transfert a été refusée par "
          : "Demande de transfert refusée par ") +
        source +
        "."
      );
    case "shipped":
      return "Matériel expédié par " + t.donor + ".";
    case "received":
      return "Livraison confirmée par " + t.receiver + ".";
    case "preparing":
      return "Préparation confirmée par " + t.donor + ".";
    case "cancelled":
      return "Demande annulée par " + actor + ".";
    default:
      return "Nouvel échange avec " + actor + ".";
  }
}

export function Inbox({
  catalog,
  items,
  orders,
  mail,
  store,
}: {
  catalog: string[][];
  items?: Transfer[];
  orders?: Order[];
  mail?: Mail;
  store: string;
}) {
  const labels = useMemo(
    () => new Map(catalog.map(([p, l]) => [p, l] as const)),
    [catalog],
  );
  const loc = useLocation();
  const id = new URLSearchParams(loc.search).get("id");
  const [expanded, expand] = useState(id ? "t" + id : ""),
    [filters, toggle] = useState(false);
  const [tab, pick] = useState(0),
    [search, term] = useState(""),
    [site, focus] = useState(""),
    [day, when] = useState(""),
    [status, choose] = useState(""),
    [error, fail] = useState(""),
    [busy, wait] = useState(false),
    [limit, more] = useState(20);
  const ready = !!(mail && items && orders);
  useEffect(() => {
    if (!ready || !id) return;
    const row = document.getElementById("detail-t" + id);
    const target =
      loc.hash === "#discussion"
        ? Array.from(row?.querySelectorAll(".bubble") || []).at(-1) ||
          row?.querySelector(".thread")
        : loc.hash === "#refus"
          ? row?.querySelector("details.refusal")
          : row?.previousElementSibling;
    if (target instanceof HTMLDetailsElement) target.open = true;
    target?.scrollIntoView({ block: "center" });
  }, [ready, id, loc.hash]);
  if (!mail || !items || !orders)
    return <article>Chargement de la boîte de réception…</article>;
  const all = [
    ...items.map((t) => ({
      key: "t" + t.id,
      doc: transferDoc(t),
      t,
      o: undefined,
      sites: [t.donor, t.receiver],
      status: statusOf(t),
    })),
    ...orders
      .filter((o) => !store || o.store === store)
      .map((o) => ({
        key: "o" + o.id,
        doc: orderDoc(o),
        o,
        t: undefined,
        sites: [o.store],
        status: o.state,
      })),
  ];
  const visible = all
    .filter(({ doc, t, o, status: s, sites }) => {
      const active = store || site;
      return (
        (!site || sites.includes(site)) &&
        (!status || status === s) &&
        (!day || doc.stamp.slice(0, 10) === day) &&
        [
          doc.id,
          doc.partner,
          ...doc.lines.flatMap((x) => [
            x.part,
            x.request.part,
            x.label || labels.get(x.part),
          ]),
        ]
          .join(" ")
          .toLowerCase()
          .includes(search.trim().replace(/^#/, "").toLowerCase()) &&
        [
          true,
          t && (!active || active === t.donor),
          t && (!active || active === t.receiver),
          o,
          t?.state === "pending" || o?.state === "En attente",
          t && ["accepted", "preparing", "shipped"].includes(t.state),
          t?.state === "shipped" && t.side === "receiver",
          t?.state === "rejected" || o?.state === "Refusée",
          t?.state === "received" || o?.state === "Validée",
        ][tab]
      );
    })
    .sort(
      (a, b) =>
        Number(b.key === "t" + id) - Number(a.key === "t" + id) ||
        (mail[b.key]?.stamp || "").localeCompare(mail[a.key]?.stamp || ""),
    );
  const unread = all.filter((x) => mail[x.key]?.unread.length);
  const unreadCount = unread.reduce((n, x) => n + mail[x.key].unread.length, 0);
  async function mark(keys: string[]) {
    wait(true);
    fail("");
    try {
      await api("inbox/read", {
        versions: Object.fromEntries(keys.map((k) => [k, mail?.[k]?.version])),
      });
      reloadActivity();
    } catch (e) {
      fail(String(e));
    } finally {
      wait(false);
    }
  }
  return (
    <>
      {loc.state?.sent && (
        <p className="verdict received" role="status">
          Votre demande de transfert a bien été envoyée au magasin{" "}
          {loc.state.sent}.
        </p>
      )}
      <article className="mailGuide">
        <h2>Comment ça marche</h2>
        <ol>
          {[
            "Vous cherchez une pièce. L’outil vérifie votre stock, les autres magasins et les fournisseurs.",
            "Vous confirmez la demande. Le magasin d’origine ou le gestionnaire central la reçoit pour validation.",
            "Vous acceptez ou refusez la demande. À la livraison, le magasin demandeur confirme la réception.",
          ].map((step, i) => (
            <li key={step}>
              <span>{i + 1}</span>
              {step}
            </li>
          ))}
        </ol>
      </article>
      <article className="mailTable">
        <div className="mailTools">
          <button
            onClick={() => toggle(!filters)}
            aria-expanded={filters}
            aria-controls="mailFilters"
          >
            <SlidersHorizontal size={15} />
            {tabs[tab]} · {visible.length}
            <ChevronDown size={14} />
          </button>
          <span>
            {unreadCount === 1
              ? "1 notification non lue"
              : unreadCount + " notifications non lues"}
          </span>
          <button
            disabled={busy || !unread.length}
            onClick={() => mark(unread.map((x) => x.key))}
          >
            <MailOpen size={15} />
            Tout marquer comme lu
          </button>
          <button
            aria-label="Actualiser"
            title="Actualiser"
            onClick={reloadActivity}
          >
            <RefreshCw size={15} />
          </button>
        </div>
        <div id="mailFilters" hidden={!filters}>
          <div className="flex flex-wrap gap-2 my-4">
            {tabs.map((x, i) => (
              <button
                className={tab === i ? "" : "secondary"}
                key={x}
                aria-pressed={tab === i}
                onClick={() => {
                  pick(i);
                  more(20);
                  choose("");
                }}
              >
                {x}
              </button>
            ))}
          </div>
          <div className="filters">
            <label>
              Référence ou numéro
              <input
                type="search"
                value={search}
                onChange={(e) => term(e.target.value)}
              />
            </label>
            <label>
              Magasin
              <select value={site} onChange={(e) => focus(e.target.value)}>
                <option value="">Tous</option>
                {[...new Set(all.flatMap((x) => x.sites))].sort().map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
            <label>
              Statut
              <select value={status} onChange={(e) => choose(e.target.value)}>
                <option value="">Tous</option>
                {[...new Set(all.map((x) => x.status))].map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
            <label>
              Date de demande
              <input type="date" onChange={(e) => when(e.target.value)} />
            </label>
          </div>
        </div>
        {error && <p role="alert">{error}</p>}
        <table className="mailGrid" aria-label="Boîte de réception">
          <thead>
            <tr>
              {[
                "#",
                "Type",
                "Pièce",
                "Qté",
                "Coût",
                "Origine",
                "Statut",
                "Décision",
              ].map((h) => (
                <th key={h} scope="col">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          {visible.slice(0, limit).map(({ key, doc, t, o, status }) => {
            const events = mail[key]?.unread || [],
              open = expanded === key,
              first = doc.lines[0],
              name = first.label || labels.get(first.part);
            const state =
              t?.state ||
              (o?.state === "Validée"
                ? "accepted"
                : o?.state === "Refusée"
                  ? "rejected"
                  : o?.state === "Annulée"
                    ? "cancelled"
                    : "pending");
            const badge = {
              pending: "En attente",
              accepted:
                t?.side === "receiver" ? "En attente de livraison" : "Validée",
              rejected: "Refusée",
              cancelled: "Annulée",
              shipped: "Expédiée",
              received: "Reçue",
              preparing:
                t?.side === "receiver"
                  ? "En attente de livraison"
                  : "En préparation",
            }[state];
            const row = (controls?: ReactNode, details?: ReactNode) => (
              <tbody className={events.length ? "hasUnread" : ""}>
                <tr
                  className="mailLine"
                  onClick={(e) => {
                    if (
                      !(e.target as HTMLElement).closest(
                        "a,button,dialog,input,label,select",
                      )
                    )
                      expand(open ? "" : key);
                  }}
                >
                  <td>#{doc.id}</td>
                  <td>
                    {t ? "Transfert" : "Commande"}
                    {t && (t.quote.exceptional || t.state === "pending") && (
                      <>
                        {t.quote.exceptional && (
                          <span className="exception">
                            Demande exceptionnelle ·{" "}
                            {doc.lines.some(
                              (x) =>
                                x.quote?.exceptional && x.quote.safety == null,
                            )
                              ? "Seuil inconnu"
                              : "Stock de sécurité impacté"}
                          </span>
                        )}
                        <button
                          className="recorded"
                          onClick={() => expand(open ? "" : key)}
                        >
                          {open ? "Masquer les détails" : "Voir les détails"}
                        </button>
                      </>
                    )}
                  </td>
                  <td>
                    <button
                      className="mailPiece"
                      aria-expanded={open}
                      aria-controls={"detail-" + key}
                      onClick={() => expand(open ? "" : key)}
                      title="Voir les détails"
                    >
                      <b>{name || first.part}</b>{" "}
                      {name && name !== first.part && <code>{first.part}</code>}
                      {doc.lines.length > 1 && (
                        <span> + {doc.lines.length - 1} réf.</span>
                      )}{" "}
                      <ChevronDown size={14} />
                    </button>
                  </td>
                  <td data-field="Qté">
                    {doc.lines.reduce((a, x) => a + count(x), 0)} u
                  </td>
                  <td
                    data-field="Coût"
                    title={t ? "Transport estimé" : "Montant HT"}
                  >
                    {euro(t ? t.quote.fee : total(doc))}
                  </td>
                  <td data-field="Origine">
                    <b>{doc.partner}</b>
                  </td>
                  <td title={status}>
                    {state === "received" && (
                      <span className="state received">Validée</span>
                    )}{" "}
                    <span
                      className={
                        "state " + (state === "accepted" ? "received" : state)
                      }
                    >
                      {badge}
                    </span>
                  </td>
                  <td>
                    {controls}
                    {t?.actions.length ? null : o &&
                      o.state === "En attente" ? (
                      <Link to={"/commandes?id=" + o.id}>Voir la commande</Link>
                    ) : (
                      <button
                        className="recorded"
                        onClick={() => {
                          if (!open && state === "rejected") {
                            const refusal =
                              document.querySelector<HTMLDetailsElement>(
                                "#detail-" + key + " .refusal",
                              );
                            if (refusal) refusal.open = true;
                          }
                          expand(open ? "" : key);
                        }}
                      >
                        {state === "received"
                          ? "Réception OK"
                          : state === "rejected"
                            ? "Détails du refus"
                            : state === "pending"
                              ? "Voir les détails"
                              : "Décision enregistrée"}
                      </button>
                    )}
                  </td>
                </tr>
                <tr hidden={!open} id={"detail-" + key} className="mailDetail">
                  <td colSpan={8}>
                    <div className="inbox">
                      <b>
                        {status} · {doc.partner} → {doc.store}
                      </b>
                      <p>
                        {doc.owner} · {date(doc.stamp)} · {doc.lines.length}{" "}
                        réf.{" "}
                        {t &&
                          " · " +
                            (doc.info.priority || "Normale") +
                            " · " +
                            (doc.info.reason || "Motif non renseigné")}
                      </p>
                      {events.map((e, i) => (
                        <p key={i} className="mailEvent">
                          {t
                            ? notice(t, e.state, e.actor)
                            : "Commande · " + e.state + " · " + e.actor}{" "}
                          <small>{date(e.stamp)}</small>
                        </p>
                      ))}
                      {!!events.length && (
                        <button
                          disabled={busy}
                          className="secondary"
                          onClick={() => mark([key])}
                        >
                          Marquer comme lu
                        </button>
                      )}
                      {details || (
                        <>
                          <Summary doc={doc} />
                          <Download doc={doc} />{" "}
                          <Link to={"/commandes?id=" + doc.id}>
                            Ouvrir la commande →
                          </Link>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              </tbody>
            );
            return t ? (
              <Ticket key={key} item={t} opened renderRow={row} />
            ) : (
              <Fragment key={key}>{row()}</Fragment>
            );
          })}
        </table>
        {!visible.length && (
          <p className="p-4">Aucun document pour cette sélection.</p>
        )}
      </article>
      {limit < visible.length && (
        <button onClick={() => more(limit + 20)}>Afficher la suite</button>
      )}
      <p className="mailNote">
        La validation réserve les pièces dans le magasin d’origine. Un refus
        bloque le départ. La confirmation de réception met à jour le stock du
        magasin demandeur.
      </p>
    </>
  );
}
