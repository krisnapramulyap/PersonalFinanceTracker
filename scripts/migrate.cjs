// Menjalankan migrasi SQL di db/migrations secara berurutan (idempoten; dicatat di tabel schema_migrations).
// Pemakaian: DATABASE_URL=... node scripts/migrate.cjs   (dipakai juga oleh `vercel-build`)
const fs = require("fs");
const path = require("path");
const { Client } = require("pg");

async function main() {
  // Build preview tidak boleh mengubah skema database yang mungkin dipakai bersama produksi.
  // Beri MIGRATE_PREVIEW=1 pada environment Preview HANYA bila Preview memakai database/branch Neon sendiri.
  if (process.env.VERCEL_ENV === "preview" && process.env.MIGRATE_PREVIEW !== "1") {
    console.log("[migrate] build preview — migrasi dilewati (set MIGRATE_PREVIEW=1 bila Preview punya database sendiri).");
    return;
  }
  const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
  if (!url) {
    console.log("[migrate] DATABASE_URL tidak diset — lewati migrasi.");
    return;
  }
  const client = new Client({ connectionString: url });
  await client.connect();
  try {
    await client.query("create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())");
    await client.query("select pg_advisory_lock(727274)"); // cegah migrasi ganda saat build paralel
    const dir = path.join(__dirname, "..", "db", "migrations");
    const files = fs.readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();
    const done = new Set((await client.query("select name from schema_migrations")).rows.map((r) => r.name));
    for (const f of files) {
      if (done.has(f)) continue;
      console.log(`[migrate] menerapkan ${f}`);
      await client.query("begin");
      try {
        await client.query(fs.readFileSync(path.join(dir, f), "utf8"));
        await client.query("insert into schema_migrations (name) values ($1)", [f]);
        await client.query("commit");
      } catch (e) {
        await client.query("rollback");
        throw new Error(`Migrasi ${f} gagal: ${e.message}`);
      }
    }
    console.log("[migrate] selesai.");
  } finally {
    await client.query("select pg_advisory_unlock(727274)").catch(() => {});
    await client.end();
  }
}

main().catch((e) => { console.error(e.message); process.exit(1); });
