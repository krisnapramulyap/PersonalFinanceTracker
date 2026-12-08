import { z } from "zod";
import { body, route } from "@/server/http";

export const runtime = "nodejs";

export const GET = route(async ({ q }) => {
  const [p] = await q("select period_mode, payday_day, budget_rollover from profiles limit 1");
  return p ?? { period_mode: "month", payday_day: null, budget_rollover: false };
});

const Put = z.object({
  period_mode: z.enum(["month", "payday"]),
  payday_day: z.number().int().min(1, "Tanggal gajian 1–31").max(31, "Tanggal gajian 1–31").nullable().optional(),
  budget_rollover: z.boolean(),
}).refine((v) => v.period_mode === "month" || v.payday_day != null, { message: "Isi tanggal gajian.", path: ["payday_day"] });

/** Atur periode anggaran (bulan kalender / gajian) dan rollover. Tidak mengubah data transaksi atau anggaran yang sudah ada. */
export const PUT = route(async ({ req, q }) => {
  const b = await body(req, Put);
  const [p] = await q("update profiles set period_mode = $1, payday_day = $2, budget_rollover = $3 returning period_mode, payday_day, budget_rollover",
    [b.period_mode, b.period_mode === "payday" ? b.payday_day : null, b.budget_rollover]);
  return p;
});
