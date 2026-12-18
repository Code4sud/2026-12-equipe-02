import { useEffect, useState, useRef } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api } from "../api";
import { Password } from "./Password";
import { Journal, stamp } from "./Journal";
import type { EventRow } from "./journalUtils";
import "./admin.css";
type Profile = {
  name: string;
  email: string;
  disabled: boolean;
  created: string;
};
type Account = Profile & {
  login: string;
  role: string;
  store: string;
  last_login: string;
  changed: string;
  temporary: boolean;
};
type Site = Profile & {
  id: string;
  zone: string;
  address: string;
  phone: string;
  manager: string;
  activity: string;
  days: number;
  fee: number;
  impact: Record<string, number>;
};
type Data = {
  sites: Site[];
  users: Account[];
  next: string;
  running: number;
  pending: number;
  refused: number;
  events: EventRow[];
  alerts: EventRow[];
};
const tabs = {
  overview: "Vue d’ensemble",
  sites: "Gestion des magasins",
  accounts: "Gestion des comptes",
  journal: "Journal d’activité",
};
const labels = {
  edit: "Modifier",
  disable: "Désactiver",
  enable: "Réactiver",
  delete: "Supprimer",
  reset: "Réinitialiser le mot de passe",
  revoke: "Révoquer les sessions",
  create: "Créer",
  import: "Importer les CSV locaux",
};
type Task = {
  action: keyof typeof labels;
  site?: Site;
  account?: Account;
  kind: "sites" | "accounts";
};
function Editor({
  task,
  data,
  close,
  done,
}: {
  task: Task;
  data: Data;
  close: () => void;
  done: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const { site, account, kind, action } = task,
    shop = kind === "sites",
    creating = action === "create",
    editing = action === "edit" || creating;
  const [role, set] = useState(account?.role || "magasin"),
    [error, fail] = useState(""),
    [busy, wait] = useState(false);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  const title = editing
    ? labels[action] +
      (shop
        ? creating
          ? " un magasin"
          : " le magasin"
        : creating
          ? " un compte"
          : " le compte")
    : labels[action];
  const target = site?.id || account?.login || (shop ? data.next : "");
  function input(
    name: string,
    label: string,
    value?: string | number,
    required = false,
    type = "text",
  ) {
    return (
      <label>
        {label}
        {required ? " *" : ""}
        <input
          name={name}
          type={type}
          required={required}
          defaultValue={value || value === 0 ? value : ""}
          min={type === "number" ? 0 : undefined}
          step={name === "fee" ? "0.0001" : undefined}
        />
      </label>
    );
  }
  return (
    <dialog
      className="review"
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <h2>{title}</h2>
      {action !== "import" && (
        <p>
          <b>{target}</b> {account?.store || site?.name}
        </p>
      )}
      <form
        autoComplete="off"
        onSubmit={async (e) => {
          e.preventDefault();
          wait(true);
          fail("");
          const values = Object.fromEntries(new FormData(e.currentTarget));
          try {
            await api(
              action === "import" ? "import" : "admin/" + kind,
              action === "import"
                ? { reauth: values.reauth }
                : { ...values, target: target || values.login, action },
            );
            done();
          } catch (err) {
            fail(String(err));
            wait(false);
          }
        }}
      >
        <fieldset disabled={busy}>
          {editing && (
            <div className="adminFields">
              {creating && input("login", "Nom d’utilisateur", undefined, true)}
              {input(
                "name",
                shop ? "Nom du magasin" : "Nom et prénom",
                (site || account)?.name,
                shop,
              )}
              {shop && (
                <>
                  {input("zone", "Localisation", site?.zone)}
                  {input("address", "Adresse", site?.address)}
                  {input("manager", "Responsable", site?.manager)}
                  {input(
                    "phone",
                    "Téléphone professionnel",
                    site?.phone,
                    false,
                    "tel",
                  )}
                  {input(
                    "days",
                    "Délai de transfert (jours)",
                    site?.days,
                    true,
                    "number",
                  )}
                  {input("fee", "Expédition (€)", site?.fee, true, "number")}
                  {creating && (
                    <label>
                      Statut
                      <select name="disabled">
                        <option value="false">Actif</option>
                        <option value="true">Désactivé</option>
                      </select>
                    </label>
                  )}
                </>
              )}
              {input(
                "email",
                "E-mail professionnel",
                (site || account)?.email,
                false,
                "email",
              )}
              {!shop && (
                <>
                  <label>
                    Rôle
                    <select
                      name="role"
                      value={role}
                      onChange={(e) => set(e.target.value)}
                    >
                      <option value="magasin">Responsable magasin</option>
                      <option value="central">Central</option>
                      <option value="admin">Administrateur</option>
                    </select>
                  </label>
                  {role === "magasin" && (
                    <label>
                      Magasin *
                      <select
                        name="store"
                        required
                        defaultValue={
                          account?.store ||
                          new URLSearchParams(location.search).get("site") ||
                          ""
                        }
                      >
                        <option value="">Sélectionner</option>
                        {data.sites
                          .filter((s) => !s.disabled)
                          .map((s) => (
                            <option key={s.id}>{s.id}</option>
                          ))}
                      </select>
                    </label>
                  )}
                </>
              )}
            </div>
          )}
          {action === "import" && (
            <p>
              Remplacer les données par les lignes valides des cinq CSV locaux ?
              Vérifiez la sauvegarde et le lot avant de confirmer.
            </p>
          )}
          {action === "reset" && (
            <p>
              La réinitialisation du mot de passe invalidera les anciens
              identifiants et déconnectera les sessions actives de cet
              utilisateur.
            </p>
          )}
          {(creating || action === "reset") && (
            <>
              <Password />
              <p>
                Copiez le mot de passe avant confirmation. Il sera demandé une
                seule fois puis remplacé à la connexion.
              </p>
            </>
          )}
          {action === "delete" && (
            <>
              {site && <Impact site={site} />}
              <p>
                Suppression définitive. En présence de données liées, choisissez
                la désactivation.
              </p>
              {input("confirmation", "Saisissez " + target, undefined, true)}
            </>
          )}
          {action === "disable" && (
            <p>
              Les sessions concernées seront révoquées. L’historique sera
              conservé.
            </p>
          )}
          <label>
            Votre mot de passe administrateur *
            <input
              type="password"
              autoComplete="current-password"
              name="reauth"
              required
            />
          </label>
          {error && <p role="alert">{error}</p>}
          <div className="adminTools">
            <button type="button" className="secondary" onClick={close}>
              Annuler
            </button>
            <button>Confirmer</button>
          </div>
        </fieldset>
      </form>
    </dialog>
  );
}
function Impact({ site }: { site: Site }) {
  return (
    <p>
      {Object.entries(site.impact)
        .map(([k, v]) => v + " " + k)
        .join(" · ")}
    </p>
  );
}
function ArchiveStock({ id }: { id: string }) {
  const [rows, set] =
      useState<
        { part: string; label: string; physical: number; reserved: number }[]
      >(),
    [filter, search] = useState(""),
    [error, fail] = useState("");
  if (!rows)
    return (
      <>
        <button
          className="secondary"
          onClick={() =>
            api<NonNullable<typeof rows>>(
              "admin/sites/" + encodeURIComponent(id) + "/stock",
            )
              .then(set)
              .catch((e) => fail(String(e)))
          }
        >
          Consulter le stock conservé
        </button>
        {error}
      </>
    );
  const visible = rows.filter((r) =>
    (r.part + " " + r.label).toLowerCase().includes(filter.toLowerCase()),
  );
  return (
    <div>
      <input
        type="search"
        aria-label="Filtrer le stock conservé"
        onChange={(e) => search(e.target.value)}
      />
      <p>{visible.length} références · Lecture seule</p>
      <div style={{ maxHeight: 280, overflow: "auto" }}>
        {visible.map((r) => (
          <p key={r.part}>
            {r.part} · {r.label} · {r.physical - r.reserved} disponibles sur{" "}
            {r.physical}
          </p>
        ))}
      </div>
    </div>
  );
}
function Status({ p }: { p: Profile }) {
  return (
    <span
      className="badge"
      data-level={p.disabled ? "Avertissement" : "Succès"}
    >
      {p.disabled ? "Désactivé" : "Actif"}
    </span>
  );
}
export function Admin() {
  const [params, change] = useSearchParams(),
    tab = params.get("tab") || "overview",
    filter = params.get("site");
  const [data, set] = useState<Data>(),
    [task, open] = useState<Task>(),
    [msg, show] = useState("");
  function refresh() {
    api<Data>("admin")
      .then(set)
      .catch((e) => show(String(e)));
  }
  useEffect(refresh, []);
  if (!data) return <article>{msg || "Chargement…"}</article>;
  const active = data.sites.filter((s) => !s.disabled).length;
  const entries = Object.entries(tabs);
  const accounts = data.users.filter((a) => !filter || a.store === filter);
  function actions(p: Site | Account) {
    const site = "id" in p ? p : undefined,
      account = "login" in p ? p : undefined;
    function button(action: Task["action"], title?: string) {
      return (
        <button
          className="secondary"
          onClick={() =>
            open({ action, site, account, kind: site ? "sites" : "accounts" })
          }
        >
          {title || labels[action]}
        </button>
      );
    }
    return (
      <details>
        <summary>Actions</summary>
        <div className="adminMenu">
          {button("edit", site ? "Modifier le magasin" : "Modifier le compte")}
          {site ? (
            <>
              <button
                className="secondary"
                onClick={() => change({ tab: "accounts", site: site.id })}
              >
                Gérer les comptes
              </button>
              {data!.users
                .filter((a) => a.store === site.id)
                .map((a) => (
                  <button
                    key={a.login}
                    className="secondary"
                    onClick={() =>
                      open({ action: "reset", kind: "accounts", account: a })
                    }
                  >
                    Réinitialiser le mot de passe · {a.login}
                  </button>
                ))}
            </>
          ) : (
            <>
              {button("reset")}
              {button("revoke")}
            </>
          )}
          {button(p.disabled ? "enable" : "disable")}
          {button("delete")}
        </div>
      </details>
    );
  }
  return (
    <div className="adminSpace">
      <div className="adminTools">
        {entries.map(([key, label]) => (
          <button
            key={key}
            className={tab === key ? "" : "secondary"}
            onClick={() => change({ tab: key })}
          >
            {label}
          </button>
        ))}
      </div>
      {msg && <p role="status">{msg}</p>}
      {tab === "overview" && (
        <>
          <div className="adminStats">
            {Object.entries({
              Magasins: data.sites.length,
              Actifs: active,
              Désactivés: data.sites.length - active,
              Comptes: data.users.length,
              "Transferts en cours": data.running,
              "Commandes en attente": data.pending,
              "Demandes refusées": data.refused,
            }).map(([k, v]) => (
              <article key={k}>
                {k}
                <strong>{v}</strong>
              </article>
            ))}
          </div>
          <article>
            <h2>Supervision du réseau</h2>
            <div className="adminTools">
              {Object.entries({
                inventaire: "Stocks",
                commandes: "Commandes",
                transferts: "Transferts",
                previsions: "Prévisions",
                alertes: "Ruptures",
                dormants: "Stocks dormants",
                reception: "Boîte de réception",
              }).map(([k, v]) => (
                <Link key={k} to={"/" + k}>
                  {v} →
                </Link>
              ))}
            </div>
          </article>
          <div className="adminStats panels">
            <article>
              <h2>Dernières connexions</h2>
              {data.users
                .filter((x) => x.last_login)
                .sort((a, b) => b.last_login.localeCompare(a.last_login))
                .slice(0, 6)
                .map((a) => (
                  <p key={a.login}>
                    {a.login} · {stamp(a.last_login)}
                  </p>
                ))}
            </article>
            {[data.events.slice(0, 6), data.alerts].map((rows, i) => (
              <article key={i}>
                <h2>{i ? "Alertes de sécurité" : "Activité récente"}</h2>
                {!rows.length && "Aucune alerte"}
                {rows.map((e) => (
                  <p key={e.id}>
                    <b>{e.event}</b> · {e.actor}
                    <small>{stamp(e.stamp)}</small>
                  </p>
                ))}
              </article>
            ))}
          </div>
          <div className="adminTools">
            <button
              className="secondary"
              onClick={() => open({ kind: "sites", action: "import" })}
            >
              Importer les CSV locaux
            </button>
            <button
              className="secondary"
              onClick={() =>
                api<string[]>("models")
                  .then((m) => show(m.join(", ") || "Aucun modèle"))
                  .catch((e) => show(String(e)))
              }
            >
              Vérifier Oreus
            </button>
          </div>
        </>
      )}
      {tab === "journal" && <Journal />}
      {(tab === "sites" || tab === "accounts") && (
        <article>
          <div className="adminTools">
            <button onClick={() => open({ action: "create", kind: tab })}>
              {tab === "sites" ? "Créer un magasin" : "Créer un compte"}
            </button>
            {filter && (
              <button
                className="secondary"
                onClick={() => change({ tab: "accounts" })}
              >
                {filter} ×
              </button>
            )}
          </div>
          <div className="overflow-auto">
            <table>
              <thead>
                <tr>
                  {(tab === "sites"
                    ? [
                        "Magasin",
                        "Responsable",
                        "Comptes",
                        "Statut",
                        "Création",
                        "Dernière activité",
                        "Gestion",
                      ]
                    : [
                        "Utilisateur",
                        "Magasin",
                        "Rôle",
                        "Statut",
                        "Création",
                        "Connexion",
                        "Mot de passe modifié",
                        "Gestion",
                      ]
                  ).map((h) => (
                    <th key={h}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {tab === "sites"
                  ? data.sites.map((s) => (
                      <tr key={s.id}>
                        <td>
                          <b>
                            {s.id} · {s.name || s.zone}
                          </b>
                          <small>{s.zone}</small>
                          <details>
                            <summary>Voir les détails</summary>
                            {s.address}
                            <p>
                              {s.days} j · {s.fee} €
                            </p>
                            <Impact site={s} />
                            {s.disabled && <ArchiveStock id={s.id} />}
                          </details>
                        </td>
                        <td>
                          {s.manager || "—"}
                          <small>
                            {s.email} {s.phone}
                          </small>
                        </td>
                        <td>{s.impact.comptes}</td>
                        <td>
                          <Status p={s} />
                        </td>
                        <td>{stamp(s.created)}</td>
                        <td>{stamp(s.activity)}</td>
                        <td>{actions(s)}</td>
                      </tr>
                    ))
                  : accounts.map((a) => (
                      <tr key={a.login}>
                        <td>
                          <b>{a.login}</b>
                          <small>
                            {a.name} {a.email}
                          </small>
                        </td>
                        <td>{a.store || "Réseau"}</td>
                        <td>{a.role}</td>
                        <td>
                          <Status p={a} />
                          {a.temporary && <small>Temporaire</small>}
                        </td>
                        <td>{stamp(a.created)}</td>
                        <td>{stamp(a.last_login)}</td>
                        <td>{stamp(a.changed)}</td>
                        <td>{actions(a)}</td>
                      </tr>
                    ))}
              </tbody>
            </table>
          </div>
        </article>
      )}
      {task && (
        <Editor
          task={task}
          data={data}
          close={() => open(undefined)}
          done={() => {
            open(undefined);
            show("Opération enregistrée");
            refresh();
            window.dispatchEvent(new Event("inventory-update"));
          }}
        />
      )}
    </div>
  );
}
