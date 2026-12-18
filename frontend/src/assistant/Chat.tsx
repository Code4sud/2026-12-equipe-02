import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  BookOpen,
  Copy,
  Check,
  ArrowRight,
  Bot,
  Mic,
  RotateCcw,
  Send,
  ShieldCheck,
  Sparkles,
  Square,
  X,
} from "lucide-react";
import { api, euro, num, Inventory, Query, Row, Solution } from "../api";
import { Result } from "../Search";
import { AddButton } from "../purchasing/Cart";
import { Guide } from "./Guide";
import "./assistant.css";

type Context = {
  intent: string;
  store: string;
  part: string;
  qty: number | null;
  vehicle: string;
  months: number | null;
};
type Action = {
  kind: "order" | "transfer";
  partner: string;
  part: string;
  query: Query;
  revision: string;
};
type Draft = { to: string; subject: string; body: string; facts: string[]; oreus?: boolean };

export type Reply = {
  intent: string;
  label: string;
  status: string;
  text: string;
  source: "oreus" | "local";
  tokens: number | null;
  note: string;
  as_of: string | null;
  query: Query;
  context: Context;
  lines: string[];
  sources?: string[];
  rewrite_proof?: string;
  chart: {
    title: string;
    unit: "eur" | "nombre" | "jours";
    rows: { label: string; value: number }[];
  } | null;
  links: { label: string; to: string }[];
  suggestions: string[];
  write?: boolean;
  action?: Action;
  table?: { columns: string[]; rows: string[][] };
  draft?: Draft;
  solution?: Solution;
  rows?: Row[];
  clarify?: boolean;
};
type Entry = {
  id: string;
  question: string;
  reply?: Reply;
  error?: string;
  denied?: boolean;
  writing?: boolean;
  dismissed?: boolean;
  added?: boolean;
  typing?: boolean;
};
type Saved = { entries: Entry[]; cut: number };

const MEMORY = 6;
const KEEP = 40;
const BRIEFING = "Briefing du jour";
const key = (login: string) => "stock-ia-assistant:" + login;

function load(login: string): Saved {
  try {
    const saved = JSON.parse(localStorage.getItem(key(login)) || "");
    if (Array.isArray(saved.entries)) return saved;
  } catch {
    /* conversation absente ou illisible */
  }
  return { entries: [], cut: 0 };
}

function save(login: string, value: Saved) {
  const entries = value.entries
    .slice(-KEEP)
    .map((e) => (e.reply ? { ...e, writing: false, typing: false, reply: { ...e.reply, rows: undefined } } : e));
  const cut = Math.max(0, value.cut - (value.entries.length - entries.length));
  try {
    localStorage.setItem(key(login), JSON.stringify({ entries, cut }));
  } catch {
    /* quota dépassé : la conversation reste en mémoire */
  }
}

/** Conversation partagée entre la bulle flottante et la page Assistant. */
function useConversation(login: string) {
  const [state, set] = useState<Saved>(() => load(login));
  const latest = useRef(state);
  useEffect(() => {
    const sync = (e: Event) => {
      if (e instanceof CustomEvent && e.detail === latest) return;
      latest.current = load(login);
      set(latest.current);
    };
    window.addEventListener("assistant-updated", sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("assistant-updated", sync);
      window.removeEventListener("storage", sync);
    };
  }, [login]);
  const update = (change: (s: Saved) => Saved) => {
    latest.current = change(latest.current);
    set(latest.current);
    save(login, latest.current);
    window.dispatchEvent(new CustomEvent("assistant-updated", { detail: latest }));
  };
  return [state, update, latest] as const;
}

