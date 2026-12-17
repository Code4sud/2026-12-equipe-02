import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import {
  ArrowRight,
  BookOpen,
  CarFront,
  Columns3,
  FlaskConical,
  HelpCircle,
  Lightbulb,
  Mail,
  Mic,
  PackageSearch,
  PiggyBank,
  ShoppingCart,
  Siren,
  Sun,
  X,
} from "lucide-react";

/** Ce que la réponse contient en plus du texte, dessiné en miniature. */
type Extra = "bars" | "table" | "confirm" | "draft" | "links" | "steps";

type Feature = {
  id: string;
  icon: typeof Sun;
  tone: string;
  title: string;
  what: string;
  user: string;
  bot: string;
  extra?: Extra;
  tries: string[];
  central?: boolean;
};

function features(store: string, other: string, central: boolean): Feature[] {
  const list: Feature[] = [
    {
      id: "briefing",
      icon: Sun,
      tone: "amber",
      title: "Le point du jour",
      what: "Un résumé à l'ouverture : articles critiques, transferts qui font économiser, stock qui dort, risques du mois.",
      user: "Briefing du jour",
      bot: "10 articles critiques, dont 3 en rupture à MAG_01. Trois transferts éviteraient 46 € d'achat.",
      extra: "bars",
      tries: ["Briefing du jour"],
    },
    {
      id: "recherche",
      icon: PackageSearch,
      tone: "blue",
      title: "Trouver une pièce",
      what: "Le bot cherche dans l'ordre : votre stock, un autre magasin qui peut céder, puis le meilleur fournisseur.",
      user: "Il me faut 4 plaquettes de frein avant",
      bot: "Transfert de M101 depuis MAG_03 : 3 j, 8 € d'expédition, soit 108 € d'achat évité.",
      extra: "bars",
      tries: [`Il me faut 4 M100 pour ${store}`, "Quel fournisseur pour 4 A200 ?"],
    },
    {
      id: "pourquoi",
      icon: HelpCircle,
      tone: "violet",
      title: "Comprendre la décision",
      what: "Demandez « pourquoi ? » : le bot détaille chaque étape avec les vrais calculs.",
      user: "Pourquoi ce choix ?",
      bot: "MAG_03 a 27 disponibles, moins sa sécurité = 26 cessibles. L'envoi coûte 8 € contre 116 € à l'achat.",
      extra: "steps",
      tries: ["Pourquoi ce choix ?"],
    },
    {
      id: "scenario",
      icon: FlaskConical,
      tone: "violet",
      title: "Simuler « et si… »",
      what: "Testez une hypothèse sans rien modifier : un magasin indisponible, un fournisseur en moins, une autre quantité.",
      user: "Et si MAG_03 ne pouvait pas céder ?",
      bot: "La solution passe au fournisseur F3 : 116 € au lieu de 8 €, soit +108 €. Simulation uniquement.",
      extra: "bars",
      tries: ["Et si MAG_03 ne pouvait pas céder ?", "Et si j'en voulais 30 ?", "Et sans transfert ?"],
    },
    {
      id: "comparaison",
      icon: Columns3,
      tone: "blue",
      title: "Comparer",
      what: "Deux magasins ou deux références côte à côte, dans un tableau.",
      user: central ? "Compare MAG_01 et MAG_02" : "M100 ou M101 ?",
      bot: central
        ? "MAG_01 est le plus exposé : 5 articles critiques contre 3."
        : "Elles sont équivalentes ; aucune n'est disponible chez vous.",
      extra: "table",
      tries: central ? [`Compare ${store} et ${other}`, "M100 ou M101 ?"] : ["M100 ou M101 ?"],
    },
    {
      id: "action",
      icon: ShoppingCart,
      tone: "green",
      title: "Agir depuis le chat",
      what: "Le bot prépare la ligne de panier. Rien ne part sans votre clic sur « Confirmer ».",
      user: "Ajoute-le au panier",
      bot: "Transfert · 4 × M101 · MAG_03 → MAG_01. Confirmez pour l'ajouter au panier.",
      extra: "confirm",
      tries: ["Ajoute-le au panier", "Commande plutôt chez F2"],
    },
    {
      id: "message",
      icon: Mail,
      tone: "green",
      title: "Rédiger un message",
      what: "Une demande à un magasin, une commande fournisseur ou une relance, prête à copier.",
      user: "Rédige la demande à MAG_03",
      bot: "Bonjour MAG_03, MAG_01 a besoin de 4 × M101 (rupture critique)…",
      extra: "draft",
      tries: ["Rédige la demande à MAG_03", "Écris un message de commande au fournisseur"],
    },
    {
      id: "alertes",
      icon: Siren,
      tone: "red",
      title: "Ruptures, dormants, prévisions",
      what: "Les articles à risque, l'argent qui dort en rayon et la consommation des prochains mois.",
      user: "Quelles ruptures critiques ?",
      bot: "5 articles critiques à MAG_01, dont M100, M101 et A200 à 0 disponible.",
      extra: "links",
      tries: [`Quelles ruptures critiques à ${store} ?`, "Quels stocks dorment ?", "Prévision de M100 à 3 mois ?"],
    },
    {
      id: "vehicule",
      icon: CarFront,
      tone: "amber",
      title: "Par véhicule",
      what: "Les pièces compatibles avec un véhicule et leur stock dans chaque magasin.",
      user: "J'ai une V3 à réparer",
      bot: "4 pièces compatibles ; A200 et A500 manquent à MAG_01.",
      extra: "table",
      tries: [`J'ai une V3 à réparer à ${store}`, "Pièces en rupture pour le V1 ?"],
    },
    {
      id: "suivi",
      icon: PiggyBank,
      tone: "green",
      title: "Suivi et économies",
      what: "Où en sont vos transferts et commandes, et combien les transferts ont fait économiser.",
      user: "Combien a-t-on économisé ?",
      bot: "Réalisé, en cours et encore à saisir : 46 € d'achats évitables.",
      extra: "bars",
      tries: ["Où en sont mes demandes ?", "Combien a-t-on économisé grâce aux transferts ?"],
    },
    {
      id: "ecran",
      icon: BookOpen,
      tone: "blue",
      title: "Comprendre l'écran",
      what: "Le bot sait quelle page est ouverte et explique ses colonnes avec un exemple réel.",
      user: "C'est quoi la colonne cessible ?",
      bot: "Ce qu'un magasin peut donner sans passer sous sa sécurité : disponible − sécurité.",
      tries: ["Explique-moi cette page", "C'est quoi la colonne cessible ?"],
    },
  ];
  return list;
}

