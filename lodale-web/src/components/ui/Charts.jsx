import {
  Area,
  AreaChart as RechartsAreaChart,
  Bar,
  BarChart as RechartsBarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart as RechartsPieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

const CHART_PALETTE = [
  "var(--lodale-primary)",
  "var(--lodale-success)",
  "var(--lodale-warning)",
  "var(--lodale-info)",
  "var(--lodale-danger)",
];

function formatCompactAxis(val) {
  const num = Number(val);
  if (!Number.isFinite(num)) return val;
  if (Math.abs(num) >= 1_000_000) return `₦${(num / 1_000_000).toFixed(num % 1_000_000 === 0 ? 0 : 1)}M`;
  if (Math.abs(num) >= 1_000) return `₦${Math.round(num / 1_000)}k`;
  return String(num);
}

export function AreaChart({
  data = [],
  xKey = "name",
  yKey = "value",
  series,
  height = 240,
}) {
  const areas = series && series.length > 0
    ? series
    : [{ key: yKey, label: yKey, color: "var(--lodale-primary)" }];

  return (
    <div className="w-full h-60">
      <ResponsiveContainer width="100%" height={height}>
        <RechartsAreaChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--lodale-border)" />
          <XAxis dataKey={xKey} stroke="var(--lodale-ink-muted)" fontSize={12} />
          <YAxis stroke="var(--lodale-ink-muted)" fontSize={12} tickFormatter={formatCompactAxis} />
          <Tooltip />
          {areas.map((s) => (
            <Area
              key={s.key}
              type="monotone"
              dataKey={s.key}
              name={s.label || s.key}
              stroke={s.color || "var(--lodale-primary)"}
              fill={s.color || "var(--lodale-primary)"}
              fillOpacity={0.16}
              strokeWidth={2}
            />
          ))}
        </RechartsAreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export function BarChart({
  data = [],
  xKey = "name",
  yKey = "value",
  series,
  height = 240,
  onBarClick,
}) {
  const bars = series && series.length > 0
    ? series
    : [{ key: yKey, label: yKey, color: "var(--lodale-primary)" }];

  return (
    <div className="w-full h-60">
      <ResponsiveContainer width="100%" height={height}>
        <RechartsBarChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--lodale-border)" />
          <XAxis dataKey={xKey} stroke="var(--lodale-ink-muted)" fontSize={12} />
          <YAxis stroke="var(--lodale-ink-muted)" fontSize={12} tickFormatter={formatCompactAxis} />
          <Tooltip />
          {bars.map((s) => (
            <Bar
              key={s.key}
              dataKey={s.key}
              name={s.label || s.key}
              fill={s.color || "var(--lodale-primary)"}
              radius={[6, 6, 0, 0]}
              cursor={onBarClick ? "pointer" : undefined}
              onClick={onBarClick ? (entry) => onBarClick(entry?.payload || entry) : undefined}
            />
          ))}
        </RechartsBarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function DonutChart({ data = [], nameKey = "name", valueKey = "value", height = 240 }) {
  return (
    <div className="w-full h-60">
      <ResponsiveContainer width="100%" height={height}>
        <RechartsPieChart>
          <Pie
            data={data}
            dataKey={valueKey}
            nameKey={nameKey}
            innerRadius={56}
            outerRadius={84}
            paddingAngle={3}
          >
            {data.map((_, idx) => (
              <Cell key={idx} fill={CHART_PALETTE[idx % CHART_PALETTE.length]} />
            ))}
          </Pie>
          <Tooltip />
        </RechartsPieChart>
      </ResponsiveContainer>
    </div>
  );
}

