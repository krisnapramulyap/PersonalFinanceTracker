import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { ALL_EDIT, areaOfApi, areaOfPage, normalizePermissions } from "./permissions";

test("normalizePermissions: kunci hilang/asing = edit, hanya 'view' yang membatasi", () => {
  assert.deepEqual(normalizePermissions(undefined), ALL_EDIT);
  assert.deepEqual(normalizePermissions({ budgets: "view", debts: "hack", x: "view" }), { ...ALL_EDIT, budgets: "view" });
  assert.deepEqual(normalizePermissions([1, 2]), ALL_EDIT);
});

test("areaOfApi memetakan rute ke bagian yang benar", () => {
  const cases: [string, string | null][] = [
    ["/api/entries", "transactions"], ["/api/transactions/abc", "transactions"], ["/api/attachments", "transactions"], ["/api/import/commit", "transactions"],
    ["/api/import/123e4567-e89b-12d3-a456-426614174000", "transactions"], ["/api/import/parse", null],
    ["/api/accounts", "accounts"], ["/api/pockets/move", "accounts"], ["/api/pocket-schedules/run", "accounts"], ["/api/reservations/x", "accounts"],
    ["/api/budgets/copy", "budgets"], ["/api/bills/1/pay", "bills"], ["/api/subscriptions/process", "bills"],
    ["/api/debts/1/payments", "debts"], ["/api/debt-payments/1", "debts"], ["/api/savings/1/moves", "savings"], ["/api/categories/1", "categories"],
    ["/api/backup/restore", "owner-only"], ["/api/preferences", "owner-only"], ["/api/ai/parse", null], ["/api/push", null],
  ];
  for (const [path, want] of cases) assert.equal(areaOfApi(path), want, path);
});

test("areaOfPage memetakan halaman", () => {
  assert.equal(areaOfPage("/transaksi"), "transactions");
  assert.equal(areaOfPage("/rekening/abc"), "accounts");
  assert.equal(areaOfPage("/pengaturan/kategori"), "categories");
  assert.equal(areaOfPage("/dashboard"), null);
});

// Penjaga: rute API baru yang mengubah data HARUS masuk ke sebuah bagian izin, atau sengaja didaftarkan di sini sebagai tidak dibatasi.
const UNRESTRICTED = new Set([
  "/api/ai/ask", "/api/ai/key", "/api/ai/parse", "/api/ai/receipt", "/api/ai/test", "/api/ai/transcribe", // hitung/analisis saja
  "/api/auth/forgot", "/api/auth/login", "/api/auth/logout", "/api/auth/token", "/api/auth/refresh", "/api/auth/sessions", "/api/auth/sessions/123e4567-e89b-12d3-a456-426614174000", "/api/auth/register", "/api/auth/reset", // akun sendiri
  "/api/household", "/api/workspaces", "/api/workspaces/switch", "/api/workspaces/123e4567-e89b-12d3-a456-426614174000", "/api/workspaces/123e4567-e89b-12d3-a456-426614174000/members", "/api/workspaces/123e4567-e89b-12d3-a456-426614174000/respond", "/api/onboarding", "/api/lang", "/api/push", "/api/push/test", "/api/reminders/read", // milik pengguna sendiri
  "/api/import/check", "/api/import/parse", // hanya membaca berkas
  "/api/email-integrations/gmail", "/api/email-integrations/gmail/start", "/api/email-integrations/gmail/connect", "/api/email-integrations/gmail/sync",
  "/api/email-integrations/imports", "/api/email-integrations/imports/123e4567-e89b-12d3-a456-426614174000", // kotak surat milik akun sendiri; transaksinya tetap lewat /api/entries
]);

function routes(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) routes(p, out);
    else if (name === "route.ts") out.push(p);
  }
  return out;
}

test("setiap rute API yang mengubah data punya bagian izin atau dikecualikan secara eksplisit", () => {
  const missing: string[] = [];
  for (const file of routes(join(process.cwd(), "src/app/api"))) {
    const src = readFileSync(file, "utf8");
    if (!/export (const|async function) (POST|PUT|PATCH|DELETE)\b/.test(src)) continue;
    const path = "/" + file.split("src/app/")[1].replace(/\/route\.ts$/, "").replace(/\[\w+\]/g, "123e4567-e89b-12d3-a456-426614174000");
    if (areaOfApi(path) === null && !UNRESTRICTED.has(path)) missing.push(path);
  }
  assert.deepEqual(missing, [], "rute baru perlu dipetakan di src/lib/permissions.ts atau didaftarkan sebagai tidak dibatasi");
});
