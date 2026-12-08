export const runtime = "nodejs";

/**
 * Tujuan redirect Google: hanya meneruskan `code` & `state` ke aplikasi iOS. Tidak menyimpan apa pun;
 * penyambungan dilakukan aplikasi lewat POST /connect dengan sesinya sendiri.
 */
export function GET(req: Request) {
  const from = new URL(req.url).searchParams;
  const to = new URLSearchParams();
  for (const k of ["code", "state", "error"]) {
    const v = from.get(k);
    if (v) to.set(k, v);
  }
  return new Response(null, { status: 302, headers: { location: `sftracker://gmail?${to}`, "cache-control": "no-store", "referrer-policy": "no-referrer" } });
}
