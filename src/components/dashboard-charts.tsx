import { Area, AreaChart, Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

type RevenuePoint = { m: string; ca: number; ret: number; vivis: number; liv: number };
type StockPoint = Record<string, string | number>;

export function RevenueHistoryCharts({
  history,
}: {
  history: RevenuePoint[];
}) {
  return (
    <div className="space-y-2">
      <ResponsiveContainer width="100%" height={200}>
        <AreaChart data={history}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
          <XAxis dataKey="m" fontSize={11} />
          <YAxis fontSize={11} />
          <Tooltip />
          <Area dataKey="ca" name="CA brut" stroke="var(--chart-1)" fill="var(--chart-1)" fillOpacity={0.25} />
        </AreaChart>
      </ResponsiveContainer>
      <ResponsiveContainer width="100%" height={180}>
        <BarChart data={history}>
          <XAxis dataKey="m" fontSize={11} />
          <YAxis fontSize={11} />
          <Tooltip />
          <Legend wrapperStyle={{ fontSize: 11 }} />
          <Bar dataKey="ret" name="Rétention 10%" fill="var(--chart-4)" />
          <Bar dataKey="vivis" name="Marge VIVIS" fill="var(--chart-1)" />
          <Bar dataKey="liv" name="Livreurs" fill="var(--chart-2)" />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function StockAvailabilityChart({
  data,
  depotSeries,
}: {
  data: StockPoint[];
  depotSeries: { key: string; fill: string }[];
}) {
  return (
    <ResponsiveContainer width="100%" height={200}>
      <BarChart data={data}>
        <XAxis dataKey="name" fontSize={11} />
        <YAxis fontSize={11} />
        <Tooltip />
        <Legend wrapperStyle={{ fontSize: 11 }} />
        {depotSeries.map((depot) => <Bar key={depot.key} dataKey={depot.key} fill={depot.fill} />)}
      </BarChart>
    </ResponsiveContainer>
  );
}

export function DriverEarningsChart({ data }: { data: { day: string; earnings: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height={180}>
      <BarChart data={data}>
        <XAxis dataKey="day" fontSize={11} />
        <YAxis fontSize={11} />
        <Tooltip />
        <Bar dataKey="earnings" name="Gains" fill="var(--chart-2)" radius={[6, 6, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function CustomerSpendingChart({
  data,
  formatCurrency,
}: {
  data: { day: string; amount: number }[];
  formatCurrency: (value: number) => string;
}) {
  return (
    <ResponsiveContainer width="100%" height={180}>
      <BarChart data={data}>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
        <XAxis dataKey="day" fontSize={11} />
        <YAxis hide />
        <Tooltip formatter={(value) => formatCurrency(Number(value))} />
        <Bar dataKey="amount" name="Dépenses" fill="var(--chart-1)" radius={[6, 6, 0, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}
