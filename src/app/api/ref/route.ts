import { query, route } from "@/server/http";

export const runtime = "nodejs";

/** Rekening (dengan saldo) + kategori. `?all=1` menyertakan rekening nonaktif. */
export const GET = route(async ({ req, q }) => {
  const all = query(req).get("all") === "1";
  const [accounts, categories] = await Promise.all([
    q(`select id, name, type, icon, color, initial_balance, balance, is_active, sort_order, tx_count
         from account_balances where ($1::boolean or is_active) order by sort_order, created_at`, [all]),
    q("select id, name, kind, icon, color, sort_order, default_key from categories order by sort_order, name"),
  ]);
  return { accounts, categories };
});
