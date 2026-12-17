import type { Query, Solution } from "../api";
import type { Order } from "./Purchasing";
import { states, type Transfer } from "../flow";
export type Line = {
  part: string;
  label?: string;
  request: Query;
  choice?: string;
  day?: string;
  offer?: Solution["suppliers"][number];
  quote?: Transfer["quote"];
};
export type Info = {
  note?: string;
  priority?: string;
  desired?: string | null;
  reason?: string;
};
export type Draft = {
  id: number;
  version: number;
  owner: string;
  stamp: string;
  partner: string;
  store: string;
  kind: "order" | "transfer";
  lines: Line[];
  info: Info;
};
export type Doc = Omit<Draft, "version"> & {
  status?: string;
  review?: string;
  messages?: Transfer["messages"];
  timeline?: Transfer["timeline"];
};
export function orderDoc(o: Order): Doc {
  return {
    ...o,
    kind: "order",
    partner: o.details.offer.supplier,
    owner: o.actor,
    status: o.state,
    info: o.details.info || {},
    review: o.reviewer ? o.reviewer + " · " + date(o.details.reviewedAt) : "",
    lines: o.lines?.length
      ? o.lines
      : [{ ...o.details, part: o.details.offer.part }],
  };
}
export function transferDoc(t: Transfer): Doc {
  const first = t.timeline[0];
  return {
    ...t,
    kind: "transfer",
    partner: t.donor,
    owner: first.actor,
    stamp: first.stamp,
    store: t.receiver,
    status: states[t.state],
    info: first.info || {},
    lines: t.lines?.length
      ? t.lines
      : [{ part: t.part, request: t.request, quote: t.quote }],
  };
}
export const date = (v?: string) =>
  v ? new Date(v).toLocaleString("fr-FR") : "";
export const total = (d: Doc) =>
  d.lines.reduce((a, x) => a + Math.round((x.offer?.total || 0) * 100), 0) /
  100;
export const count = (x: Line) => x.offer?.count ?? x.request.qty;
export function saving(d: Doc) {
  const quotes = d.lines.map((x) => x.quote!);
  return quotes.some((q) => q.saving == null)
    ? null
    : quotes.reduce((s, q) => s + q.saving! + q.fee, 0) - quotes[0].fee;
}
