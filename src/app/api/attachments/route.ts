import { z } from "zod";
import { HttpError, query, route } from "@/server/http";

export const runtime = "nodejs";

const MAX = 4_000_000; // batas body fungsi Vercel ±4,5 MB; foto sudah dikompres klien
const TYPES = new Set(["image/jpeg", "image/png", "image/webp", "application/pdf"]);
const Q = z.object({ ref: z.uuid(), kind: z.enum(["transaction", "transfer"]).default("transaction"), name: z.string().max(120).default("lampiran") });

/**
 * Unggah lampiran (isi berkas = body mentah). Transaksi dicari lewat client_ref yang sama saat disimpan,
 * jadi lampiran selalu menempel pada transaksi yang tepat tanpa perlu mengetahui id-nya.
 */
export const POST = route(async ({ req, q }) => {
  const p = Q.safeParse(Object.fromEntries(query(req)));
  if (!p.success) throw new HttpError(400, "Parameter tidak valid.");
  const type = (req.headers.get("content-type") ?? "").split(";")[0].trim();
  if (!TYPES.has(type)) throw new HttpError(415, "Format berkas tidak didukung (JPG, PNG, WebP, atau PDF).");
  const buf = Buffer.from(await req.arrayBuffer());
  if (buf.length === 0 || buf.length > MAX) throw new HttpError(413, "Ukuran berkas maksimal 4 MB.");

  const tx = p.data.kind === "transfer"
    ? await q<{ id: string }>(
        `select t.id from transactions t join transfers f on f.id = t.transfer_id
          where f.client_ref = $1::uuid and t.kind = 'transfer_out' limit 1`, [p.data.ref])
    : await q<{ id: string }>("select id from transactions where client_ref = $1::uuid limit 1", [p.data.ref]);
  if (!tx[0]) throw new HttpError(404, "Transaksi untuk lampiran ini tidak ditemukan.");

  const [a] = await q<{ id: string }>(
    "insert into attachments (transaction_id, file_name, mime_type, size_bytes) values ($1, $2, $3, $4) returning id",
    [tx[0].id, p.data.name, type, buf.length]);
  await q("insert into attachment_data (attachment_id, data) values ($1, $2)", [a.id, buf]);
  return { id: a.id };
});
