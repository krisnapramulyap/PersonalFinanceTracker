/**
 * Mode pelacakan & dasbor kustom (WEB_MASTER_PROMPT §5). Murni dan dipakai bersama server, Web, dan iOS.
 * ATURAN: mode HANYA mengubah keterlihatan menu/widget. Data tidak pernah dihapus, dan rute/API tetap dapat diakses.
 */
export type TrackingMode = "simple" | "standard" | "advanced";
export const TRACKING_MODES: TrackingMode[] = ["simple", "standard", "advanced"];

/** Modul opsional → menu yang dikendalikan. Menu lain (dashboard, transaksi, rekening, panduan, notifikasi, pengaturan) selalu tampil. */
export const MODULE_HREFS = {
  budgets: "/anggaran", debts: "/utang-piutang", bills: "/tagihan", subscriptions: "/langganan", savings: "/tabungan",
  investments: "/investasi", reports: "/laporan", cards: "/kartu-kredit", inbox: "/kotak-masuk", import: "/impor", assistant: "/asisten",
} as const;
export type ModuleKey = keyof typeof MODULE_HREFS;
export const MODULE_KEYS = Object.keys(MODULE_HREFS) as ModuleKey[];

/** Simple: pengeluaran + kategori + dasbor dasar. Standard: + anggaran, arus kas (laporan), impor. Advanced: semua. */
const MODE_MODULES: Record<TrackingMode, ModuleKey[]> = {
  simple: [],
  standard: ["budgets", "reports", "import"],
  advanced: MODULE_KEYS,
};

export type ModuleOverrides = Partial<Record<ModuleKey, boolean>>;

export function visibleModules(mode: TrackingMode, overrides: ModuleOverrides = {}): Set<ModuleKey> {
  const s = new Set<ModuleKey>(MODE_MODULES[mode] ?? MODE_MODULES.advanced);
  for (const k of MODULE_KEYS) { const o = overrides[k]; if (o === true) s.add(k); else if (o === false) s.delete(k); }
  return s;
}

const HREF_TO_MODULE = new Map<string, ModuleKey>(MODULE_KEYS.map((k) => [MODULE_HREFS[k], k]));
export function isHrefVisible(href: string, mods: Set<ModuleKey>): boolean {
  const m = HREF_TO_MODULE.get(href);
  return !m || mods.has(m);
}

export const DASH_WIDGETS = ["networth", "position", "cashflow", "by_category", "monthly", "recent"] as const;
export type WidgetId = (typeof DASH_WIDGETS)[number];
export interface WidgetPref { id: WidgetId; visible: boolean }

/** Widget yang disembunyikan secara bawaan per mode (hanya bila pengguna belum menyesuaikan). */
const MODE_HIDDEN: Record<TrackingMode, WidgetId[]> = { simple: ["position", "monthly"], standard: [], advanced: [] };

/** Gabungkan tata letak tersimpan dengan daftar widget saat ini: buang id tak dikenal/ganda, tambahkan widget baru di akhir. */
export function resolveWidgets(mode: TrackingMode, stored: unknown): WidgetPref[] {
  const known = new Set<string>(DASH_WIDGETS);
  const out: WidgetPref[] = [];
  if (Array.isArray(stored)) {
    for (const w of stored) {
      const id = (w as { id?: unknown })?.id;
      if (typeof id === "string" && known.has(id) && !out.some((x) => x.id === id)) out.push({ id: id as WidgetId, visible: (w as { visible?: unknown }).visible !== false });
    }
    for (const id of DASH_WIDGETS) if (!out.some((x) => x.id === id)) out.push({ id, visible: true });
    return out;
  }
  return DASH_WIDGETS.map((id) => ({ id, visible: !MODE_HIDDEN[mode].includes(id) }));
}

export interface TrackingPrefs { tracking_mode: TrackingMode; enabled_modules: ModuleOverrides; dashboard_widgets: WidgetPref[] | null }
