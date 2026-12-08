import { HttpError, route } from "@/server/http";
import { syncGmail } from "@/server/gmail";

export const runtime = "nodejs";

/** Baca email bank terbaru dari Gmail yang tersambung → draf kotak masuk (tidak menyimpan transaksi). */
export const POST = route(async ({ user }) => {
  const r = await syncGmail(user.dataId);
  if (!r.ok) {
    if (r.reason === "not_connected") throw new HttpError(409, "Gmail belum tersambung.");
    if (r.reason === "needs_reauth") throw new HttpError(409, "Izin Gmail perlu dihubungkan ulang.", "needs_reauth");
    throw new HttpError(502, "Gagal membaca Gmail. Coba lagi nanti.");
  }
  return { scanned: r.scanned, created: r.created };
});
