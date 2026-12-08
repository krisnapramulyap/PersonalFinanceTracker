import { z } from "zod";
import { body, HttpError, route } from "@/server/http";
import { DASH_WIDGETS, MODULE_KEYS, TRACKING_MODES, resolveWidgets, type TrackingMode } from "@/lib/tracking";

export const runtime = "nodejs";

const SELECT = "select tracking_mode, enabled_modules, dashboard_widgets from profiles limit 1";

/** Mode pelacakan, modul manual, dan tata letak dasbor (disinkronkan ke iOS lewat endpoint yang sama). */
export const GET = route(async ({ q }) => {
  const [p] = await q<{ tracking_mode: TrackingMode; enabled_modules: Record<string, boolean>; dashboard_widgets: unknown }>(SELECT);
  const mode = p?.tracking_mode ?? "advanced";
  return { tracking_mode: mode, enabled_modules: p?.enabled_modules ?? {}, dashboard_widgets: p?.dashboard_widgets ?? null, widgets: resolveWidgets(mode, p?.dashboard_widgets) };
});

const Put = z.object({
  tracking_mode: z.enum(TRACKING_MODES as [TrackingMode, ...TrackingMode[]]).optional(),
  enabled_modules: z.partialRecord(z.enum(MODULE_KEYS as [string, ...string[]]), z.boolean()).optional(),
  // null = kembali ke bawaan mode
  dashboard_widgets: z.array(z.object({ id: z.enum(DASH_WIDGETS), visible: z.boolean() })).max(DASH_WIDGETS.length).nullable().optional(),
});

/** Ubah sebagian. Tidak menyentuh transaksi/rekening/anggaran apa pun: hanya preferensi tampilan. */
export const PATCH = route(async ({ req, q }) => {
  const b = await body(req, Put);
  const w = b.dashboard_widgets;
  if (w && new Set(w.map((x) => x.id)).size !== w.length) throw new HttpError(400, "Widget tidak boleh ganda.");
  const [p] = await q<{ tracking_mode: TrackingMode; enabled_modules: Record<string, boolean>; dashboard_widgets: unknown }>(
    `update profiles set tracking_mode = coalesce($1, tracking_mode),
            enabled_modules = coalesce($2::jsonb, enabled_modules),
            dashboard_widgets = case when $3::boolean then $4::jsonb else dashboard_widgets end
     returning tracking_mode, enabled_modules, dashboard_widgets`,
    [b.tracking_mode ?? null, b.enabled_modules ? JSON.stringify(b.enabled_modules) : null, w !== undefined, w ? JSON.stringify(w) : null]);
  return { tracking_mode: p.tracking_mode, enabled_modules: p.enabled_modules, dashboard_widgets: p.dashboard_widgets, widgets: resolveWidgets(p.tracking_mode, p.dashboard_widgets) };
});
