import { type Row, num } from "./api";
import {
  Bar,
  ComposedChart,
  Legend,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  AreaChart,
  Area,
  CartesianGrid,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
export default function HistoryChart({
  rows,
  future = false,
}: {
  rows: Row[];
  future?: boolean;
}) {
  const count = Math.max(0, ...rows.map((r) => r.history.length));
  if (!count) return <p>Historique insuffisant</p>;
  if (future && rows[0].forecasts.length) return <Projection row={rows[0]} />;
  const data = Array.from({ length: count }, (_, i) => ({
    mois: "M−" + (count - i),
    Sorties: rows.reduce((s, r) => s + (r.history.at(i - count) ?? 0), 0),
  }));
  return (
    <ResponsiveContainer width="100%" height={250}>
      <AreaChart data={data}>
        <defs>
          <linearGradient id="blue" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#2563eb" stopOpacity=".24" />
            <stop offset="100%" stopColor="#2563eb" stopOpacity="0" />
          </linearGradient>
        </defs>
        <CartesianGrid vertical={false} stroke="#edf1f8" />
        <XAxis
          dataKey="mois"
          tickLine={false}
          axisLine={false}
          minTickGap={25}
        />
        <YAxis width={35} axisLine={false} tickLine={false} />
        <Tooltip />
        <Area
          isAnimationActive={false}
          type="monotone"
          dataKey="Sorties"
          stroke="#2563eb"
          strokeWidth={3}
          fill="url(#blue)"
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}

function Projection({ row: r }: { row: Row }) {
  const monthly = r.forecasts[0].qty;
  const history = r.history.map((v, i, h) => ({
    mois: "M−" + (h.length - i),
    Sorties: v,
    Tendance:
      h.slice(Math.max(0, i - 5), i + 1).reduce((a, b) => a + b, 0) /
      Math.min(i + 1, 6),
  }));
  const future = Array.from({ length: 7 }, (_, i) => {
    const balance = r.available - i * monthly;
    return {
      mois: i ? "+" + i + " m" : "Stock actuel",
      Prévision: i ? monthly : undefined,
      Disponible: i === 0 ? r.available : undefined,
      "Stock projeté": Math.max(0, balance),
      Manque: balance < 0 ? -balance : undefined,
    };
  });
  return (
    <div style={{ width: "100%", minWidth: 540 }}>
      <ResponsiveContainer width="100%" height={310}>
        <ComposedChart
          data={[...history, ...future]}
          margin={{ top: 18, right: 16 }}
        >
          <CartesianGrid vertical={false} stroke="#dde4ee" />
          <XAxis
            dataKey="mois"
            tickLine={false}
            interval="preserveStartEnd"
            minTickGap={12}
          />
          <YAxis width={48} axisLine={false} tickLine={false} />
          <Tooltip formatter={(v) => num(Number(v))} />
          <Legend />
          <ReferenceLine
            x="Stock actuel"
            stroke="#64748b"
            strokeDasharray="3 3"
          />
          <Bar
            dataKey="Sorties"
            fill="#2563eb"
            maxBarSize={24}
            isAnimationActive={false}
          />
          <Line
            dataKey="Tendance"
            stroke="#7c3aed"
            dot={false}
            strokeWidth={2}
            isAnimationActive={false}
          />
          <Line
            dataKey="Prévision"
            stroke="#059669"
            strokeDasharray="6 3"
            strokeWidth={2}
            isAnimationActive={false}
          />
          <Line
            dataKey="Disponible"
            stroke="#0f766e"
            dot={{ r: 5 }}
            isAnimationActive={false}
          />
          <Line
            dataKey="Stock projeté"
            stroke="#0f766e"
            strokeDasharray="4 3"
            strokeWidth={2}
            isAnimationActive={false}
          />
          <Line
            dataKey="Manque"
            stroke="#dc2626"
            strokeDasharray="3 2"
            strokeWidth={2}
            isAnimationActive={false}
          />
        </ComposedChart>
      </ResponsiveContainer>
      <small>
        Barres bleues · sorties par période complète de 30 jours. Courbe
        violette · moyenne mobile sur six périodes au plus. Pointillés ·
        estimations mensuelles sans livraison. En rouge · manque cumulé.
      </small>
    </div>
  );
}
