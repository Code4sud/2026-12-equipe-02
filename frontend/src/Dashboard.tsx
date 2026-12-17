import { Network } from "./Network";
import { useState } from "react";
import { Link } from "react-router-dom";
import {
  Archive,
  ArrowRight,
  ArrowUpRight,
  CarFront,
  ChartNoAxesCombined,
  ChevronRight,
  ClipboardList,
  Package,
  PackageX,
  Search,
  Sun,
  TriangleAlert,
  Truck,
} from "lucide-react";
import { Inventory, Row, euro, num } from "./api";
import { Chart } from "./Views";

function PriorityList({ rows }: { rows: Row[] }) {
  const [tab, select] = useState(0);
  const urgent = rows.filter((r) => r.status === "Critique");
  const risks = rows
    .filter((r) => r.available > 0 && ["Critique", "Élevée"].includes(r.status))
    .sort((a, b) => (a.cover ?? Infinity) - (b.cover ?? Infinity));
  const lists = [urgent.filter((r) => !r.available), risks];
  const active = lists[tab];
  return (
    <article>
      <div className="flex items-center justify-between flex-wrap gap-2">
        <h2 className="mb-0">À traiter en priorité</h2>
        <Link className="text-xs" to="/alertes">
          Toutes les alertes →
        </Link>
      </div>
      <div className="flex gap-2 my-4 flex-wrap">
        {["En rupture", "À surveiller"].map((label, i) => (
          <button
            key={label}
            aria-pressed={tab === i}
            onClick={() => select(i)}
            className={
              "text-xs px-3 py-2 rounded-full " +
              (tab === i
                ? "bg-slate-800"
                : "bg-slate-100 text-slate-600 hover:bg-slate-200")
            }
          >
            {label} · {num(lists[i].length)}
          </button>
        ))}
      </div>
      {!active.length && (
        <p>
          {tab
            ? "Aucune autre pièce à surveiller."
            : "Aucune rupture sur cet inventaire."}
        </p>
      )}
      {active.slice(0, 5).map((r) => (
        <Link
          className="priority"
          key={r.store + "-" + r.part}
          to={
            "/recherche?" +
            new URLSearchParams({ store: r.store, part: r.part })
          }
        >
          <span className="min-w-0 flex-1">
            <span className="block truncate" title={r.label}>
              {r.label}
            </span>
            <span className="font-normal text-xs text-slate-500">
              {r.part} · {r.store}
            </span>
          </span>
          <span
            className={
              "text-xs " + (r.available ? "text-orange-700" : "text-rose-700")
            }
          >
            {r.available ? num(r.available) + " en stock" : "En rupture"}
          </span>
          <span className="text-blue-700 flex items-center gap-1 text-xs">
            <span className="hidden sm:inline">Comparer</span>
            <ChevronRight size={16} />
          </span>
        </Link>
      ))}
    </article>
  );
}

