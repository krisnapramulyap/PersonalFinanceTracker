import { z } from "zod";
import { body, HttpError, query, route } from "@/server/http";

export const runtime = "nodejs";

const Create = z.object({
  account_id: z.uuid(),
  name: z.string().trim().min(1, "Nama Pocket wajib diisi").max(60),
  icon: z.string().max(40).default("wallet"),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Warna tidak valid").default("#059669"),
  target_amount: z.number().positive().max(999_999_999_999).nullish(),
  initial_amount: z.number().min(0).max(999_999_999_999).default(0),
});

/** Daftar Pocket dengan saldo. ?account= membatasi pada satu rekening; ?archived=1 menyertakan yang diarsipkan. */
export const GET = route(async ({ req, q }) => {
  const sp = query(req);
  const account = sp.get("account");
  if (account && !/^[0-9a-f-]{36}$/i.test(account)) throw new HttpError(400, "Parameter filter tidak valid.");
  const rows = await q(
    `select id, account_id, name, icon, color, target_amount, status, sort_order, balance
       from pocket_balances
      where ($1::uuid is null or account_id = $1::uuid) and ($2::boolean or status = 'active')
      order by account_id, sort_order, created_at`, [account, sp.get("archived") === "1"]);
  return { pockets: rows };
});

export const POST = route(async ({ req, q }) => {
  const p = await body(req, Create);
  try {
    const [r] = await q<{ id: string }>("select create_pocket($1::uuid, $2, $3, $4, $5::numeric, $6::numeric) as id",
      [p.account_id, p.name, p.icon, p.color, p.target_amount ?? null, p.initial_amount]);
    return r;
  } catch (e) {
    if ((e as { code?: string }).code === "23505") throw new HttpError(409, "Nama Pocket sudah dipakai di rekening ini.");
    throw e;
  }
});
