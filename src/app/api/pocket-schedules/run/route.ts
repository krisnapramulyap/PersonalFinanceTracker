import { route } from "@/server/http";

export const runtime = "nodejs";

/** Jalankan jadwal yang jatuh tempo sekarang untuk akun ini (tanggal acuan WIB, sama dengan cron). */
export const POST = route(async ({ q }) => {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());
  const [r] = await q<{ n: number }>("select run_pocket_schedules($1::date) as n", [today]);
  return { allocated: r.n };
});