export function Dashboard({
  data,
  store,
  pending,
  summary,
}: {
  data: Inventory;
  store: string;
  pending?: number;
  summary?: React.ReactNode;
}) {
  const { rows, stores } = data;
  const day = rows[0]?.day;
  const date = day
    ? new Date(day + "T12:00:00").toLocaleDateString("fr-FR", {
        day: "numeric",
        month: "long",
        year: "numeric",
      })
    : null;
  const critical = rows.filter((r) => r.status === "Critique").length;
  const refs = new Set(rows.map((r) => r.part)).size;
  const gain = data.opportunities[0];
  const cards = [
    [
      "Valeur du stock",
      euro(rows.reduce((s, r) => s + r.physical * r.price, 0)),
      Package,
      "bg-blue-50 text-blue-700",
      "/inventaire",
    ],
    [
      "Alertes critiques",
      num(critical),
      PackageX,
      "bg-rose-50 text-rose-700",
      "/alertes?status=Critique",
    ],
    [
      "Alertes élevées",
      num(rows.filter((r) => r.status === "Élevée").length),
      TriangleAlert,
      "bg-amber-50 text-amber-700",
      "/alertes?status=Élevée",
    ],
    [
      "Stock dormant",
      euro(rows.reduce((s, r) => s + Number(r.locked), 0)),
      Archive,
      "bg-violet-50 text-violet-700",
      "/dormants",
    ],
  ] as const;
  return (
    <>
      <div className="flex justify-between gap-4 flex-wrap items-center">
        <div>
          <h1 className="flex gap-3 items-center mt-0 mb-2">Accueil</h1>
          <div className="text-slate-600">
            {date ? "Votre stock au " + date : "Aucun stock renseigné"} ·{" "}
            {num(refs)} références · {stores.length} magasin
            {stores.length > 1 ? "s" : ""}
          </div>
        </div>
        <Link
          className="flex items-center gap-2 rounded-xl bg-blue-600 text-white px-5 py-3 hover:bg-blue-700 shadow-sm"
          to="/recherche"
        >
          <Search size={18} />
          Chercher une pièce
        </Link>
      </div>
      <div className="grid gap-3 grid-cols-2 xl:grid-cols-4">
        {cards.map(([label, value, Icon, color, to]) => (
          <Link key={label} to={to} className="metric">
            <span className="flex items-center gap-2 text-slate-600 text-xs sm:text-sm">
              <span className={"rounded-lg p-2 " + color}>
                <Icon size={17} />
              </span>
              {label}
              <ArrowUpRight
                size={15}
                className="ml-auto text-slate-400 hidden sm:block"
              />
            </span>
            <strong className="break-words text-lg sm:text-2xl">{value}</strong>
          </Link>
        ))}
      </div>
      {summary}
      <Network data={data} store={store} pending={pending} />
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.7fr)_minmax(280px,1fr)]">
        <PriorityList rows={rows} />
        <div className="grid gap-4 content-start">
          <article>
            <h2>Accès rapide</h2>
            {(
              [
                ["/vehicules", "Trouver les pièces d’un véhicule", CarFront],
                ["/commandes", "Suivre les commandes", ClipboardList],
                ["/transferts", "Consulter les transferts", Truck],
              ] as const
            ).map(([path, label, Icon]) => (
              <Link key={path} to={path} className="priority">
                <Icon className="text-blue-600 shrink-0" size={20} />
                {label}
                <ChevronRight
                  size={16}
                  className="ml-auto shrink-0 text-slate-400"
                />
              </Link>
            ))}
          </article>
          {gain ? (
            <article className="bg-teal-50 border-teal-100">
              <h2 className="text-teal-900">
                {euro(gain.saving)} d’économie possible
              </h2>
              <p>
                Une unité de {gain.part} peut passer de {gain.donor} à{" "}
                {gain.store}.
              </p>
              <Link
                className="text-teal-800"
                to={
                  "/recherche?" +
                  new URLSearchParams({ part: gain.part, store: gain.store })
                }
              >
                Demander un transfert →
              </Link>
            </article>
          ) : (
            <article className="bg-blue-50 border-blue-100">
              <h2>Besoin d’anticiper ?</h2>
              <p>
                Consultez les sorties prévues à 1, 3 et 6 mois pour préparer vos
                commandes.
              </p>
              <Link to="/previsions">Voir les prévisions →</Link>
            </article>
          )}
        </div>
        <article>
          <div className="flex justify-between items-center">
            <h2>Évolution des sorties</h2>
            <ChartNoAxesCombined className="text-blue-600" />
          </div>
          <p>Pièces sorties par période de 30 jours</p>
          <Chart rows={rows} />
        </article>
        <article>
          <h2>État du stock</h2>
          <p>Une ligne par référence et par magasin</p>
          {["Critique", "Élevée", "Modérée", "Stable"].map((status, i) => {
            const count = rows.filter((r) => r.status === status).length;
            return (
              <div key={status} className="mt-5">
                <b className="float-right">{num(count)}</b>
                {status}
                <div className="h-2 mt-2 rounded bg-slate-100">
                  <div
                    className="rounded h-full"
                    style={{
                      width: (100 * count) / (rows.length || 1) + "%",
                      background: ["#e35168", "#fb923c", "#eab649", "#13ae90"][
                        i
                      ],
                    }}
                  />
                </div>
              </div>
            );
          })}
          <Link className="flex gap-2 items-center mt-6" to="/inventaire">
            Explorer l’inventaire <ArrowRight size={16} />
          </Link>
        </article>
      </div>
    </>
  );
}