const TIPS = [
  { icon: Lightbulb, text: "Enchaînez sans tout répéter : « Et pour MAG_02 ? », « Et pour 10 ? », « Le moins cher ? »." },
  { icon: Lightbulb, text: "Les fautes passent : « plaquete m 100 mag1 » est compris." },
  { icon: Mic, text: "Cliquez sur le micro pour dicter (Chrome ou Edge), ou utilisez Windows + H dans la zone de saisie." },
  { icon: Lightbulb, text: "Les liens en bas des réponses ouvrent la bonne page, déjà filtrée." },
];

function Mini({ extra }: { extra?: Extra }) {
  if (extra === "bars")
    return (
      <div className="botguide-mini bars" aria-hidden>
        <i style={{ width: "92%" }} />
        <i style={{ width: "64%" }} />
        <i style={{ width: "28%" }} />
      </div>
    );
  if (extra === "table")
    return (
      <div className="botguide-mini table" aria-hidden>
        {Array.from({ length: 9 }, (_, i) => (
          <i key={i} className={i < 3 ? "head" : ""} />
        ))}
      </div>
    );
  if (extra === "confirm")
    return (
      <div className="botguide-mini confirm" aria-hidden>
        <span>Confirmer l'ajout</span>
        <em>Annuler</em>
      </div>
    );
  if (extra === "draft")
    return (
      <div className="botguide-mini draft" aria-hidden>
        <span>À : MAG_03</span>
        <em>Copier</em>
      </div>
    );
  if (extra === "steps")
    return (
      <div className="botguide-mini steps" aria-hidden>
        <span>1 · Stock local</span>
        <span>2 · Autres magasins</span>
        <span>3 · Fournisseurs</span>
      </div>
    );
  if (extra === "links")
    return (
      <div className="botguide-mini links" aria-hidden>
        <span>Voir les ruptures →</span>
        <span>Stocks dormants →</span>
      </div>
    );
  return null;
}

export function Guide({
  store,
  stores,
  central,
  onTry,
  onClose,
}: {
  store: string;
  stores: string[];
  central: boolean;
  onTry: (question: string) => void;
  onClose: () => void;
}) {
  const mine = store || stores[0] || "MAG_01";
  const other = stores.find((s) => s !== mine) || "MAG_02";
  const list = useMemo(() => features(mine, other, central), [mine, other, central]);
  const [focus, setFocus] = useState("");
  useEffect(() => {
    const close = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [onClose]);
  const shown = focus ? list.filter((f) => f.id === focus) : list;
  return createPortal(
    <div className="botguide-backdrop" onClick={onClose}>
      <div className="botguide" role="dialog" aria-modal="true" aria-label="Guide de l'assistant" onClick={(e) => e.stopPropagation()}>
        <div className="botguide-head">
          <div>
            <h2>Ce que l'assistant sait faire</h2>
            <p>
              Posez vos questions comme à un collègue. Les chiffres viennent toujours de vos données de stock. Cliquez sur
              un exemple pour l'essayer.
            </p>
          </div>
          <button type="button" className="chat-icon" aria-label="Fermer le botguide" onClick={onClose}>
            <X size={18} />
          </button>
        </div>
        <div className="botguide-filter" role="tablist">
          <button type="button" className={!focus ? "on" : ""} onClick={() => setFocus("")}>
            Tout
          </button>
          {list.map((f) => (
            <button key={f.id} type="button" className={focus === f.id ? "on" : ""} onClick={() => setFocus(f.id)}>
              <f.icon size={13} /> {f.title}
            </button>
          ))}
        </div>
        <div className="botguide-body">
          <div className="botguide-grid">
            {shown.map((f) => (
              <article key={f.id} className={"botguide-card " + f.tone}>
                <div className="botguide-card-title">
                  <span className="botguide-icon">
                    <f.icon size={18} />
                  </span>
                  <h3>{f.title}</h3>
                </div>
                <p className="botguide-what">{f.what}</p>
                <div className="botguide-demo" aria-label="Exemple d'échange">
                  <div className="botguide-user">{f.user}</div>
                  <div className="botguide-bot">
                    {f.bot}
                    <Mini extra={f.extra} />
                  </div>
                </div>
                <div className="botguide-tries">
                  {f.tries.map((q) => (
                    <button key={q} type="button" onClick={() => onTry(q)}>
                      {q} <ArrowRight size={13} />
                    </button>
                  ))}
                </div>
              </article>
            ))}
          </div>
          <div className="botguide-tips">
            <h3>Astuces</h3>
            <ul>
              {TIPS.map((t) => (
                <li key={t.text}>
                  <t.icon size={15} /> {t.text}
                </li>
              ))}
            </ul>
            <p className="botguide-safe">
              Le bot ne modifie jamais rien tout seul : chaque ajout au panier demande votre confirmation, et un
              responsable de magasin ne voit que les données de son magasin.
            </p>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
