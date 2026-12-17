import type { Row } from "./api";
import {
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
  const data = Array.from({ length: count }, (_, i) => ({
    mois: "M−" + (count - i),
    Sorties: rows.reduce((s, r) => s + (r.history.at(i - count) ?? 0), 0),
    Estimation: i === count - 1 && future ? rows[0].history.at(-1) : undefined,
  }));
  return (
    <ResponsiveContainer width="100%" height={250}>
      <AreaChart
        data={[
          ...data,
          ...(future
            ? rows[0].forecasts.map((f) => ({
                mois: "+" + f.month + " m",
                Estimation: f.qty / f.month,
              }))
            : []),
        ]}
      >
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
        <Area
          isAnimationActive={false}
          dataKey="Estimation"
          stroke="#059669"
          strokeDasharray="5 4"
          fill="transparent"
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}
