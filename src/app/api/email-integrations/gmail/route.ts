import { deleteImportData, disconnect, personal } from "@/server/gmail";
import { query } from "@/server/http";

export const runtime = "nodejs";

/** Putuskan Gmail; `?data=1` juga menghapus hasil bacaan. */
export const DELETE = personal(async ({ req, user }) => {
  const out = await disconnect(user.id);
  if (query(req).get("data") === "1") await deleteImportData(user.id);
  return out;
});
