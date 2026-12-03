import { strict as assert } from "node:assert";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { translateServerMessage } from "./server-errors";

function walk(dir: string, out: string[] = []): string[] {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

const ROOT = join(__dirname, "..");
const DB = join(__dirname, "..", "..", "db", "migrations");

/** Kumpulkan literal pesan (tanpa interpolasi) dari HttpError, zod, dan SQL raise exception. */
function collect(): { file: string; msg: string }[] {
  const found: { file: string; msg: string }[] = [];
  for (const f of walk(ROOT).filter((x) => /\.(ts|tsx)$/.test(x) && !/\.test\./.test(x) && !x.includes("/i18n/"))) {
    const src = readFileSync(f, "utf8");
    for (const m of src.matchAll(/HttpError\(\s*\d+\s*,\s*"((?:[^"\\]|\\.)*)"/g)) found.push({ file: f, msg: m[1] });
    for (const m of src.matchAll(/\.(?:min|max|positive|regex|email|refine)\([^)]*?,\s*"((?:[^"\\]|\\.)*)"\)/g)) found.push({ file: f, msg: m[1] });
    for (const m of src.matchAll(/z\.email\("((?:[^"\\]|\\.)*)"\)/g)) found.push({ file: f, msg: m[1] });
    for (const m of src.matchAll(/\.positive\("((?:[^"\\]|\\.)*)"\)/g)) found.push({ file: f, msg: m[1] });
  }
  for (const f of readdirSync(DB).filter((x) => x.endsWith(".sql"))) {
    const sql = readFileSync(join(DB, f), "utf8");
    for (const m of sql.matchAll(/raise exception '((?:[^']|'')*)'/g)) found.push({ file: f, msg: m[1].replace(/''/g, "'").replace(/%/g, "X") });
  }
  return found;
}

test("setiap pesan galat server punya terjemahan Inggris", () => {
  const missing = collect().filter(({ msg }) => !msg.includes("${") && translateServerMessage("en", msg) === msg);
  assert.deepEqual(missing.map((x) => `${x.file}: ${x.msg}`), []);
});

test("jumlah literal terpindai > 100", () => { assert.ok(collect().length > 100, String(collect().length)); });

test("pesan bervariabel diterjemahkan", () => {
  assert.equal(translateServerMessage("en", "Tidak ada utang aktif atas nama Budi."), "There is no active debt under the name Budi.");
  assert.equal(translateServerMessage("en", "Nominal melebihi sisa (Rp1.000)."), "Amount exceeds the remaining balance (Rp1.000).");
  assert.equal(translateServerMessage("en", "name: Nama wajib diisi"), "name: Name is required");
  assert.equal(translateServerMessage("id", "Tagihan tidak ditemukan."), "Tagihan tidak ditemukan.");
});
