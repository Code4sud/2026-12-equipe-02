export type Alert = { level: string; reason: string; action: string };
export type Row = {
  part: string;
  label: string;
  category: string;
  store: string;
  physical: number;
  reserved: number;
  available: number;
  minimum: number;
  safety: number | null;
  spare: number;
  price: number;
  cover: number | null;
  lead: number | null;
  rate: number | null;
  status: string;
  day: string;
  history: number[];
  partial?: number;
  redistribution?: {
    store: string;
    qty: number;
    rate: number;
    cover: number;
    available: number;
    fee: number;
    total: number;
    supplier: string;
    saving: number;
  }[];
  alerts: Alert[];
  locked: number;
  targets: string[];
  gap: number;
  span: number;
  dormant: number;
  trend: number | null;
  error: number | null;
  forecasts: {
    month: number;
    qty: number;
    confidence: string;
    risk: boolean;
  }[];
};
export type Inventory = {
  opportunities: {
    store: string;
    donor: string;
    part: string;
    saving: number;
  }[];
  user: { role: string; login: string; store: string };
  stores: string[];
  catalog: string[][];
  links: { part: string; vehicles: string; brand: string; group_id: string }[];
  rows: Row[];
};
export type Query = {
  store: string;
  part: string;
  vehicle: string;
  qty: number;
};
export type Solution = {
  revision: string;
  choice: string;
  locations: { store: string; part: string; available: number; day: string }[];
  parts: string[];
  day: string;
  local: { part: string; available: number; sufficient: boolean }[];
  transfers: {
    store: string;
    part: string;
    fee: number;
    days: number;
    exceptional?: boolean;
    physical?: number;
    reserved?: number;
    qty?: number;
    spare?: number;
    saving: number | null;
    safety?: number;
    available?: number;
    rate?: number;
    lead?: number;
  }[];
  suppliers: {
    supplier: string;
    part: string;
    price: number;
    days: number;
    minimum: number;
    count: number;
    total: number;
    score: number;
    pricePoints: number;
    delayPoints: number;
    availabilityPoints: number;
    status: string;
  }[];
};
export class Confirmation extends Error {
  constructor(
    readonly preview: Solution["transfers"][number],
    readonly token: string,
  ) {
    super("Dépassement du stock de sécurité");
  }
}
export async function api<T>(
  route: string,
  body?: unknown,
  method = body ? "POST" : "GET",
): Promise<T> {
  const response = await fetch("/api/" + route, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (response.status === 401 && route !== "login" && route !== "inventory")
    location.reload();
  const data = await response.json();
  if (route.startsWith("drafts") && data?.preview)
    throw new Confirmation(data.preview, data.confirmation);
  if (!response.ok)
    throw Error(
      typeof data.detail === "string"
        ? data.detail
        : "Vérifiez les champs et le mot de passe (12 caractères minimum).",
    );
  return data;
}
export const euro = (v: number | null) =>
  v == null
    ? "—"
    : Number(v).toLocaleString("fr-FR", { style: "currency", currency: "EUR" });
export const num = (v?: number | null) =>
  v == null
    ? "—"
    : Number(v).toLocaleString("fr-FR", { maximumFractionDigits: 3 });
