// Izin pasangan pada akun gabungan: tiap bagian "edit" (boleh mengubah) atau "view" (hanya melihat). Dipakai server dan klien.
export const AREAS = ["transactions", "accounts", "budgets", "bills", "debts", "savings", "categories"] as const;
export type Area = (typeof AREAS)[number];
export type Mode = "edit" | "view";
export type Permissions = Record<Area, Mode>;

export const ALL_EDIT: Permissions = Object.fromEntries(AREAS.map((a) => [a, "edit"])) as Permissions;

export const VIEW_ALL: Permissions = Object.fromEntries(AREAS.map((a) => [a, "view"])) as Permissions;

/** Undangan ruang yang belum disetujui kedaluwarsa setelah sekian hari (pemilik bisa mengundang ulang). */
export const INVITE_TTL_DAYS = 14;

export type RoleName = "editor" | "viewer" | "custom";
/** Peran ringkas dari izin per bagian: semua "edit" = Editor, semua "view" = Viewer, selain itu Kustom. */
export function roleOf(p: Permissions): RoleName {
  const modes = AREAS.map((a) => p[a]);
  return modes.every((m) => m === "edit") ? "editor" : modes.every((m) => m === "view") ? "viewer" : "custom";
}

/** Menormalkan nilai dari database/klien: kunci yang hilang = "edit"; nilai asing diabaikan. */
export function normalizePermissions(raw: unknown): Permissions {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  return Object.fromEntries(AREAS.map((a) => [a, r[a] === "view" ? "view" : "edit"])) as Permissions;
}

/** Bagian aplikasi untuk sebuah rute API (hanya untuk pemeriksaan tulis). null = tidak dibatasi izin. */
export function areaOfApi(pathname: string): Area | "owner-only" | null {
  // /api/v1/* adalah alias /api/* (lihat next.config.ts); izin identik
  const p = pathname.replace(/\/+$/, "").replace(/^\/api\/v1(?=\/)/, "/api");
  if (p === "/api/backup/restore" || p === "/api/preferences" || p === "/api/preferences/tracking") return "owner-only";
  if (/^\/api\/(entries|transactions|attachments|refunds|inbox|split-bills)(\/|$)/.test(p) || /^\/api\/import\/(commit|[0-9a-f-]{36})$/.test(p)) return "transactions";
  if (/^\/api\/(accounts|investments|investment-trades|pockets|pocket-schedules|allocations|reservations)(\/|$)/.test(p)) return "accounts";
  if (/^\/api\/budgets(\/|$)/.test(p)) return "budgets";
  if (/^\/api\/(bills|subscriptions)(\/|$)/.test(p)) return "bills";
  if (/^\/api\/(debts|debt-payments)(\/|$)/.test(p)) return "debts";
  if (/^\/api\/(savings|savings-movements)(\/|$)/.test(p)) return "savings";
  if (/^\/api\/categories(\/|$)/.test(p)) return "categories";
  if (p === "/api/rules/test") return null; // hanya uji, tidak menyimpan
  if (/^\/api\/rules(\/|$)/.test(p)) return "categories";
  return null;
}

/** Bagian aplikasi untuk sebuah halaman (untuk banner "hanya lihat"). */
export function areaOfPage(pathname: string): Area | null {
  if (/^\/(transaksi|impor)(\/|$)/.test(pathname)) return "transactions";
  if (/^\/(rekening|investasi|kartu-kredit)(\/|$)/.test(pathname)) return "accounts";
  if (/^\/anggaran(\/|$)/.test(pathname)) return "budgets";
  if (/^\/(tagihan|langganan)(\/|$)/.test(pathname)) return "bills";
  if (/^\/utang-piutang(\/|$)/.test(pathname)) return "debts";
  if (/^\/tabungan(\/|$)/.test(pathname)) return "savings";
  if (/^\/pengaturan\/(kategori|aturan)(\/|$)/.test(pathname)) return "categories";
  return null;
}
