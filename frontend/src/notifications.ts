import type { Mail, Transfer } from "./flow";
import type { Order } from "./purchasing/Purchasing";

const labels = {
  accepted: "Demande reçue",
  preparing: "À préparer",
  shipped: "À expédier",
  received: "Livraison à confirmer",
};
export function notifications(
  items: Transfer[],
  orders: Order[],
  source: Mail | undefined,
  store: string,
  central: boolean,
) {
  const mail: Mail = {};
  const counters: Record<string, number> = {
    reception: 0,
    transferts: 0,
    commandes: 0,
  };
  const links: { to: string; label: string; stamp: string }[] = [];
  for (const t of items) {
    const key = "t" + t.id,
      entry = source?.[key];
    const refused = t.state === "rejected" && t.side === "receiver";
    const unread = (entry?.unread || []).filter((e) =>
      refused
        ? e.state === "rejected"
        : !central &&
          !["received", "rejected", "cancelled"].includes(t.state) &&
          ["reply", "question", "offer", "decline", "confirm"].includes(
            e.state,
          ),
    );
    if (entry) mail[key] = { ...entry, unread };
    const messages = refused ? 0 : unread.length;
    counters.reception += messages;
    const action = t.actions.find((a) => a !== "cancelled");
    const request =
      t.state === "pending" &&
      !t.proposal &&
      (!store || store === t.donor) &&
      !!action;
    if (request) counters.transferts++;
    const proposal = t.proposal && t.side === "receiver";
    const task = proposal
      ? "Proposition à examiner"
      : request
        ? "Demande reçue"
        : action && action !== "accepted" && action !== "rejected"
          ? labels[action]
          : "";
    if (!task && !unread.length) continue;
    const notice = messages
      ? messages + " message" + (messages > 1 ? "s" : "")
      : refused
        ? "Demande refusée"
        : "";
    links.push({
      to:
        "/reception?id=" +
        t.id +
        (messages || proposal ? "#discussion" : refused ? "#refus" : ""),
      label: [task, notice, "#" + t.id + " · " + t.part]
        .filter(Boolean)
        .join(" · "),
      stamp: entry?.stamp || "",
    });
  }
  for (const o of orders) {
    const key = "o" + o.id,
      entry = source?.[key];
    if (entry) mail[key] = { ...entry, unread: [] };
    if (central && o.state === "En attente" && (!store || store === o.store)) {
      counters.commandes++;
      links.push({
        to: "/commandes?id=" + o.id,
        label: "Commande à valider · #" + o.id + " · " + o.store,
        stamp: o.stamp,
      });
    }
  }
  return {
    mail: source ? mail : undefined,
    counters,
    links: links.sort((a, b) => b.stamp.localeCompare(a.stamp)),
  };
}
