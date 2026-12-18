import { Inbox } from "./Inbox";
import { Request } from "./transfers/Request";
import { Previsions } from "./forecasts/Previsions";
import { Cart } from "./purchasing/Cart";
import { useMemo, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  BrowserRouter,
  NavLink,
  useNavigate,
  useLocation,
} from "react-router-dom";
import {
  Menu,
  Mail,
  ClipboardCheck,
  ClipboardList,
  X,
  CarFront,
  ShoppingCart,
  LayoutDashboard,
  PackageSearch,
  Warehouse,
  Bell,
  ChartSpline,
  Archive,
  Bot,
  Settings,
  Truck,
  Factory,
  LogOut,
  ChevronDown,
  ArrowLeftRight,
  ShoppingBasket,
  FileText,
} from "lucide-react";
import { Dashboard } from "./Dashboard";
import { Listing } from "./Views";
import { Search } from "./Search";
import { Chat, ChatWidget } from "./assistant/Chat";
import { api, Inventory, euro } from "./api";
import { Vehicles, Orders } from "./purchasing/Purchasing";
import "./style.css";
import "./theme.css";
import "./login.css";
import { Desk, Movements } from "./transfers/TransferDesk";
import { notifications as buildNotifications } from "./notifications";
import { useActivity } from "./flow";
import { Transfers } from "./Network";
import { Stocks } from "./Stocks";
import { Admin } from "./admin/Admin";
import { FirstLogin } from "./admin/Password";
const pages = [
  ["", "Accueil", LayoutDashboard],
  ["inventaire", "Inventaire", ClipboardList],
  ["vehicules", "Par véhicule", CarFront],
  ["recherche", "Demander une pièce", PackageSearch],
  ["panier", "Panier", ShoppingBasket],
  ["reception", "Boîte de réception", Mail],
  ["commandes", "Commandes fournisseurs", FileText],
  ["mouvements", "Mouvements", ArrowLeftRight],
  ["transferts", "Transferts intermagasins", Truck],
  ["fournisseurs", "Fournisseurs", Factory],
  ["validations", "Validations", ClipboardCheck],
  ["alertes", "Ruptures et alertes", Bell],
  ["previsions", "Prévisions", ChartSpline],
  ["dormants", "Stocks dormants", Archive],
  ["assistant", "Assistant IA", Bot],
  ["admin", "Administration", Settings],
] as const;
const navigation = [
  {
    label: "Stocks",
    icon: Warehouse,
    keys: ["inventaire", "vehicules", "mouvements"],
  },
  {
    label: "Demander une pièce",
    icon: PackageSearch,
    keys: ["recherche"],
  },
  {
    label: "Approvisionnement",
    icon: ShoppingCart,
    keys: ["panier", "commandes", "fournisseurs", "validations"],
  },
  {
    label: "Transferts intermagasins",
    icon: Truck,
    keys: ["transferts"],
  },
  {
    label: "Pilotage",
    icon: ChartSpline,
    keys: ["alertes", "previsions", "dormants"],
  },
  {
    label: "Boîte de réception",
    icon: Mail,
    keys: ["reception"],
  },
  {
    label: "Assistant IA",
    icon: Bot,
    keys: ["assistant"],
  },
  {
    label: "Administration",
    icon: Settings,
    keys: ["admin"],
  },
];
const logo = (
  <NavLink className="wordmark" to="/">
    STOCK<span>-IA</span>
  </NavLink>
);
const sessions =
  typeof BroadcastChannel === "undefined"
    ? null
    : new BroadcastChannel("stock-ia-session");
