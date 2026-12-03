import { z } from "zod";
import { body, HttpError, route } from "@/server/http";

export const runtime = "nodejs";

const CategorySchema = z.object({
  name: z.string().trim().min(1, "Nama kategori wajib diisi").max(50),
  kind: z.enum(["income", "expense"]),
  icon: z.string().max(40).default("circle"),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Warna tidak valid").default("#64748b"),
});

export const POST = route(async ({ req, q }) => {
  const c = await body(req, CategorySchema);
  try {
    const [row] = await q<{ id: string }>(
      "insert into categories (name, kind, icon, color) values ($1, $2, $3, $4) returning id", [c.name, c.kind, c.icon, c.color]);
    return row;
  } catch (e) {
    if ((e as { code?: string }).code === "23505") throw new HttpError(409, "Nama kategori sudah dipakai.");
    throw e;
  }
});
