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

export function AreaChart({ data = [], xKey = "name", yKey = "value", height = 240 }) {
  return (
    <div className="w-full h-60">
      <ResponsiveContainer width="100%" height={height}>
        <RechartsAreaChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--lodale-border)" />
          <XAxis dataKey={xKey} stroke="var(--lodale-ink-muted)" fontSize={12} />
          <YAxis stroke="var(--lodale-ink-muted)" fontSize={12} />
          <Tooltip />
          <Area
            type="monotone"
            dataKey={yKey}
            stroke="var(--lodale-primary)"
            fill="var(--lodale-primary)"
            fillOpacity={0.18}
            strokeWidth={2}
          />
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
          <YAxis stroke="var(--lodale-ink-muted)" fontSize={12} />
          <Tooltip />
          {bars.map((s) => (
            <Bar
              key={s.key}
              dataKey={s.key}
              name={s.label || s.key}
              fill={s.color || "var(--lodale-primary)"}
              radius={[6, 6, 0, 0]}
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

