import { query, route } from "@/server/http";

export const runtime = "nodejs";

/** Rekening (dengan saldo) + kategori. `?all=1` menyertakan rekening nonaktif. */
export const GET = route(async ({ req, q }) => {
  const all = query(req).get("all") === "1";
  const [accounts, categories, pockets] = await Promise.all([
    q(`select ab.id, ab.name, ab.type, ab.icon, ab.color, ab.initial_balance, ab.balance, ab.is_active, ab.sort_order, ab.tx_count,
              anb.currency, anb.balance_native,
              al.pockets_total, al.pocket_count, al.reserved_total, al.unallocated, al.overallocated, al.allocated_pct, al.default_alloc_method
         from account_balances ab join account_allocations al on al.account_id = ab.id
         left join account_native_balances anb on anb.account_id = ab.id
        where ($1::boolean or ab.is_active) order by ab.sort_order, ab.created_at`, [all]),
    q("select id, name, kind, icon, color, sort_order, default_key, parent_id from categories order by sort_order, name"),
    q("select id, account_id, name, icon, color, target_amount, balance from pocket_balances where status = 'active' order by account_id, sort_order, created_at"),
  ]);
  return { accounts, categories, pockets };
});
