import test from "node:test";
import assert from "node:assert/strict";
import { mergeChanges, SYNC_TABLES, type SyncDelete, type SyncUpsert } from "./sync";

const up = (table: SyncUpsert["table"], id: string, seq: number): SyncUpsert => ({ table, id, seq, data: { id } });
const del = (table: SyncDelete["table"], id: string, seq: number): SyncDelete => ({ table, id, seq });

test("mergeChanges: urut nomor lintas tabel, upsert dan delete tercampur", () => {
  const r = mergeChanges([up("transactions", "t1", 5), up("accounts", "a1", 2)], [del("transactions", "t0", 4)], 0, 10);
  assert.deepEqual(r.changes.map((c) => [c.op, c.seq]), [["upsert", 2], ["delete", 4], ["upsert", 5]]);
  assert.equal(r.cursor, 5);
  assert.equal(r.has_more, false);
});

test("mergeChanges: dipotong limit, cursor = nomor terakhir yang dikirim, has_more true", () => {
  const r = mergeChanges([up("transactions", "a", 1), up("transactions", "b", 2), up("transactions", "c", 3)], [], 0, 2);
  assert.deepEqual(r.changes.map((c) => c.seq), [1, 2]);
  assert.equal(r.cursor, 2);
  assert.equal(r.has_more, true);
});

test("mergeChanges: tanpa perubahan, cursor tetap since", () => {
  const r = mergeChanges([], [], 42, 10);
  assert.deepEqual(r, { changes: [], cursor: 42, has_more: false });
});

test("daftar tabel sinkronisasi sama dengan migrasi", async () => {
  const { readFileSync } = await import("node:fs");
  const sql = readFileSync("db/migrations/0017_sync.sql", "utf8");
  const m = sql.match(/foreach t in array array\[([\s\S]*?)\]/);
  const names = [...(m?.[1] ?? "").matchAll(/'([a-z_]+)'/g)].map((x) => x[1]);
  // tabel dari 0017 semuanya ada; tabel tambahan (migrasi berikutnya) harus punya trigger sync_stamp di salah satu migrasi
  for (const n of names) assert.ok((SYNC_TABLES as readonly string[]).includes(n), `${n} hilang dari SYNC_TABLES`);
  const { readdirSync } = await import("node:fs");
  const all = readdirSync("db/migrations").map((f) => readFileSync("db/migrations/" + f, "utf8")).join("\n");
  for (const t of SYNC_TABLES.filter((x) => !names.includes(x))) assert.ok(all.includes(`${t}_sync_stamp`) || new RegExp(`foreach t in array array\\[[^\\]]*'${t}'[^\\]]*\\][\\s\\S]*sync_stamp`).test(all), `${t} belum punya trigger sync_stamp`);
});
