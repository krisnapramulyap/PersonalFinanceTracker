/** Nama kanonik (Indonesia) yang dikeluarkan parser -> kunci kategori bawaan, agar cocok di bahasa apa pun. */
export const CANON_KEY: Record<string, string> = {
  "expense|makanan & minuman": "expense.food", "expense|transportasi": "expense.transport", "expense|belanja": "expense.shopping",
  "expense|tagihan": "expense.bills", "expense|kesehatan": "expense.health", "expense|hiburan": "expense.entertainment",
  "expense|pendidikan": "expense.education", "expense|kebutuhan rumah": "expense.household", "expense|cicilan": "expense.installment",
  "expense|investasi": "expense.investment", "expense|liburan": "expense.travel", "expense|biaya admin": "expense.admin_fee",
  "expense|lainnya": "expense.other", "income|gaji": "income.salary", "income|bonus": "income.bonus", "income|freelance": "income.freelance",
  "income|bisnis": "income.business", "income|investasi": "income.investment", "income|hadiah": "income.gift", "income|penghasilan lainnya": "income.other",
};


/** Cari id kategori dari nama kanonik (Indonesia): lewat kunci bawaan dulu (tahan ganti bahasa), lalu nama persis. */
export function findCategoryId(cats: { id: string; name: string; kind: string; default_key?: string | null }[], canonName: string | null, kind: "income" | "expense"): string {
  if (!canonName) return "";
  const lower = canonName.toLowerCase();
  const key = CANON_KEY[`${kind}|${lower}`];
  return (
    (key ? cats.find((c) => c.kind === kind && c.default_key === key) : undefined) ??
    cats.find((c) => c.kind === kind && c.name.toLowerCase() === lower)
  )?.id ?? "";
}
