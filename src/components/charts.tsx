"use client";
// Grafik (recharts) dipisah dari halaman supaya pustaka grafik (±480 kB) baru diunduh saat grafik benar-benar ditampilkan.
import { Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatCompact, formatRupiah } from "@/lib/format";

const INCOME = "#059669";
const EXPENSE = "#dc2626";

export function IncomeExpenseBar({ data, incomeName, expenseName, barSize = 22, animate = true }: {
  data: { label: string; income: number; expense: number }[]; incomeName: string; expenseName: string; barSize?: number; animate?: boolean;
}) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} margin={{ top: 4, right: 4, left: -8, bottom: 0 }} barGap={2}>
        <CartesianGrid vertical={false} stroke="currentColor" className="text-slate-200 dark:text-slate-800" />
        <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "#64748b" }} interval="preserveStartEnd" minTickGap={16} />
        <YAxis tickLine={false} axisLine={false} width={48} tick={{ fontSize: 11, fill: "#64748b" }} tickFormatter={(v) => formatCompact(Number(v))} />
        <Tooltip cursor={{ fill: "rgba(100,116,139,0.1)" }} content={<MoneyTooltip />} />
        <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} />
        <Bar dataKey="income" name={incomeName} fill={INCOME} radius={[4, 4, 0, 0]} maxBarSize={barSize} isAnimationActive={animate} />
        <Bar dataKey="expense" name={expenseName} fill={EXPENSE} radius={[4, 4, 0, 0]} maxBarSize={barSize} isAnimationActive={animate} />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function CategoryDonut({ data, inner = 52, outer = 80, animate = true }: { data: { name: string; total: number; color: string }[]; inner?: number | string; outer?: number | string; animate?: boolean }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <PieChart>
        <Pie data={data} dataKey="total" nameKey="name" innerRadius={inner} outerRadius={outer} paddingAngle={2} stroke="none" isAnimationActive={animate}>
          {data.map((c, i) => <Cell key={i} fill={c.color} />)}
        </Pie>
        <Tooltip content={<MoneyTooltip />} />
      </PieChart>
    </ResponsiveContainer>
  );
}

function MoneyTooltip({ active, payload, label }: { active?: boolean; payload?: { name?: string; value?: number; color?: string; payload?: { label?: string } }[]; label?: string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs shadow-lg dark:border-slate-700 dark:bg-slate-800">
      {(label ?? payload[0].payload?.label) && <p className="mb-1 font-semibold">{label ?? payload[0].payload?.label}</p>}
      {payload.map((p, i) => (
        <p key={i} className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full" style={{ backgroundColor: p.color }} />
          <span className="text-slate-500">{p.name}</span>
          <span className="tabular ml-auto font-semibold">{formatRupiah(p.value)}</span>
        </p>
      ))}
    </div>
  );
}
