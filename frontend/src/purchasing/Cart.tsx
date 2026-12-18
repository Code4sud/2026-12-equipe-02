import { useState, useRef, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Confirmation, api, euro, num, type Query } from "../api";
import { reloadActivity } from "../flow";
import {
  date,
  total,
  saving,
  type Doc,
  type Draft,
  type Line,
} from "./documents";

function Proof({ q }: { q: NonNullable<Line["quote"]> }) {
  const left = q.available! - q.qty!;
  return (
    <div className="proof">
      <strong>
        {q.store} · {q.part} · {q.qty} demandées
      </strong>
      <p>
        Stock physique {q.physical} · Réservé {q.reserved} · Disponible{" "}
        {q.available}
      </p>
      <p>
        {q.safety == null ? (
          "Stock de sécurité inconnu · Transférable recommandé " + q.spare
        ) : (
          <>
            Stock de sécurité {num(q.safety)} · Transférable recommandé{" "}
            {q.spare}
          </>
        )}
      </p>
      <b>
        {q.safety != null && <>Dépassement de {q.qty! - q.spare!} · </>}Reste
        disponible {left}
      </b>
      <p>
        {left < 0
          ? "Disponible insuffisant"
          : left === 0
            ? "Rupture après transfert"
            : q.safety == null
              ? "Risque de rupture à évaluer par le donneur"
              : left < q.safety
                ? "Risque de rupture accru"
                : "Seuil respecté"}
      </p>
    </div>
  );
}
function useConfirmation() {
  const [prompt, ask] = useState<{
    error: Confirmation;
    retry: (token: string) => void;
  }>();
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (prompt) dialog.current?.showModal();
  }, [prompt]);
  return {
    ask,
    warning: prompt && (
      <dialog className="review" ref={dialog} onClose={() => ask(undefined)}>
        <h2>Demande de transfert exceptionnelle</h2>
        <p>
          {prompt.error.preview.safety == null ? (
            "Les données ne permettent pas de calculer le stock de sécurité. Le donneur devra vérifier le risque et justifier son accord."
          ) : (
            <>
              La quantité demandée dépasse le stock transférable recommandé de
              ce magasin. Ce transfert pourrait réduire son stock en dessous du
              seuil de sécurité et augmenter son risque de rupture. Vous pouvez
              néanmoins transmettre une demande exceptionnelle, qui devra être
              examinée et validée par le magasin concerné.
            </>
          )}
        </p>
        <Proof q={prompt.error.preview} />
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="secondary"
            onClick={() => dialog.current?.close()}
          >
            Annuler
          </button>
          <button
            type="button"
            onClick={() => {
              ask(undefined);
              prompt.retry(prompt.error.token);
            }}
          >
            Confirmer et ajouter au panier
          </button>
        </div>
      </dialog>
    ),
  };
}
export function AddButton({
  label,
  query,
  revision,
  partner,
  kind,
  part,
  onAdded,
}: {
  onAdded?: () => void;
  label?: string;
  query: Query;
  revision: string;
  partner: string;
  kind: Draft["kind"];
  part: string;
}) {
  const [busy, set] = useState(false),
    [notice, show] = useState("");
  const { ask, warning } = useConfirmation();
  async function add(confirmation = "") {
    set(true);
    show("");
    try {
      await api("drafts", {
        confirmation,
        request: { ...query, revision },
        partner,
        kind,
        part,
      });
      reloadActivity();
      show("ok");
      onAdded?.();
    } catch (e) {
      if (e instanceof Confirmation) ask({ error: e, retry: add });
      else show(String(e));
    } finally {
      set(false);
    }
  }
  return (
    <div className="flex items-center flex-wrap gap-2 mt-2">
      {warning}
      <button type="button" disabled={busy} onClick={() => add()}>
        {busy
          ? "Ajout…"
          : label
            ? label
            : kind === "order"
              ? "Ajouter à la commande"
              : "Demander un transfert"}
      </button>
      {notice === "ok" ? (
        <Link role="status" to={"/panier?kind=" + kind}>
          Ajouté · Voir le panier →
        </Link>
      ) : (
        notice && <span role="alert">{notice}</span>
      )}
    </div>
  );
}
export function Download({
  label,
  doc,
  disabled = false,
}: {
  doc: Doc;
  label?: string;
  disabled?: boolean;
}) {
  const [busy, set] = useState(false);
  return (
    <button
      type="button"
      className="secondary"
      disabled={disabled || busy}
      onClick={async () => {
        set(true);
        try {
          (await import("./pdf")).download(doc);
        } catch {
          alert("Téléchargement impossible. Réessayez.");
        } finally {
          set(false);
        }
      }}
    >
      {busy
        ? "Création du PDF…"
        : label
          ? label
          : doc.status
            ? "Télécharger le PDF"
            : "Télécharger le récapitulatif PDF"}
    </button>
  );
}
export function Summary({
  doc: d,
  edit,
  busy,
}: {
  doc: Doc;
  edit?: (x: Line, qty: number) => void;
  busy?: boolean;
}) {
  const [stock, availability] = useState<
    Record<string, { available: number; safety: number; spare: number }>
  >({});
  useEffect(() => {
    if (!edit || d.status || d.kind !== "transfer") return;
    let active = true;
    api<{
      options: {
        part: string;
        available: number;
        safety: number;
        spare: number;
      }[][];
    }>("transfers/availability", {
      store: d.store,
      donor: d.partner,
      pieces: d.lines.map((x) => x.request),
    })
      .then((v) => {
        if (active)
          availability(
            Object.fromEntries(v.options.flat().map((x) => [x.part, x])),
          );
      })
      .catch(() => {
        if (active) availability({});
      });
    return () => {
      active = false;
    };
  }, [d, !!edit]);
  const order = d.kind === "order",
    q = d.lines[0].quote;
  return (
    <section className="recap">
      <p>
        <b>
          {d.partner} → {d.store}
        </b>{" "}
        · {d.owner} · {date(d.stamp)} {d.review && " · Traité par " + d.review}
      </p>
      {!order && (
        <p>
          {d.info.priority || "Normale"} ·{" "}
          {d.info.reason || "Motif non renseigné"}{" "}
          {d.info.desired && " · Souhaité le " + d.info.desired}
        </p>
      )}
      <div className="overflow-auto">
        <table>
          <thead>
            <tr>
              {[
                "Référence · Désignation",
                "Besoin",
                ...(order
                  ? [
                      "Minimum",
                      "Qté retenue",
                      "Disponibilité",
                      "PU HT",
                      "Sous-total HT",
                    ]
                  : ["Stock donneur au contrôle"]),
                "Délai",
                ...(edit ? ["Actions"] : []),
              ].map((h) => (
                <th key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {d.lines.map((x) => {
              const a = x.offer,
                r = x.quote ? { ...x.quote, ...stock[x.part] } : undefined;
              return (
                <tr key={x.part + "-" + x.request.qty}>
                  <td>
                    <b>{x.part}</b> · {x.label || "—"}
                    {x.quote?.exceptional && (
                      <>
                        <span className="exception">
                          Demande exceptionnelle
                        </span>
                        <details open={!!d.status}>
                          <summary>Stock et risque de rupture</summary>
                          <Proof q={x.quote} />
                        </details>
                      </>
                    )}
                    <small>
                      Demandé · {x.request.part} {x.request.vehicle} ·{" "}
                      {x.choice} {x.day}
                    </small>
                  </td>
                  <td>
                    {edit ? (
                      <input
                        aria-label={"Quantité " + x.part}
                        type="number"
                        min={1}
                        max={100000}
                        disabled={busy}
                        defaultValue={x.request.qty}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            e.currentTarget.blur();
                          }
                        }}
                        onBlur={(e) => {
                          const n = e.target.valueAsNumber;
                          if (
                            e.target.validity.valid &&
                            n > 0 &&
                            n !== x.request.qty
                          )
                            edit(x, n);
                          e.target.value = String(x.request.qty);
                        }}
                      />
                    ) : (
                      x.request.qty
                    )}
                  </td>
                  {a && (
                    <>
                      <td>{a.minimum}</td>
                      <td>{a.count}</td>
                      <td>
                        {(
                          {
                            EN_STOCK: "En stock",
                            STOCK_FAIBLE: "Stock faible",
                            SUR_COMMANDE: "Sur commande",
                          } as Record<string, string>
                        )[a.status] || a.status}
                      </td>
                      <td>{euro(a.price)}</td>
                      <td>
                        <b>{euro(a.total)}</b>
                      </td>
                    </>
                  )}
                  {r && (
                    <td>
                      {r.available == null ? (
                        "Seuil de sécurité contrôlé par le donneur"
                      ) : (
                        <>
                          {r.available} disponibles · sécurité {num(r.safety)} ·{" "}
                          {r.safety == null
                            ? "surplus non calculable"
                            : r.spare + " cessibles"}
                          <small>
                            Après transfert · {r.available - x.request.qty} ·{" "}
                            {r.safety == null
                              ? "Sécurité inconnue"
                              : r.available - x.request.qty < r.safety
                                ? "Risque de rupture"
                                : "Seuil respecté"}
                          </small>
                        </>
                      )}
                    </td>
                  )}
                  <td>{(a || r)?.days} j</td>
                  {edit && (
                    <td>
                      <button
                        type="button"
                        className="secondary"
                        disabled={busy}
                        onClick={() => edit(x, 0)}
                      >
                        Supprimer
                      </button>
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="verdict">
        {d.lines.length} réf. ·{" "}
        {order ? (
          <>
            <b>Total HT · {euro(total(d))}</b> · Frais non communiqués
          </>
        ) : (
          <>
            Transport estimé · {euro(q?.fee ?? null)} · Économie potentielle ·{" "}
            {euro(saving(d))}
          </>
        )}
      </p>
      {d.info.note && <p>Remarque · {d.info.note}</p>}
    </section>
  );
}
function Basket({ draft }: { draft: Draft }) {
  const [local, set] = useState(draft),
    [info, update] = useState(draft.info),
    [busy, wait] = useState(false),
    [message, show] = useState(""),
    [old, compare] = useState<Doc>();
  const d = local,
    order = d.kind === "order",
    modal = useRef<HTMLDialogElement>(null),
    navigate = useNavigate();
  const { ask, warning } = useConfirmation();
  const exceptions = d.lines.filter((x) => x.quote?.exceptional);
  const dirty = JSON.stringify(info) !== JSON.stringify(d.info);
  async function save(change: object = {}, review = false) {
    wait(true);
    show("");
    try {
      const next = await api<Draft | null>("drafts/" + d.id, {
        version: d.version,
        ...info,
        ...change,
      });
      reloadActivity();
      if (next) {
        if ("qty" in change && change.qty) {
          const updated = next.lines.find(
            (x) => x.part === ("part" in change ? change.part : null),
          );
          const original = d.lines.find((x) => x.part === updated?.part);
          const a = updated?.offer,
            b = original?.offer;
          if (
            a &&
            b &&
            (a.price !== b.price ||
              a.minimum !== b.minimum ||
              a.days !== b.days ||
              a.status !== b.status)
          ) {
            compare(d);
            modal.current?.showModal();
          }
        }
        set(next);
        update(next.info);
        show("Brouillon enregistré");
        if (review) modal.current?.showModal();
      }
    } catch (e) {
      if (e instanceof Confirmation)
        ask({
          error: e,
          retry: (confirmation) => save({ ...change, confirmation }, review),
        });
      else show(String(e));
      reloadActivity();
    } finally {
      wait(false);
    }
  }
  async function send() {
    wait(true);
    show("");
    try {
      const result = await api<{ id: number; changed?: Draft }>(
        "drafts/" + d.id + "/submit",
        { version: d.version, exceptional: !!exceptions.length },
      );
      reloadActivity();
      if (result.changed) {
        compare(d);
        set(result.changed);
        show(
          "Conditions modifiées. Comparez les deux versions avant de confirmer à nouveau.",
        );
        return;
      }
      navigate(
        order ? "/commandes?id=" + result.id : "/reception?id=" + result.id,
        { state: order ? null : { sent: d.partner } },
      );
    } catch (e) {
      show(String(e));
      reloadActivity();
    } finally {
      wait(false);
    }
  }
  return (
    <article>
      {warning}
      {draft.version > d.version && (
        <p role="alert">
          Brouillon modifié ailleurs.{" "}
          <button
            onClick={() => {
              modal.current?.close();
              set(draft);
              update(draft.info);
              show("");
              compare(undefined);
            }}
          >
            Charger la dernière version
          </button>
        </p>
      )}
      <span className="badge float-right">Brouillon B{d.id}</span>
      <h2>
        {order ? "Commande" : "Transfert"} · {d.partner}
      </h2>
      <Summary
        doc={d}
        busy={busy}
        edit={(x, qty) => save({ part: x.part, qty })}
      />
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save({}, true);
        }}
      >
        <fieldset className="filters" disabled={busy}>
          {!order && (
            <>
              <label>
                Priorité
                <select
                  value={info.priority || "Normale"}
                  onChange={(e) =>
                    update({ ...info, priority: e.target.value })
                  }
                >
                  <option>Normale</option>
                  <option>Haute</option>
                  <option>Urgente</option>
                </select>
              </label>
              <label>
                Date souhaitée
                <input
                  type="date"
                  value={info.desired || ""}
                  onChange={(e) =>
                    update({ ...info, desired: e.target.value || null })
                  }
                />
              </label>
              <label>
                Motif de la demande *
                <input
                  required
                  maxLength={500}
                  value={info.reason || ""}
                  onChange={(e) => update({ ...info, reason: e.target.value })}
                />
              </label>
            </>
          )}
          <label>
            {order ? "Remarque" : "Commentaire"}
            <input
              maxLength={500}
              value={info.note || ""}
              onChange={(e) => update({ ...info, note: e.target.value })}
            />
          </label>
        </fieldset>
        <div className="flex flex-wrap gap-2 mt-4">
          <button disabled={busy}>Vérifier le récapitulatif</button>
          <button
            type="button"
            disabled={busy}
            className="secondary"
            onClick={() => save()}
          >
            Enregistrer le brouillon
          </button>
          <Download doc={d} disabled={busy || dirty} />
        </div>
        <p role="status">
          {busy
            ? "Enregistrement…"
            : message.startsWith("Error")
              ? message
              : dirty
                ? "Modifications à enregistrer"
                : message}
        </p>
      </form>
      <dialog className="review" ref={modal}>
        <h2>
          {order ? "Commande" : "Demande de transfert"} · B{d.id}
        </h2>
        {message && message !== "Brouillon enregistré" && (
          <p role="alert">{message}</p>
        )}
        {old && (
          <>
            <h3>Anciennes conditions</h3>
            <Summary doc={old} />
            <h3>Nouvelles conditions</h3>
          </>
        )}
        {!!exceptions.length && (
          <>
            <p className="exception">
              Cette demande contient des articles au-delà du surplus recommandé
              ou dont le seuil est inconnu. Le magasin destinataire devra
              examiner et autoriser explicitement ces exceptions.
            </p>
            {exceptions.map((x) => (
              <Proof key={x.part} q={x.quote!} />
            ))}
          </>
        )}
        <Summary doc={d} />
        <p>
          Numéro définitif attribué à l’envoi.{" "}
          {order
            ? "Validation interne uniquement, aucun achat externe."
            : "Réservation uniquement après acceptation."}
        </p>
        <div className="flex gap-2 flex-wrap">
          <button disabled={busy} onClick={send}>
            {busy
              ? "Contrôle…"
              : order
                ? "Soumettre pour validation"
                : "Envoyer la demande au magasin"}
          </button>
          <button
            disabled={busy}
            className="secondary"
            onClick={() => {
              compare(undefined);
              modal.current?.close();
            }}
          >
            {order ? "Modifier la commande" : "Annuler"}
          </button>
          <Download doc={d} />
        </div>
      </dialog>
    </article>
  );
}
export function Cart({ drafts }: { drafts?: Draft[] }) {
  const [choice, pick] = useState(
    new URLSearchParams(location.search).get("kind"),
  );
  const kind =
    choice === "order" || choice === "transfer"
      ? choice
      : drafts?.some((d) => d.kind === "transfer")
        ? "transfer"
        : "order";
  const selected = drafts?.filter((d) => d.kind === kind);
  return (
    <>
      <div className="flex flex-wrap gap-2">
        {["transfer", "order"].map((k) => (
          <button
            key={k}
            className={kind === k ? "" : "secondary"}
            onClick={() => pick(k)}
          >
            {k === "order" ? "Panier fournisseur" : "Panier intermagasins"} ·{" "}
            {drafts
              ?.filter((d) => d.kind === k)
              .reduce((n, d) => n + d.lines.length, 0) || 0}
          </button>
        ))}
      </div>
      <article>
        <Link to="/inventaire">← Continuer mes achats</Link>
        <p>
          Un brouillon par partenaire et par magasin destinataire. Les quantités
          sont enregistrées à la sortie du champ.
        </p>
        {!selected
          ? "Chargement…"
          : !selected.length
            ? "Votre panier est vide."
            : null}
      </article>
      {selected?.map((d) => (
        <Basket key={d.id} draft={d} />
      ))}
    </>
  );
}