function App() {
  useEffect(() => {
    const reset = () => window.location.replace("/");
    const restore = (event: PageTransitionEvent) => {
      if (event.persisted) reset();
    };
    window.addEventListener("pageshow", restore);
    sessions?.addEventListener("message", reset);
    return () => {
      sessions?.removeEventListener("message", reset);
      window.removeEventListener("pageshow", restore);
    };
  }, []);
  const [all, set] = useState<Inventory>(),
    [error, fail] = useState("Chargement…");
  const [selected, select] = useState(""),
    [menu, toggle] = useState(false),
    [notifications, notify] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const path = location.pathname.slice(1);
  const store = all?.user.store || selected;
  useEffect(() => {
    const close = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        toggle(false);
        notify(false);
      }
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, []);
  const activity = useActivity(all?.user.login);
  const pending = activity.orders?.filter(
    (o) => o.state === "En attente" && (!store || o.store === store),
  ).length;
  const items = activity.items?.filter(
    (t) => !store || t.receiver === store || t.donor === store,
  );
  const drafts = activity.drafts?.filter((d) => !store || d.store === store);
  const { counters, links, mail } = buildNotifications(
    items || [],
    activity.orders || [],
    activity.mail,
    store,
    !all?.user.store,
  );
  const waiting = items?.filter((t) => t.state === "pending").length;
  const running = items?.filter((t) =>
    ["accepted", "preparing", "shipped"].includes(t.state),
  ).length;
  const received = items?.filter((t) => t.state === "received");
  const data = useMemo(
    () =>
      all && store
        ? {
            ...all,
            stores: [store],
            rows: all.rows.filter((r) => r.store === store),
            opportunities: all.opportunities.filter((o) => o.store === store),
          }
        : all,
    [all, store],
  );
  async function refresh() {
    try {
      const next = await api<Inventory>("inventory");
      set(next);
      select((prev) => (next.stores.includes(prev) ? prev : ""));
      fail("");
    } catch (e) {
      if (String(e).includes("Connexion requise")) {
        set(undefined);
        select("");
        fail("");
      } else fail(String(e));
    }
  }
  useEffect(() => {
    refresh();
    const reload = () => {
      refresh();
    };
    window.addEventListener("inventory-update", reload);
    return () => window.removeEventListener("inventory-update", reload);
  }, []);
  if (error.includes("Changement de mot de passe obligatoire"))
    return <FirstLogin />;
  if (!data || !all)
    return (
      <div className="login-page">
  <div className="login-hero">
    <div className="login-brand">
      <h1>STOCK<span>-IA</span></h1>
      <div className="login-brand-line" />
      <p>
        Pilotez vos stocks.
        <br />
        Anticipez vos besoins.
      </p>
    </div>
  </div>

  <article className="login-panel">
          <h1>Accéder à mon espace</h1>
          {/* <p>Retrouvez les stocks et les demandes de votre magasin.</p> */}
          <form
            className="grid gap-4"
            onSubmit={async (e) => {
              e.preventDefault();
              try {
                const result = await api<true | { temporary: boolean }>(
                  "login",
                  Object.fromEntries(new FormData(e.currentTarget)),
                );
                sessions?.postMessage("login");
                if (result !== true && result.temporary) {
                  fail("Changement de mot de passe obligatoire");
                  return;
                }
                refresh();
              } catch (e) {
                fail(String(e));
              }
            }}
          >
            <input
              name="login"
              required
              autoComplete="username"
              placeholder="Identifiant"
            />
            <input
              name="password"
              required
              type="password"
              autoComplete="current-password"
              placeholder="Mot de passe"
            />
            <button>Connexion</button>
            {error}
          </form>
        </article>
      </div>
    );
  const allowed = pages.filter(
    ([k]) => k !== "admin" || data.user.role === "admin",
  );
  const [page, title] = allowed.find(([k]) => k === path) ?? pages[0];
  const logout = async () => {
    try {
      await api("logout", {});
      set(undefined);
      select("");
      sessions?.postMessage("logout");
      window.location.replace("/");
    } catch {
      fail("Déconnexion impossible. Réessayez.");
    }
  };
  const count = links.length;
  return (
    <>
      {menu && (
        <button
          aria-label="Fermer le menu"
          className="veil"
          onClick={() => toggle(false)}
        />
      )}
      <header>
          <button
  className="icon mobile-menu"
  aria-label="Menu"
  aria-expanded={menu}
  onClick={() => toggle(!menu)}
>
  {menu ? <X /> : <Menu />}
</button>
          {logo}
          {page === "reception" && (
            <>
              <span className="pill desktop">
                Données du{" "}
                {data.rows[0]?.day?.split("-").reverse().join("/") || "—"}
              </span>
              <span className="pill desktop">
                {data.rows.length.toLocaleString("fr-FR")} lignes de stock
              </span>
            </>
          )}
          {data.user.store ? (
            <span className="pill">
              {page === "reception" ? "Magasin · " : ""}
              {store}
            </span>
          ) : (
            <select
              className="scope"
              aria-label="Magasin actif"
              value={store}
              onChange={(e) => {
                select(e.target.value);
                navigate("/" + page);
                notify(false);
              }}
            >
              <option value="">Tous les magasins</option>
              {all.stores.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          )}
          {page === "reception" ? (
            <div className="mailAccount">
              {data.user.login}
              {data.user.role === "admin" && (
                <NavLink to="/admin">Administration</NavLink>
              )}
              <button className="secondary" onClick={logout}>
                Déconnexion
              </button>
            </div>
          ) : (
            <span className="pill desktop">
              {data.rows[0]?.day || "Aucune extraction"}
            </span>
          )}
          <button
            className="icon relative ml-auto"
            aria-expanded={notifications}
            aria-label="Notifications"
            onClick={() => notify(!notifications)}
          >
            <Bell size={20} />
            {!!count && <i>{count}</i>}
          </button>
          {notifications && (
            <article className="notifications" onClick={() => notify(false)}>
              <h2>Notifications</h2>
              {!count && (
                <p>
                  {activity.error ||
                    (!mail ? "Chargement…" : "Aucune action en attente")}
                </p>
              )}
              {links.map((link) => (
                <NavLink className="priority" key={link.to} to={link.to}>
                  {link.label}
                </NavLink>
              ))}
            </article>
          )}
        </header>
      <aside className={menu ? "expanded" : ""}>
  <nav>
  {navigation.map(({ label, icon: Icon, keys }) => {
    const children = allowed.filter(([key]) => keys.includes(key));

    if (!children.length) return null;

    const isActive = keys.includes(page);

    const total = children.reduce(
      (sum, [key]) => sum + (counters[key] || 0),
      0,
    );

    if (keys.includes("admin")) {
      return (
        <details className="nav-group" key={label}>
          <summary
            className={isActive ? "active" : ""}
            title={label}
          >
            <Icon size={20} />
            <span>{label}</span>
            <ChevronDown className="nav-chevron" size={16} />
          </summary>

          {[
            ["Vue d’ensemble", "overview"],
            ["Gestion des magasins", "sites"],
            ["Gestion des comptes", "accounts"],
            ["Journal d’activité", "journal"],
          ].map(([item, tab]) => (
            <NavLink
              key={tab}
              to={"/admin?tab=" + tab}
              onClick={(e) => {
                toggle(false);
                e.currentTarget.blur();
              }}
              className={() =>
                page === "admin" &&
                (new URLSearchParams(location.search).get("tab") ||
                  "overview") === tab
                  ? "active"
                  : ""
              }
            >
              <span>{item}</span>
            </NavLink>
          ))}
        </details>
      );
    }

    if (keys.length === 1) {
      const [key, name] = children[0];

      return (
        <NavLink
          key={key}
          title={name}
          aria-label={name}
          to={"/" + key}
          onClick={(e) => {
            toggle(false);
            e.currentTarget.blur();
          }}
        >
          <Icon size={20} />
          <span>{name}</span>
          {!!counters[key] && (
            <b className="navcount">{counters[key]}</b>
          )}
        </NavLink>
      );
    }

    return (
      <details className="nav-group" key={label}>
        <summary
          className={isActive ? "active" : ""}
          title={label}
        >
          <Icon size={20} />
          <span>{label}</span>

          {!!total && (
            <b className="navcount group-count">{total}</b>
          )}

          <ChevronDown className="nav-chevron" size={16} />
        </summary>

        {children.map(([key, name, ChildIcon]) => (
          <NavLink
            key={key}
            title={name}
            aria-label={name}
            to={"/" + key}
            onClick={(e) => {
              toggle(false);
              e.currentTarget.blur();
            }}
          >
            <ChildIcon size={18} />
            <span>{name}</span>

            {!!counters[key] && (
              <b className="navcount">{counters[key]}</b>
            )}
          </NavLink>
        ))}
      </details>
    );
  })}
</nav>
        <div className="profile">
          <div>
            <b className="avatar">
              {data.user.login.slice(0, 2).toUpperCase()}
            </b>
            <span>
              <b>{data.user.login}</b>
              <small>
                {data.user.store
                  ? "Responsable magasin"
                  : data.user.role === "admin"
                    ? "Administrateur"
                    : "Gestionnaire central"}{" "}
                · {data.user.store || "Réseau"}
              </small>
            </span>
          </div>
          <button
            aria-label="Déconnexion"
            title="Se déconnecter"
            className="secondary"
            onClick={logout}
          >
            <LogOut size={18} />
            <span>Se déconnecter</span>
          </button>
        </div>
      </aside>
      <main>
        
        <section
          key={
            page +
            store +
            (page === "vehicules"
              ? ""
              : page === "reception"
                ? location.key
                : location.search)
          }
          className="fade-in"
        >
          {error && error !== "Chargement…" && <p role="alert">{error}</p>}
          {activity.error && <p role="alert">{activity.error}</p>}
          {page === "reception" ? (
            <h1 className="sr-only">{title}</h1>
          ) : (
            page && (
              <div className="flex justify-between flex-wrap items-center">
                <h1>{title}</h1>
                <span>Extraction · {data.rows[0]?.day || "—"}</span>
              </div>
            )
          )}
          {[
            "",
            "inventaire",
            "vehicules",
            "recherche",
            "previsions",
            "alertes",
            "transferts",
          ].includes(page) && <Request data={data} />}
          {!page ? (
            <>
              <Dashboard
                data={data}
                pending={pending}
                store={store}
                summary={
                  items && (
                    <article className="flow-summary">
                      <NavLink to="/transferts">Transferts →</NavLink>
                      <span>{waiting} en attente</span>
                      <span>{running} en cours</span>
                      <span>{received?.length} réceptionnés</span>
                      {store && (
                        <span>
                          {items.filter((t) => t.receiver === store).length}{" "}
                          entrants ·{" "}
                          {items.filter((t) => t.donor === store).length}{" "}
                          sortants
                        </span>
                      )}
                      {received?.some((t) => t.quote.saving != null) && (
                        <span>
                          Écart estimé sur réceptions ·{" "}
                          {euro(
                            received.reduce(
                              (n, t) => n + Number(t.quote.saving || 0),
                              0,
                            ),
                          )}
                        </span>
                      )}
                    </article>
                  )
                }
              />
            </>
          ) : page === "mouvements" ? (
            <Movements store={store} />
          ) : page === "vehicules" ? (
            <Vehicles data={data} />
          ) : page === "reception" ? (
            <Inbox
              catalog={data.catalog}
              items={items}
              orders={activity.orders}
              mail={mail}
              store={store}
            />
          ) : page === "inventaire" ? (
            <Stocks data={data} />
          ) : page === "panier" ? (
            <Cart drafts={drafts} />
          ) : page === "commandes" || page === "validations" ? (
            <>
              {page === "validations" && (
                <Desk
                  items={items}
                  store={store}
                  sites={data.stores}
                  validation
                />
              )}
              {(page === "commandes" || !data.user.store) && (
                <Orders
                  data={data}
                  entries={activity.orders}
                  pendingOnly={page === "validations"}
                />
              )}
            </>
          ) : page === "assistant" ? (
            <Chat data={data} store={store} />
          ) : ["recherche", "transferts", "fournisseurs"].includes(page) ? (
            <>
              {page === "transferts" && (
                <>
                  <Desk items={items} store={store} sites={data.stores} />
                  <Transfers data={all} store={store} />
                </>
              )}
              {page === "fournisseurs" && (
                <article>
                  <h2>Comparatif des offres HT</h2>Pour chaque référence
                  compatible, le niveau 3 compare le coût au minimum de
                  commande, le délai et la disponibilité. Les niveaux 1 et 2
                  vérifient si cet achat peut être évité.
                </article>
              )}
              <Search key={location.key} data={data} chat={false} />
            </>
          ) : page === "previsions" ? (
            <Previsions data={data} />
          ) : page === "admin" ? (
            <Admin />
          ) : (
            <Listing key={page} data={data} page={page} />
          )}
          {page !== "reception" && (
            <small>
              Sources · stocks magasins, mouvements et catalogue fournisseurs ·
              périodes de 30 jours
            </small>
          )}
        </section>
      </main>
      {page !== "assistant" && <ChatWidget data={data} store={store} />}
    </>
  );
}
createRoot(document.getElementById("root")!).render(
  <BrowserRouter>
    <App />
  </BrowserRouter>,
);
