import { z } from "zod";
import { body, HttpError, route } from "@/server/http";
import { FOREIGN_CURRENCIES, toBase } from "@/lib/currency";

export const runtime = "nodejs";

const Account = z.object({
  name: z.string().trim().min(1, "Nama rekening wajib diisi").max(60),
  type: z.enum(["cash", "bank", "ewallet", "savings", "credit", "investment", "other"]),
  icon: z.string().max(40).default("wallet"),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Warna tidak valid").default("#059669"),
  initial_balance: z.number().finite().min(-1e12).max(1e12).default(0),
  // Rekening bermata uang asing: initial_balance dalam mata uang itu, `fx_rate` = kurs ke IDR saat saldo awal.
  currency: z.enum(FOREIGN_CURRENCIES).nullish(),
  fx_rate: z.number().positive().max(1e9).nullish(),
});

export const POST = route(async ({ req, q }) => {
  const a = await body(req, Account);
  if (a.currency && !a.fx_rate) throw new HttpError(400, "Isi kurs untuk rekening bermata uang asing.");
  const baseInitial = a.currency ? toBase(a.initial_balance, a.fx_rate!) : a.initial_balance;
  try {
    const [row] = await q<{ id: string }>(
      `insert into accounts (name, type, icon, color, initial_balance, sort_order)
       values ($1, $2, $3, $4, $5, coalesce((select max(sort_order) + 1 from accounts), 0)) returning id`,
      [a.name, a.type, a.icon, a.color, baseInitial]);
    if (a.currency) await q("insert into account_currency (account_id, currency, initial_native, initial_rate) values ($1::uuid, $2, $3::numeric, $4::numeric)", [row.id, a.currency, a.initial_balance, a.fx_rate]);
    return row;
  } catch (e) {
    if ((e as { code?: string }).code === "23505") throw new HttpError(409, "Nama rekening sudah dipakai.");
    throw e;
  }
});
