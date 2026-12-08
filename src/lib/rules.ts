/** Aturan transaksi (MURNI): cocokkan draf → saran kategori/rekening/catatan. Aturan pertama yang cocok (prioritas kecil dulu) menang per bidang. */
export interface Rule {
  id: string; name: string; priority: number; is_active: boolean;
  match_text: string | null; match_kind: "expense" | "income" | null; min_amount: number | null; max_amount: number | null;
  set_category_id: string | null; set_account_id: string | null; set_note: string | null;
}
export interface RuleDraft { kind: "expense" | "income"; amount: number; merchant?: string | null; description?: string | null }
export interface Suggestion { category_id?: string; account_id?: string; note?: string; rule_ids: string[]; rule_names: string[] }

export function ruleMatches(r: Rule, d: RuleDraft): boolean {
  if (!r.is_active) return false;
  if (r.match_kind && r.match_kind !== d.kind) return false;
  if (r.min_amount != null && d.amount < r.min_amount) return false;
  if (r.max_amount != null && d.amount > r.max_amount) return false;
  if (r.match_text) {
    const hay = `${d.merchant ?? ""} ${d.description ?? ""}`.toLowerCase();
    if (!hay.includes(r.match_text.toLowerCase())) return false;
  }
  return true;
}

/** Urut prioritas naik (lalu nama); tiap bidang diisi oleh aturan cocok pertama yang mengaturnya. Null bila tidak ada yang cocok. */
export function suggest(rules: Rule[], d: RuleDraft): Suggestion | null {
  const sorted = [...rules].sort((a, b) => a.priority - b.priority || a.name.localeCompare(b.name));
  const out: Suggestion = { rule_ids: [], rule_names: [] };
  for (const r of sorted) {
    if (!ruleMatches(r, d)) continue;
    let used = false;
    if (r.set_category_id && !out.category_id) { out.category_id = r.set_category_id; used = true; }
    if (r.set_account_id && !out.account_id) { out.account_id = r.set_account_id; used = true; }
    if (r.set_note && !out.note) { out.note = r.set_note; used = true; }
    if (used) { out.rule_ids.push(r.id); out.rule_names.push(r.name); }
  }
  return out.rule_ids.length ? out : null;
}
