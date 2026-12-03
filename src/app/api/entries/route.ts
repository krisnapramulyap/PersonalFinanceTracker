import { EntrySchema, saveEntry } from "@/server/entries";
import { body, route } from "@/server/http";

export const runtime = "nodejs";

/** Menyimpan satu pencatatan (idempoten via client_ref). Dipakai form, suara, foto, dan sinkronisasi offline. */
export const POST = route(async ({ req, q }) => {
  const entry = await body(req, EntrySchema);
  await saveEntry(q, entry);
  return { ok: true };
});
