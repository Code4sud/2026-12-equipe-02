import type { Draft, Line, Info } from "./purchasing/documents";
import { useEffect, useState } from "react";
import { api, Query, Solution } from "./api";
import type { Order } from "./purchasing/Purchasing";
export const states = {
  pending: "En attente",
  accepted: "Accepté",
  preparing: "En préparation",
  shipped: "Expédié",
  received: "Réceptionné",
  rejected: "Refusé",
  cancelled: "Annulé",
};
export type State = keyof typeof states;
export type Action = Exclude<State, "pending">;
export type Exchange = {
  kind: "reply" | "question" | "offer" | "decline" | "confirm";
  reason: string;
  stamp: string;
  site: string;
  actor: string;
  part?: string;
  qty?: number;
  previous?: number;
  exceptional?: boolean;
};
export type Transfer = {
  version: number;
  messages: Exchange[];
  proposal?: Exchange;
  side: "receiver" | "donor" | "central";
  id: number;
  donor: string;
  receiver: string;
  qty: number;
  part: string;
  request: Query;
  state: State;
  actions: Action[];
  quote: Solution["transfers"][number];
  lines?: Line[];
  timeline: {
    site?: string;
    phone?: string;
    email?: string;
    quantities?: Record<string, number>;
    info?: Info;
    stamp: string;
    state: State;
    actor: string;
    reason: string;
  }[];
};
export type Mail = Record<
  string,
  {
    version: number;
    stamp: string;
    unread: { state: string; actor: string; stamp: string }[];
  }
>;
export function useActivity(login?: string) {
  const [value, set] = useState<{
    login: string;
    orders: Order[];
    drafts: Draft[];
    items: Transfer[];
    mail: Mail;
  }>();
  const [error, fail] = useState("");
  useEffect(() => {
    if (!login) return;
    let active = true,
      revision = "",
      sequence = 0,
      last = 0,
      signature = "";
    const load = async () => {
      last = Date.now();
      const ticket = ++sequence;
      try {
        const [items, orders, drafts, mail] = await Promise.all([
          api<Transfer[]>("transfers"),
          api<Order[]>("orders"),
          api<Draft[]>("drafts"),
          api<Mail>("inbox"),
        ]);
        if (!active || ticket !== sequence) return;
        const next = items.map((t) => t.id + t.state).join("|") + ";";
        if (revision && revision !== next)
          window.dispatchEvent(new Event("inventory-update"));
        revision = next;
        const fingerprint = JSON.stringify([items, orders, drafts, mail]);
        if (signature !== fingerprint) {
          signature = fingerprint;
          set({ login, items, orders, drafts, mail });
        }
        fail("");
      } catch (e) {
        if (active && ticket === sequence) fail(String(e));
      }
    };
    load();
    const refresh = () => {
      if (Date.now() - last > 1500) load();
    };
    const timer = setInterval(() => {
      if (!document.hidden) refresh();
    }, 10000);
    window.addEventListener("orders-updated", load);
    window.addEventListener("focus", refresh);
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener("orders-updated", load);
      window.removeEventListener("focus", refresh);
    };
  }, [login]);
  return { ...(value?.login === login ? value : undefined), error };
}
export function reloadActivity() {
  window.dispatchEvent(new Event("orders-updated"));
}
