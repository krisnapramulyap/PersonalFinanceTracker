import { z } from "zod";
import { body, HttpError, route } from "@/server/http";

export const runtime = "nodejs";

const Account = z.object({
  name: z.string().trim().min(1, "Nama rekening wajib diisi").max(60),
  type: z.enum(["cash", "bank", "ewallet", "savings", "credit", "investment", "other"]),
  icon: z.string().max(40).default("wallet"),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Warna tidak valid").default("#059669"),
  initial_balance: z.number().finite().min(-1e12).max(1e12).default(0),
});

export const POST = route(async ({ req, q }) => {
  const a = await body(req, Account);
  try {
    const [row] = await q<{ id: string }>(
      `insert into accounts (name, type, icon, color, initial_balance, sort_order)
       values ($1, $2, $3, $4, $5, coalesce((select max(sort_order) + 1 from accounts), 0)) returning id`,
      [a.name, a.type, a.icon, a.color, a.initial_balance]);
    return row;
  } catch (e) {
    if ((e as { code?: string }).code === "23505") throw new HttpError(409, "Nama rekening sudah dipakai.");
    throw e;
  }
});
