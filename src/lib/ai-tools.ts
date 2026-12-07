/**
 * Alat terkontrol untuk Analis Keuangan AI. Model HANYA boleh memilih alat dari daftar ini beserta parameter
 * terbatas; tidak ada SQL bebas, tidak ada penulisan data. Normalisasi di sini murni agar mudah diuji.
 */
export const AI_TOOLS = ["category_totals", "cashflow_by_month", "top_merchants", "balances_summary"] as const;
export type AiTool = (typeof AI_TOOLS)[number];

export interface AiCall { tool: AiTool; kind: "expense" | "income"; from: string; to: string; months: number; limit: number }

export const MAX_CALLS = 3;
export const MAX_RANGE_DAYS = 366;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const isDate = (s: unknown): s is string => typeof s === "string" && DATE_RE.test(s) && !Number.isNaN(Date.parse(s + "T00:00:00Z"));
const addDays = (s: string, n: number) => new Date(Date.parse(s + "T00:00:00Z") + n * 86400000).toISOString().slice(0, 10);
const clamp = (n: unknown, lo: number, hi: number, def: number) => {
  const v = Math.trunc(Number(n));
  return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : def;
};

/** Ubah rencana mentah dari model menjadi daftar panggilan aman (maks. 3, tanpa duplikat, rentang dibatasi). */
export function normalizePlan(raw: unknown, today: string): AiCall[] {
  const list = Array.isArray((raw as { calls?: unknown })?.calls) ? (raw as { calls: unknown[] }).calls : [];
  const out: AiCall[] = [];
  const seen = new Set<string>();
  for (const r of list) {
    const o = (r ?? {}) as Record<string, unknown>;
    if (!AI_TOOLS.includes(o.tool as AiTool)) continue;
    let from = isDate(o.from) ? o.from : addDays(today, -29);
    let to = isDate(o.to) ? o.to : today;
    if (from > to) [from, to] = [to, from];
    if (to > today) to = today;
    if (from > to) from = to;
    if (Date.parse(to) - Date.parse(from) > MAX_RANGE_DAYS * 86400000) from = addDays(to, -MAX_RANGE_DAYS);
    const c: AiCall = { tool: o.tool as AiTool, kind: o.kind === "income" ? "income" : "expense", from, to, months: clamp(o.months, 1, 12, 6), limit: clamp(o.limit, 1, 10, 5) };
    const sig = JSON.stringify(c);
    if (seen.has(sig)) continue;
    seen.add(sig);
    out.push(c);
    if (out.length >= MAX_CALLS) break;
  }
  return out;
}

/** Skema respons terstruktur untuk langkah perencanaan (Gemini responseSchema). */
export const PLAN_SCHEMA = {
  type: "OBJECT",
  properties: {
    calls: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          tool: { type: "STRING", enum: [...AI_TOOLS] },
          kind: { type: "STRING", enum: ["expense", "income"] },
          from: { type: "STRING" }, to: { type: "STRING" },
          months: { type: "INTEGER" }, limit: { type: "INTEGER" },
        },
        required: ["tool"],
      },
    },
  },
  required: ["calls"],
};
