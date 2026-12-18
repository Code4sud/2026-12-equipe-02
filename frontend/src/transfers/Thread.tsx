import { useState, useRef } from "react";
import { api } from "../api";
import { Transfer, Exchange, reloadActivity } from "../flow";
import { transferDoc, date } from "../purchasing/documents";
const labels = {
  reply: "Réponse",
  question: "Demande de précisions",
  offer: "Alternative proposée",
  confirm: "Alternative confirmée",
  decline: "Alternative refusée",
};
export function Thread({ item: t }: { item: Transfer }) {
  const [kind, choose] = useState<Exchange["kind"]>("reply"),
    [busy, wait] = useState(false),
    [error, fail] = useState(""),
    [text, write] = useState("");
  const input = useRef<HTMLTextAreaElement>(null);
  const canWrite =
    t.side !== "central" &&
    ["pending", "accepted", "preparing", "shipped"].includes(t.state);
  const offer = t.proposal;
  async function send(action: Exchange["kind"], extra: object = {}) {
    wait(true);
    fail("");
    try {
      await api("transfers/" + t.id + "/messages", {
        kind: action,
        version: t.version,
        ...extra,
      });
      choose("reply");
      write("");
    } catch (e) {
      fail(String(e));
    } finally {
      wait(false);
      reloadActivity();
    }
  }
  return (
    <div className="thread">
      <h3>Discussion · {t.messages.length} échange(s)</h3>
      {t.messages.map((m) => (
        <div
          key={m.stamp}
          className={"bubble " + (m.site === t.donor ? "fromDonor" : "")}
        >
          <small>
            {m.site} · {m.actor} · {date(m.stamp)}
          </small>
          <b>
            {labels[m.kind]}{" "}
            {m.part && " · " + m.part + " · " + m.previous + " → " + m.qty}
          </b>
          {m.reason}
        </div>
      ))}
      {offer && (
        <div className="verdict">
          En attente du demandeur · {offer.qty} × {offer.part}
          {offer.exceptional && (
            <span className="exception">
              Demande exceptionnelle · Cette quantité peut affecter le stock de
              sécurité du magasin fournisseur.
            </span>
          )}
          {t.side === "receiver" && (
            <div className="flex flex-wrap gap-2 mt-2">
              <button
                disabled={busy}
                onClick={() =>
                  confirm(
                    offer.exceptional
                      ? "Confirmer cette quantité exceptionnelle et son risque pour le stock de sécurité ? Le donneur devra encore justifier son accord."
                      : "Confirmer cette quantité ? Le donneur devra encore accepter la demande.",
                  ) && send("confirm")
                }
              >
                Confirmer l’alternative
              </button>
              <button
                disabled={busy}
                className="secondary"
                onClick={() => send("decline")}
              >
                Conserver la demande initiale
              </button>
            </div>
          )}
        </div>
      )}
      {canWrite && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            send(kind, {
              text,
              ...(kind === "offer"
                ? { part: f.get("part"), qty: Number(f.get("qty")) }
                : {}),
            });
          }}
        >
          <fieldset disabled={busy}>
            <div className="flex flex-wrap gap-2">
              {(
                [
                  ["reply", "Répondre au magasin"],
                  ["question", "Demander des précisions"],
                  ["offer", "Proposer une autre quantité"],
                ] as const
              ).map(([v, label]) =>
                v === "offer" &&
                (t.side !== "donor" ||
                  t.state !== "pending" ||
                  offer) ? null : (
                  <button
                    type="button"
                    className={kind === v ? "" : "secondary"}
                    key={v}
                    onClick={() => {
                      choose(v);
                      input.current?.focus();
                    }}
                  >
                    {label}
                  </button>
                ),
              )}
            </div>
            {kind === "offer" && (
              <div className="filters">
                <label>
                  Pièce
                  <select name="part">
                    {transferDoc(t).lines.map((x) => (
                      <option key={x.part}>{x.part}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Quantité proposée
                  <input
                    type="number"
                    min={1}
                    max={100000}
                    required
                    name="qty"
                  />
                </label>
              </div>
            )}
            <label>
              {labels[kind]}
              <textarea
                ref={input}
                placeholder="Écrivez votre message…"
                required
                maxLength={1000}
                value={text}
                onChange={(e) => write(e.target.value)}
              />
            </label>
            <button disabled={busy}>
              {busy ? "Envoi…" : "Envoyer la réponse"}
            </button>
          </fieldset>
        </form>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
