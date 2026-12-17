import { useState, useRef, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { Truck } from "lucide-react";
import { api, Inventory } from "../api";
import { reloadActivity } from "../flow";
type Option = {
  part: string;
  label: string;
  available: number;
  spare: number;
  eligible: boolean;
};
type Result = { sites: string[]; options: Option[][] };
const empty = { part: "", qty: 1, vehicle: "" };

export function Request({ data }: { data: Inventory }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [open, toggle] = useState(false);
  return (
    <div>
      <button
        className="requestSite"
        onClick={() => {
          toggle(true);
          ref.current?.showModal();
        }}
      >
        <Truck size={18} />
        Demander des pièces à un autre magasin
      </button>
      <dialog
        className="review"
        ref={ref}
        onClose={() => toggle(false)}
        aria-label="Demande intermagasins"
      >
        {open && <Form data={data} close={() => ref.current?.close()} />}
      </dialog>
    </div>
  );
}
function Form({ data, close }: { data: Inventory; close: () => void }) {
  const navigate = useNavigate();
  const [store, site] = useState(data.user.store || data.stores[0]),
    [donor, target] = useState(""),
    [sites, list] = useState<string[]>([]),
    [pieces, change] = useState([empty]),
    [result, set] = useState<Result>(),
    [selected, pick] = useState<string[]>([]),
    [error, fail] = useState(""),
    [busy, wait] = useState(false),
    [info, update] = useState({
      priority: "Normale",
      desired: "",
      reason: "",
      note: "",
    });
  useEffect(() => {
    let active = true;
    api<Result>("transfers/availability", { store })
      .then((r) => {
        if (active) list(r.sites);
      })
      .catch((e) => {
        if (active) fail(String(e));
      });
    return () => {
      active = false;
    };
  }, [store]);
  const body = { store, donor, pieces, ...info, desired: info.desired || null };
  async function submit() {
    wait(true);
    fail("");
    try {
      if (!result) {
        const checked = await api<Result>("transfers/availability", body);
        set(checked);
        pick(
          checked.options.map(
            (arr, i) =>
              arr.find((x) => x.eligible && x.part === pieces[i].part)?.part ||
              arr.find((x) => x.eligible)?.part ||
              "",
          ),
        );
      } else {
        const id = await api<number>("transfers", { ...body, selected });
        reloadActivity();
        close();
        navigate("/reception?id=" + id, { state: { sent: donor } });
      }
    } catch (e) {
      fail(String(e));
    } finally {
      wait(false);
    }
  }
  const valid =
    selected.every(Boolean) && new Set(selected).size === pieces.length;
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <h2>
        {result ? "Vérifier la demande" : "Nouvelle demande intermagasins"}
      </h2>
      <fieldset disabled={busy}>
        {!result ? (
          <>
            <div className="filters">
              <label>
                Magasin demandeur
                <select
                  value={store}
                  disabled={!!data.user.store}
                  onChange={(e) => {
                    site(e.target.value);
                    target("");
                    list([]);
                  }}
                >
                  {data.stores.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </label>
              <label>
                Magasin sollicité
                <select
                  required
                  value={donor}
                  onChange={(e) => target(e.target.value)}
                >
                  <option value="">Choisir le donneur</option>
                  {sites.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </label>
            </div>
            <datalist id="request-parts">
              {data.catalog.map(([p, l], i) => (
                <option key={i} value={p}>
                  {l}
                </option>
              ))}
            </datalist>
            {pieces.map((x, i) => {
              const patch = (v: Partial<typeof x>) =>
                change(pieces.map((y, j) => (j === i ? { ...x, ...v } : y)));
              const vehicles = [
                ...new Set(
                  data.links
                    .filter((l) => l.part === x.part)
                    .flatMap((l) => l.vehicles.split(/[|,;\s]+/))
                    .filter(Boolean),
                ),
              ];
              return (
                <div className="filters requestLine" key={i}>
                  <label>
                    Référence {i + 1}
                    <input
                      required
                      list="request-parts"
                      value={x.part}
                      onChange={(e) =>
                        patch({ part: e.target.value, vehicle: "" })
                      }
                    />
                  </label>
                  <label>
                    Véhicule compatible
                    <select
                      value={x.vehicle}
                      onChange={(e) => patch({ vehicle: e.target.value })}
                    >
                      <option value="">Facultatif</option>
                      {vehicles.map((v) => (
                        <option key={v}>{v}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Quantité
                    <input
                      type="number"
                      required
                      min={1}
                      max={100000}
                      value={x.qty || ""}
                      onChange={(e) => patch({ qty: Number(e.target.value) })}
                    />
                  </label>
                  {pieces.length > 1 && (
                    <button
                      type="button"
                      className="secondary"
                      onClick={() => change(pieces.filter((_, j) => j !== i))}
                    >
                      Supprimer une pièce
                    </button>
                  )}
                </div>
              );
            })}
            <button
              type="button"
              disabled={pieces.length >= 100}
              className="secondary"
              onClick={() => change([...pieces, empty])}
            >
              + Ajouter une autre pièce
            </button>
            <div className="filters mt-4">
              <label>
                Priorité
                <select
                  value={info.priority}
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
                  value={info.desired}
                  onChange={(e) => update({ ...info, desired: e.target.value })}
                />
              </label>
              <label>
                Motif de la demande
                <input
                  required
                  maxLength={500}
                  value={info.reason}
                  onChange={(e) => update({ ...info, reason: e.target.value })}
                />
              </label>
              <label>
                Commentaire
                <input
                  maxLength={500}
                  value={info.note}
                  onChange={(e) => update({ ...info, note: e.target.value })}
                />
              </label>
            </div>
          </>
        ) : (
          <>
            <p>
              {data.user.login} · {store} sollicite {donor} · {info.priority} ·{" "}
              {info.desired}
            </p>
            <p>
              {info.reason} · {info.note}
            </p>
            {result.options.map((arr, i) => (
              <div className="requestLine" key={i}>
                <b>
                  {pieces[i].qty} × {pieces[i].part} {pieces[i].vehicle}
                </b>
                {arr.map((o) => (
                  <label key={o.part} className="choiceLine">
                    <input
                      type="radio"
                      name={"option" + i}
                      disabled={!o.eligible}
                      checked={selected[i] === o.part}
                      onChange={() =>
                        pick(selected.map((v, j) => (j === i ? o.part : v)))
                      }
                    />
                    {o.part} · {o.label} · {o.available} disponibles · {o.spare}{" "}
                    transférables{" "}
                    {o.eligible
                      ? " · reste " + (o.available - pieces[i].qty)
                      : " · non éligible"}
                  </label>
                ))}
                {!arr.some((x) => x.eligible) && (
                  <p role="alert">
                    Aucune solution autorisée. Vérifiez le stock local, la
                    compatibilité et le seuil du donneur.
                  </p>
                )}
              </div>
            ))}
            {!valid && (
              <p role="alert">
                Choisissez une solution par ligne et regroupez les doublons.
              </p>
            )}
            <p>Aucune réservation avant acceptation.</p>
          </>
        )}
        {error && <p role="alert">{error}</p>}
        <div className="flex flex-wrap gap-2 mt-4">
          <button disabled={busy || (!!result && !valid)}>
            {busy
              ? "Traitement…"
              : result
                ? "Envoyer la demande"
                : "Vérifier la demande"}
          </button>
          {result && (
            <button
              className="secondary"
              type="button"
              onClick={() => {
                set(undefined);
                fail("");
              }}
            >
              Modifier
            </button>
          )}
          <button type="button" className="secondary" onClick={close}>
            Annuler
          </button>
        </div>
      </fieldset>
    </form>
  );
}
