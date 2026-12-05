import "server-only";
import { Pool, types, type PoolClient } from "pg";

// numeric/int8 -> number (nominal Rupiah aman dalam rentang 2^53); date -> "YYYY-MM-DD" apa adanya
types.setTypeParser(1700, (v) => parseFloat(v));
types.setTypeParser(20, (v) => parseInt(v, 10));
types.setTypeParser(1082, (v) => v);

const g = globalThis as unknown as { __sftPool?: Pool };

export function pool(): Pool {
  if (!g.__sftPool) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL belum diset.");
    g.__sftPool = new Pool({ connectionString: url, max: 5, idleTimeoutMillis: 10_000, connectionTimeoutMillis: 10_000 });
    g.__sftPool.on("error", (e) => console.error("[pg pool]", e.message));
  }
  return g.__sftPool;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Q = <T = any>(text: string, params?: unknown[]) => Promise<T[]>;

async function run<T>(client: PoolClient, fn: (q: Q) => Promise<T>): Promise<T> {
  const q: Q = async (text, params) => (await client.query(text, params as unknown[])).rows;
  return fn(q);
}

/**
 * Menjalankan `fn` dalam SATU transaksi database sebagai pengguna tertentu:
 * `SET LOCAL ROLE app_user` + `app.user_id` → Row Level Security membatasi semua query ke data pengguna ini.
 * `userId` = pemilik data (untuk akun gabungan: pemilik), `actorId` = akun yang login. Rollback otomatis bila `fn` melempar error.
 */
export async function withUser<T>(userId: string, fn: (q: Q) => Promise<T>, actorId: string = userId): Promise<T> {
  const client = await pool().connect();
  try {
    await client.query("begin");
    await client.query("set local role app_user");
    await client.query("select set_config('app.user_id', $1, true)", [userId]);
    await client.query("select set_config('app.actor_id', $1, true)", [actorId]);
    const out = await run(client, fn);
    await client.query("commit");
    return out;
  } catch (e) {
    await client.query("rollback").catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}

/** Tanpa pembatasan RLS — HANYA untuk autentikasi dan cron lintas pengguna. */
export async function withOwner<T>(fn: (q: Q) => Promise<T>): Promise<T> {
  const client = await pool().connect();
  try {
    await client.query("begin");
    const out = await run(client, fn);
    await client.query("commit");
    return out;
  } catch (e) {
    await client.query("rollback").catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}
