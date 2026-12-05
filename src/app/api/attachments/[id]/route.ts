import { HttpError, route } from "@/server/http";

export const runtime = "nodejs";

/** Mengunduh lampiran milik pengguna yang login (RLS). */
export const GET = route<{ id: string }>(async ({ q, params }) => {
  const rows = await q<{ data: Buffer; mime_type: string; file_name: string | null }>(
    `select d.data, a.mime_type, a.file_name from attachment_data d join attachments a on a.id = d.attachment_id where a.id = $1::uuid`, [params.id]);
  if (!rows[0]) throw new HttpError(404, "Lampiran tidak ditemukan.");
  return new Response(new Uint8Array(rows[0].data), {
    headers: {
      "content-type": rows[0].mime_type,
      "content-disposition": `inline; filename="${(rows[0].file_name ?? "lampiran").replace(/[^\w.\-]/g, "_")}"`,
      "cache-control": "private, max-age=86400, immutable", // isi lampiran tidak pernah berubah (id unik)
      "x-content-type-options": "nosniff",
      "content-security-policy": "default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'",
    },
  });
});

export const DELETE = route<{ id: string }>(async ({ q, params }) => {
  await q("delete from attachments where id = $1::uuid", [params.id]);
  return { ok: true };
});