function Bars({ chart }: { chart: NonNullable<Reply["chart"]> }) {
  const max = Math.max(1, ...chart.rows.map((r) => Math.abs(Number(r.value))));
  const format = (v: number) =>
    chart.unit === "eur"
      ? euro(v)
      : chart.unit === "jours"
        ? num(Math.round(Number(v))) + " j"
        : num(v);
  return (
    <figure className="chat-chart">
      <figcaption>{chart.title}</figcaption>
      {chart.rows.map((r) => (
        <div className="chat-bar" key={r.label}>
          <span title={r.label}>{r.label}</span>
          <div>
            <i
              style={{ width: (100 * Math.abs(Number(r.value))) / max + "%", minWidth: Number(r.value) ? undefined : 0 }}
            />
          </div>
          <b>{format(r.value)}</b>
        </div>
      ))}
    </figure>
  );
}

/** Affiche progressivement un texte déjà vérifié par le serveur. */
function Typewriter({ text, animate, onDone }: { text: string; animate?: boolean; onDone: () => void }) {
  const words = useMemo(() => text.split(/(\s+)/), [text]);
  const [shown, show] = useState(animate ? 0 : words.length);
  useEffect(() => {
    if (!animate) {
      show(words.length);
      return;
    }
    show(0);
    const timer = window.setInterval(() => {
      show((n) => {
        if (n + 2 >= words.length) {
          window.clearInterval(timer);
          window.setTimeout(onDone, 0);
          return words.length;
        }
        return n + 2;
      });
    }, 35);
    return () => window.clearInterval(timer);
  }, [text, animate]);
  return (
    <>
      {words.slice(0, shown).join("")}
      {shown < words.length && <span className="chat-caret" aria-hidden />}
    </>
  );
}

