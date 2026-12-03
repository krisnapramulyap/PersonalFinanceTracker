import { NextResponse } from "next/server";
import { z } from "zod";
import { getLocale } from "@/i18n/server";
import { makeT } from "@/i18n/translate";
import { buildReport, exportRows, toCsv } from "@/server/reports";
import { buildWorkbook } from "@/server/xlsx-export";
import { HttpError, query, route } from "@/server/http";

export const runtime = "nodejs";

const Q = z.object({
  format: z.enum(["csv", "xlsx", "json"]),
  start: z.iso.datetime({ offset: true }),
  end: z.iso.datetime({ offset: true }),
  tz: z.string().max(64).default("Asia/Jakarta"),
  label: z.string().max(80).default(""),
});

/** Ekspor transaksi periode tertentu: CSV, Excel (.xlsx, 4 sheet), atau JSON (dipakai untuk membuat PDF di browser). */
export const GET = route(async ({ req, q }) => {
  const p = Q.safeParse(Object.fromEntries(query(req)));
  if (!p.success) throw new HttpError(400, "Parameter ekspor tidak valid.");
  const { format, start, end, tz, label } = p.data;
  if (new Date(end) <= new Date(start)) throw new HttpError(400, "Tanggal akhir harus setelah tanggal awal.");
  const locale = await getLocale();
  const t = makeT(locale);
  const day = (iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(new Date(iso));
  const lastDay = day(new Date(new Date(end).getTime() - 1).toISOString());
  const base = `${t("ex.file")}_${day(start)}_${lastDay}`;
  const dl = (body: BodyInit, type: string, ext: string) =>
    new NextResponse(body, { headers: { "content-type": type, "content-disposition": `attachment; filename="${base}.${ext}"`, "cache-control": "no-store" } });

  try {
    if (format === "csv") return dl(toCsv(await exportRows(q, start, end, tz, 50_000, locale), locale), "text/csv; charset=utf-8", "csv");
    if (format === "json") return { rows: await exportRows(q, start, end, tz, 1000, locale) };
    const [report, rows] = await Promise.all([buildReport(q, start, end, tz), exportRows(q, start, end, tz, 50_000, locale)]);
    const buf = await buildWorkbook(report, rows, label || t("ex.period.range", { a: day(start), b: lastDay }), locale);
    return dl(new Uint8Array(buf), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "xlsx");
  } catch (e) {
    if ((e as { code?: string }).code === "22023") throw new HttpError(400, "Zona waktu tidak valid.");
    throw e;
  }
});
