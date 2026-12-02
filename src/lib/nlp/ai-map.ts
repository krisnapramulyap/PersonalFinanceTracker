import type { ParseAccount, ParsedItem, DraftKind } from "./parse";
import type { ParsedReceipt } from "./receipt";

const KINDS: DraftKind[] = ["expense", "income", "transfer", "debt_payable", "debt_receivable", "debt_repay", "debt_collect"];
const findAcc = (accounts: ParseAccount[], name?: string) =>
  name ? accounts.find((a) => a.name.toLowerCase() === name.toLowerCase())?.id ?? null : null;

/** Mengubah JSON dari AI menjadi ParsedItem; menolak nilai yang tidak valid (tidak mengarang nominal). */
export function fromAiItems(raw: unknown[], accounts: ParseAccount[], now = new Date()): ParsedItem[] {
  const out: ParsedItem[] = [];
  for (const r of raw as Record<string, unknown>[]) {
    const kind = r.kind as DraftKind;
    const amount = Number(r.amount);
    if (!KINDS.includes(kind) || !Number.isFinite(amount) || amount <= 0) continue;
    let when = new Date(now);
    const d = typeof r.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(r.date) ? r.date : null;
    if (d) {
      const [y, m, day] = d.split("-").map(Number);
      const [hh, mm] = typeof r.time === "string" && /^\d{2}:\d{2}$/.test(r.time) ? r.time.split(":").map(Number) : [12, 0];
      when = new Date(y, m - 1, day, hh, mm);
      if (when.getTime() > now.getTime()) when = now;
    }
    out.push({
      kind, amount: Math.round(amount),
      description: String(r.description ?? "").slice(0, 200),
      categoryName: (kind === "expense" || kind === "income") && r.categoryName ? String(r.categoryName) : null,
      accountId: findAcc(accounts, r.accountName as string),
      toAccountId: findAcc(accounts, r.toAccountName as string),
      person: r.person ? String(r.person).slice(0, 80) : null,
      occurredAt: when,
      sourceText: "",
    });
  }
  return out;
}

export function fromAiReceipt(r: Record<string, unknown>, now = new Date()): ParsedReceipt {
  const total = Number(r.total);
  let date: Date | null = null;
  if (typeof r.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(r.date)) {
    const [y, m, d] = r.date.split("-").map(Number);
    const [hh, mm] = typeof r.time === "string" && /^\d{2}:\d{2}$/.test(r.time) ? r.time.split(":").map(Number) : [12, 0];
    date = new Date(y, m - 1, d, hh, mm);
    if (date.getTime() > now.getTime()) date = now;
  }
  const pm = String(r.paymentMethod ?? "");
  return {
    merchant: r.merchant ? String(r.merchant).slice(0, 120) : null,
    date,
    total: Number.isFinite(total) && total > 0 ? Math.round(total) : null,
    items: Array.isArray(r.items)
      ? (r.items as Record<string, unknown>[]).map((i) => ({ name: String(i.name ?? "").slice(0, 80), qty: Number(i.qty) || 1, price: Math.round(Number(i.price) || 0) })).filter((i) => i.name && i.price > 0).slice(0, 40)
      : [],
    paymentMethod: (["cash", "debit", "credit", "qris", "ewallet", "transfer"] as const).find((x) => x === pm) ?? null,
    categoryName: r.categoryName ? String(r.categoryName) : null,
    isTransferProof: r.isTransferProof === true,
  };
}