function Table({ table }: { table: NonNullable<Reply["table"]> }) {
  return (
    <div className="chat-table">
      <table>
        <thead>
          <tr>
            {table.columns.map((c, i) => (
              <th key={i}>{c}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {table.rows.map((row, i) => (
            <tr key={i}>
              {row.map((cell, j) => (j ? <td key={j}>{cell}</td> : <th key={j}>{cell}</th>))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Espaces insécables avant les unités pour éviter « 108 » / « € » sur deux lignes. */
const tidy = (text: string) => text.replace(/(\d) (€|j\b|%|pièces?\b)/g, "$1\u00a0$2");

function DraftCard({ draft, writing }: { draft: Draft; writing?: boolean }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    const text = `Objet : ${draft.subject}\n\n${draft.body}`;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const area = document.createElement("textarea");
      area.value = text;
      document.body.appendChild(area);
      area.select();
      document.execCommand("copy");
      area.remove();
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  }
  return (
    <div className="chat-draft">
      <div className="chat-draft-head">
        <span>
          <b>À :</b> {draft.to} · <b>Objet :</b> {draft.subject}
        </span>
        <button type="button" onClick={copy} disabled={writing}>
          {copied ? <Check size={13} /> : <Copy size={13} />} {copied ? "Copié" : "Copier"}
        </button>
      </div>
      <pre className={writing ? "writing" : ""}>{tidy(draft.body)}</pre>
      <small>
        {draft.oreus ? "Rédigé par Oreus · chiffres vérifiés" : "Modèle calculé à partir des données"} · rien n'est envoyé
        automatiquement
      </small>
    </div>
  );
}

function ActionCard({
  action,
  dismissed,
  added,
  onDismiss,
  onAdded,
}: {
  action: Action;
  dismissed?: boolean;
  added?: boolean;
  onDismiss: () => void;
  onAdded: () => void;
}) {
  if (dismissed) return <div className="chat-action muted">Action annulée.</div>;
  if (added)
    return (
      <div className="chat-action done">
        <Check size={15} /> Ajouté au panier : {action.kind === "transfer" ? "transfert" : "commande"} {action.query.qty} ×{" "}
        {action.part} · {action.partner} → {action.query.store}.{" "}
        <Link to="/panier">Voir le panier →</Link>
      </div>
    );
  return (
    <div className="chat-action">
      <div className="chat-action-title">
        <ShieldCheck size={15} /> Confirmation requise
      </div>
      <div className="chat-action-summary">
        {action.kind === "transfer" ? "Transfert" : "Commande"} · {action.query.qty} ×{" "}
        {action.part} · {action.partner} → {action.query.store}
      </div>
      <div className="chat-action-buttons">
        <AddButton
          label="Confirmer l’ajout au panier"
          query={action.query}
          revision={action.revision}
          partner={action.partner}
          kind={action.kind}
          part={action.part}
          onAdded={onAdded}
        />
        <button type="button" className="chat-cancel" onClick={onDismiss}>
          Annuler
        </button>
      </div>
    </div>
  );
}

function Answer({
  entry,
  last,
  compact,
  onAsk,
  onNavigate,
  onDismiss,
  onAdded,
  onTyped,
  onGuide,
}: {
  entry: Entry;
  last: boolean;
  compact: boolean;
  onAsk: (q: string) => void;
  onNavigate?: () => void;
  onDismiss: () => void;
  onTyped: () => void;
  onAdded: () => void;
  onGuide: () => void;
}) {
  const r = entry.reply!;
  const details = r.lines.filter((l) => l !== r.text);
  return (
    <div className="chat-msg bot">
      <div className="chat-avatar" aria-hidden>
        <Bot size={16} />
      </div>
      <div className="chat-bubble">
        <div className="chat-meta">
          <span className={"chat-tag " + r.intent}>{r.label}</span>
          {r.source === "oreus" && (
            <span className="chat-tag oreus" title={r.status}>
              <Sparkles size={11} /> Rédigé par Oreus · chiffres vérifiés
            </span>
          )}
          {r.as_of && <span>Données du {new Date(r.as_of).toLocaleDateString("fr-FR")}</span>}
        </div>
        {r.note && <div className="chat-note">↺ {r.note}</div>}
        <div className={"chat-text" + (entry.writing ? " writing" : "")} aria-label={r.text}>
          <Typewriter text={tidy(r.text)} animate={entry.typing} onDone={onTyped} />
        </div>
        {entry.writing && (
          <div className="chat-writing">
            <Sparkles size={12} /> Oreus reformule la réponse…
          </div>
        )}
        {r.action && (
          <ActionCard
            action={r.action}
            dismissed={entry.dismissed}
            added={entry.added}
            onDismiss={onDismiss}
            onAdded={onAdded}
          />
        )}
        {r.draft && <DraftCard draft={r.draft} writing={entry.writing} />}
        {r.table && <Table table={r.table} />}
        {r.chart && <Bars chart={r.chart} />}
        {details.length > 0 && (
          <details className="chat-details" open={r.intent === "ecran" || (!compact && details.length <= 4)}>
            <summary>Détails et calculs ({details.length})</summary>
            <ul>
              {details.map((l, i) => (
                <li key={i}>{l}</li>
              ))}
            </ul>
            <small>
              {r.status}
              {r.tokens ? ` · ${r.tokens} jetons` : ""}
            </small>
          </details>
        )}
        {!!r.sources?.length && (
          <details className="chat-details">
            <summary>Données sources</summary>
            <ul>{r.sources.map((file) => <li key={file}>{file}</li>)}</ul>
          </details>
        )}
        {r.solution && !r.action && (
          <details className="chat-details chat-actions">
            <summary>Agir depuis la conversation : panier, transfert, commande</summary>
            <Result
              allow={false}
              message={{
                question: entry.question,
                query: r.query,
                intent: "recherche",
                status: r.status,
                solution: r.solution,
              }}
            />
          </details>
        )}
        {r.intent === "aide" && (
          <button type="button" className="chat-guide-btn" onClick={onGuide}>
            <BookOpen size={14} /> Voir le guide illustré
          </button>
        )}
        {r.links.length > 0 && (
          <div className="chat-links">
            {r.links.map((l) => (
              <Link key={l.to + l.label} to={l.to} onClick={onNavigate}>
                {l.label} <ArrowRight size={13} />
              </Link>
            ))}
          </div>
        )}
        {last && r.suggestions.length > 0 && (
          <div className="chat-chips">
            {r.suggestions.map((s) => (
              <button type="button" key={s} onClick={() => onAsk(s)}>
                {s}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

type Recognizer = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void;
  onstart: () => void;
  onend: () => void;
  onerror: (e: { error: string }) => void;
  start: () => void;
  stop: () => void;
  abort: () => void;
};
const Speech = (
  window as unknown as { SpeechRecognition?: new () => Recognizer; webkitSpeechRecognition?: new () => Recognizer }
);
const Recognition = Speech.SpeechRecognition || Speech.webkitSpeechRecognition;
const WINDOWS_TIP = "Astuce : la dictée Windows marche partout, cliquez dans la zone de saisie puis appuyez sur Windows + H.";

/** Message clair pour chaque échec de la dictée du navigateur. */
function voiceError(code: string) {
  switch (code) {
    case "not-allowed":
    case "NotAllowedError":
    case "SecurityError":
      return "Le micro est bloqué pour ce site. Cliquez sur le cadenas à gauche de l'adresse, autorisez le micro, puis réessayez.";
    case "service-not-allowed":
      return "Ce navigateur bloque son service de dictée (c'est le cas de Brave, par exemple). Utilisez Chrome ou Edge. " + WINDOWS_TIP;
    case "audio-capture":
    case "NotFoundError":
    case "NotReadableError":
      return "Aucun micro utilisable n'a été trouvé. Vérifiez qu'il est branché et qu'aucune autre application ne l'utilise.";
    case "network":
      return "Le service de dictée du navigateur est injoignable : il demande une connexion Internet (il passe par les serveurs de Google ou Microsoft). " + WINDOWS_TIP;
    case "no-speech":
      return "Je n'ai rien entendu. Cliquez sur le micro puis parlez tout de suite.";
    case "language-not-supported":
      return "Le français n'est pas pris en charge par la dictée de ce navigateur. " + WINDOWS_TIP;
    default:
      return "La dictée n'a pas pu démarrer (" + code + "). " + WINDOWS_TIP;
  }
}

export function Chat({
  data,
  store,
  compact = false,
  onNavigate,
  onClose,
}: {
  data: Inventory;
  store: string;
  compact?: boolean;
  onNavigate?: () => void;
  onClose?: () => void;
}) {
  const [{ entries, cut }, update, latest] = useConversation(data.user.login);
  const [question, ask] = useState("");
  const [busy, wait] = useState(false);
  const [listening, listen] = useState(false);
  const recognizer = useRef<Recognizer | null>(null);
  const [voiceNote, setVoiceNote] = useState("");
  const [micName, setMicName] = useState("");
  const [micLevel, setMicLevel] = useState(0);
  useEffect(() => () => recognizer.current?.abort(), []);
  const log = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const briefed = useRef(false);
  const location = useLocation();
  const pagePart = new URLSearchParams(location.search).get("part") || "";

  const starters = useMemo(() => {
    const critical = data.rows.find((r) => r.status === "Critique");
    return [
      BRIEFING,
      "Quelles sont les ruptures critiques ?",
      critical
        ? `Quelle solution pour 4 ${critical.part} à ${critical.store} ?`
        : "Quel fournisseur choisir ?",
      "Quels stocks dorment depuis 6 mois ?",
      "Que sais-tu faire ?",
    ];
  }, [data]);

  useEffect(() => {
    log.current?.scrollTo({ top: log.current.scrollHeight, behavior: "smooth" });
  }, [entries.length, busy]);
  useEffect(() => {
    input.current?.focus();
    if (!briefed.current && !latest.current.entries.length) {
      briefed.current = true;
      send(BRIEFING);
    }
    return () => recognizer.current?.stop();
  }, []);

  const context = [...entries.slice(cut)].reverse().find((e) => e.reply)?.reply?.context;
  const patch = (id: string, change: (e: Entry) => Entry) =>
    update((s) => ({ ...s, entries: s.entries.map((e) => (e.id === id ? change(e) : e)) }));

  async function polish(id: string, q: string, reply: Reply) {
    patch(id, (e) => ({ ...e, writing: true }));
    try {
      const context = Object.fromEntries(
        Object.entries(reply.context).filter(([, v]) => v !== null && v !== ""),
      );
      const draft = reply.draft;
      const written = await api<{ text: string | null; status: string; tokens: number | null }>(
        "assistant/write",
        draft
          ? { question: q, context, facts: draft.facts.slice(0, 14), kind: "message", proof: reply.rewrite_proof }
          : { question: q, context, facts: reply.lines.slice(0, 14), proof: reply.rewrite_proof },
      );
      if (draft) {
        patch(id, (e) =>
          e.reply?.draft
            ? {
                ...e,
                writing: false,
                reply: {
                  ...e.reply,
                  status: written.status,
                  tokens: (e.reply.tokens || 0) + (written.tokens || 0) || null,
                  draft: written.text ? { ...e.reply.draft, body: written.text, oreus: true } : e.reply.draft,
                },
              }
            : e,
        );
        return;
      }
      patch(id, (e) =>
        e.reply
          ? {
              ...e,
              writing: false,
              reply: {
                ...e.reply,
                status: written.status,
                tokens: (e.reply.tokens || 0) + (written.tokens || 0) || null,
                ...(written.text ? { text: written.text, source: "oreus" as const } : {}),
              },
              typing: !!written.text,
            }
          : e,
      );
    } catch {
      patch(id, (e) => ({ ...e, writing: false }));
    }
  }

  const [guide, setGuide] = useState(false);

  async function send(text: string, retry?: string) {
    const q = text.trim();
    if (q.length < 2 || busy) return;
    const base = latest.current.entries.filter((e) => e.id !== retry);
    const start = latest.current.cut;
    const history = base
      .slice(start)
      .filter((e) => e.reply)
      .slice(-MEMORY)
      .map((e) =>
        Object.fromEntries(
          Object.entries({ question: e.question.slice(0, 500), ...e.reply!.context }).filter(
            ([, v]) => v !== null && v !== "",
          ),
        ),
      );
    const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    update((s) => ({ ...s, entries: [...base, { id, question: q }] }));
    ask("");
    wait(true);
    try {
      const reply = await api<Reply>("assistant", { question: q, history, store, part: pagePart, page: location.pathname });
      patch(id, (e) => ({ ...e, reply }));
      wait(false);
      if (reply.write) polish(id, q, reply);
    } catch (err) {
      const message = String(err).replace(/^Error: /, "");
      patch(id, (e) => ({
        ...e,
        error: /non autorisé/i.test(message)
          ? `Votre compte donne accès aux données de ${store || "votre magasin"} uniquement. Reformulez la question pour ce magasin.`
          : message,
        denied: /non autorisé/i.test(message),
      }));
      wait(false);
    } finally {
      input.current?.focus();
    }
  }

  const sendRef = useRef(send);
  sendRef.current = send;

  async function dictate() {
    if (listening) {
      recognizer.current?.stop();
      return;
    }
    setVoiceNote("");
    if (!Recognition) {
      setVoiceNote(
        "Ce navigateur ne propose pas la dictée (Firefox ou Safari, par exemple). Utilisez Chrome ou Edge. " + WINDOWS_TIP,
      );
      input.current?.focus();
      return;
    }
    // Brave expose l'API mais ne fournit pas le service : l'erreur serait « network ».
    const brave = (navigator as Navigator & { brave?: { isBrave: () => Promise<boolean> } }).brave;
    if (brave && (await brave.isBrave().catch(() => false))) {
      setVoiceNote(
        "Brave ne fournit pas de service de dictée. Ouvrez l'application dans Edge ou Chrome pour utiliser le micro. " +
          WINDOWS_TIP,
      );
      input.current?.focus();
      return;
    }
    if (!window.isSecureContext) {
      setVoiceNote("La dictée demande une adresse sécurisée : ouvrez l'application sur http://127.0.0.1:5180 ou http://localhost:5180.");
      return;
    }
    // Ouvre le micro nous-mêmes : erreur plus précise, nom du micro et jauge de niveau.
    let stream: MediaStream | null = null;
    let peak = 0;
    let stopMeter = () => {};
    if (navigator.mediaDevices?.getUserMedia) {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      } catch (err) {
        setVoiceNote(voiceError((err as DOMException).name || "inconnu"));
        return;
      }
      const track = stream.getAudioTracks()[0];
      setMicName(track?.label || "micro par défaut");
      try {
        const audio = new AudioContext();
        const analyser = audio.createAnalyser();
        analyser.fftSize = 512;
        audio.createMediaStreamSource(stream).connect(analyser);
        const samples = new Uint8Array(analyser.fftSize);
        let frame = 0;
        let last = 0;
        const tick = (now: number) => {
          analyser.getByteTimeDomainData(samples);
          let sum = 0;
          for (const v of samples) sum += ((v - 128) / 128) ** 2;
          const rms = Math.sqrt(sum / samples.length);
          peak = Math.max(peak, rms);
          if (now - last > 80) {
            setMicLevel(Math.min(1, rms * 6));
            last = now;
          }
          frame = requestAnimationFrame(tick);
        };
        frame = requestAnimationFrame(tick);
        stopMeter = () => {
          cancelAnimationFrame(frame);
          audio.close().catch(() => {});
        };
      } catch {
        /* jauge facultative */
      }
    }
    const release = () => {
      stopMeter();
      stream?.getTracks().forEach((t) => t.stop());
      setMicLevel(0);
      setMicName("");
    };
    // Une « séance » d'écoute : Edge coupe souvent la reconnaissance après un court
    // instant ; on la relance tant que l'utilisateur n'a rien dit, jusqu'à 10 s.
    const GIVE_UP = 10000;
    const SILENCE = 1500;
    const started = Date.now();
    const done: string[] = [];
    let partial = "";
    let failed = false;
    let stopped = false;
    let silence = 0;
    let current: Recognizer | null = null;
    const text = () => [...done, partial].join(" ").replace(/\s+/g, " ").trim();
    const micLabel = () => stream?.getAudioTracks()[0]?.label || "par défaut";

    const guard = window.setInterval(() => {
      const waited = Date.now() - started;
      if ((waited > GIVE_UP && !text()) || waited > 30000) current?.stop();
    }, 500);

    const finish = () => {
      window.clearInterval(guard);
      window.clearTimeout(silence);
      release();
      listen(false);
      recognizer.current = null;
      if (failed) return;
      const heard = text();
      if (heard.length >= 2) {
        sendRef.current(heard);
        return;
      }
      if (peak < 0.02)
        setVoiceNote(
          `Le micro « ${micLabel()} » ne capte aucun son. Choisissez le bon micro (cadenas à gauche de l'adresse › Autorisations, ` +
            "ou Paramètres Windows › Son › Entrée) et vérifiez qu'il n'est pas coupé. " + WINDOWS_TIP,
        );
      else if (!stopped)
        setVoiceNote(
          "Je n'ai reconnu aucune phrase en 10 secondes. Parlez distinctement, près du micro, puis faites une courte pause à la fin. " +
            WINDOWS_TIP,
        );
    };

    const stopSoon = () => {
      window.clearTimeout(silence);
      silence = window.setTimeout(() => {
        stopped = true;
        current?.stop();
      }, SILENCE);
    };

    const begin = () => {
      const r = new Recognition!();
      current = r;
      r.lang = "fr-FR";
      r.interimResults = true;
      r.continuous = true;
      r.onstart = () => listen(true);
      r.onresult = (e) => {
        const finals: string[] = [];
        let interim = "";
        for (const x of Array.from(e.results)) {
          if (x.isFinal) finals.push(x[0].transcript);
          else interim += x[0].transcript;
        }
        partial = [...finals, interim].join(" ");
        ask(text());
        stopSoon();
      };
      r.onerror = (e) => {
        if (e.error === "no-speech" || e.error === "aborted") return; // géré à la fin
        failed = true;
        setVoiceNote(voiceError(e.error));
      };
      r.onend = () => {
        if (partial.trim()) done.push(partial.trim());
        partial = "";
        const waited = Date.now() - started;
        if (!failed && !stopped && !text() && waited < GIVE_UP) {
          try {
            begin();
            return;
          } catch {
            /* on termine ci-dessous */
          }
        }
        finish();
      };
      r.start();
    };

    recognizer.current = {
      stop: () => {
        stopped = true;
        current?.stop();
      },
      abort: () => {
        stopped = true;
        failed = true;
        current?.abort();
      },
    } as Recognizer;
    try {
      begin();
    } catch (err) {
      window.clearInterval(guard);
      release();
      recognizer.current = null;
      setVoiceNote(voiceError((err as DOMException).name || "inconnu"));
    }
  }

  return (
    <div className={"chat" + (compact ? " compact" : "")}>
      <div className="chat-head">
        <div className="chat-avatar" aria-hidden>
          <Bot size={18} />
        </div>
        <div>
          <b>Assistant STOCK-IA</b>
          <small>{store ? store + " · " : ""}Chiffres calculés sur les données du stock</small>
        </div>
        <button type="button" className="chat-guide-btn" onClick={() => setGuide(true)} title="Tout ce que l'assistant sait faire">
          <BookOpen size={14} /> Guide
        </button>
        <button
          type="button"
          className="chat-icon"
          title="Nouvelle conversation"
          aria-label="Nouvelle conversation"
          disabled={!entries.length || busy}
          onClick={() => update(() => ({ entries: [], cut: 0 }))}
        >
          <RotateCcw size={16} />
        </button>
        {onClose && (
          <button type="button" className="chat-icon" aria-label="Fermer l’assistant" onClick={onClose}>
            <X size={18} />
          </button>
        )}
      </div>
      <div className="chat-log" ref={log} aria-live="polite">
        {!entries.length && (
          <div className="chat-empty">
            <Bot size={34} />
            <b>Bonjour, que cherchez-vous ?</b>
            <p>
              Stock, solution d’approvisionnement, fournisseurs, équivalences, ruptures, dormants ou
              prévisions. Je garde le fil de la conversation : enchaînez avec « et pour MAG_02 ? ».
            </p>
            <div className="chat-chips">
              {starters.map((s) => (
                <button type="button" key={s} onClick={() => send(s)}>
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}
        {entries.map((e, i) => (
          <div key={e.id}>
            {i === cut && cut > 0 && <div className="chat-cut">Nouveau contexte</div>}
            <div className="chat-msg user">
              <div className="chat-bubble">{e.question}</div>
            </div>
            {e.reply ? (
              <Answer
                entry={e}
                last={i === entries.length - 1 && !busy}
                compact={compact}
                onAsk={(q) => send(q)}
                onNavigate={onNavigate}
                onDismiss={() => patch(e.id, (x) => ({ ...x, dismissed: true }))}
                onTyped={() => patch(e.id, (x) => ({ ...x, typing: false }))}
                onAdded={() => patch(e.id, (x) => ({ ...x, added: true }))}
                onGuide={() => setGuide(true)}
              />
            ) : e.error ? (
              <div className="chat-msg bot">
                <div className="chat-avatar" aria-hidden>
                  <Bot size={16} />
                </div>
                <div className="chat-bubble error">
                  {e.error}
                  {i === entries.length - 1 && !e.denied && (
                    <button type="button" className="chat-retry" onClick={() => send(e.question, e.id)}>
                      Réessayer
                    </button>
                  )}
                </div>
              </div>
            ) : null}
          </div>
        ))}
        {busy && (
          <div className="chat-msg bot" role="status">
            <div className="chat-avatar" aria-hidden>
              <Bot size={16} />
            </div>
            <div className="chat-bubble chat-typing" aria-label="Consultation des données">
              <i />
              <i />
              <i />
            </div>
          </div>
        )}
      </div>
      {context && (context.part || context.store || context.qty) && (
        <div className="chat-context">
          <span>
            Contexte ·{" "}
            {[context.store, context.part, context.qty && "× " + context.qty]
              .filter(Boolean)
              .join(" · ")}
          </span>
          <button type="button" onClick={() => update((s) => ({ ...s, cut: s.entries.length }))}>
            Oublier
          </button>
        </div>
      )}
      {listening && (
        <div className="chat-voice-live" role="status">
          <Mic size={14} />
          <span>
            Parlez maintenant{micName ? ` · ${micName}` : ""}
          </span>
          <i className="chat-meter" aria-label="Niveau du micro">
            <b style={{ width: Math.round(micLevel * 100) + "%" }} />
          </i>
        </div>
      )}
      {voiceNote && (
        <div className="chat-voice-note" role="alert">
          <Mic size={14} />
          <span>{voiceNote}</span>
          <button type="button" aria-label="Fermer le message" onClick={() => setVoiceNote("")}>
            <X size={14} />
          </button>
        </div>
      )}
      <form
        className="chat-input"
        onSubmit={(e) => {
          e.preventDefault();
          send(question);
        }}
      >
        <textarea
          ref={input}
          rows={1}
          maxLength={500}
          aria-label="Votre question"
          placeholder={listening ? "Je vous écoute…" : "Posez une question…"}
          value={question}
          onChange={(e) => ask(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              send(question);
            }
          }}
        />
        <button
          type="button"
          className={"chat-mic" + (listening ? " on" : "")}
          aria-label={listening ? "Arrêter la dictée" : "Dicter la question"}
          title={listening ? "Arrêter la dictée" : "Dicter la question"}
          onClick={dictate}
        >
          {listening ? <Square size={14} /> : <Mic size={16} />}
        </button>
        <button type="submit" aria-label="Envoyer" disabled={busy || question.trim().length < 2}>
          <Send size={16} />
        </button>
      </form>
      {guide && (
        <Guide
          store={store}
          stores={data.stores}
          central={!data.user.store}
          onClose={() => setGuide(false)}
          onTry={(q) => {
            setGuide(false);
            send(q);
          }}
        />
      )}
    </div>
  );
}

/** Bulle flottante disponible sur toutes les pages. */
export function ChatWidget({ data, store }: { data: Inventory; store: string }) {
  const [open, toggle] = useState(false);
  useEffect(() => {
    const close = (e: KeyboardEvent) => e.key === "Escape" && toggle(false);
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, []);
  return (
    <>
      {open && (
        <div className="chat-panel" role="dialog" aria-label="Assistant STOCK-IA">
          <Chat
            data={data}
            store={store}
            compact
            onClose={() => toggle(false)}
            onNavigate={() => toggle(false)}
          />
        </div>
      )}
      <button
        type="button"
        className="chat-launcher"
        aria-expanded={open}
        aria-label={open ? "Fermer l’assistant" : "Ouvrir l’assistant"}
        onClick={() => toggle(!open)}
      >
        {open ? <X size={24} /> : <Bot size={26} />}
      </button>
    </>
  );
}
