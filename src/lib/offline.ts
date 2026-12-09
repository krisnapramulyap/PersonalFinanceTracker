"use client";
/**
 * Penyimpanan lokal (IndexedDB) untuk mode offline.
 *  - Satu database PER AKUN (`sft-<userId>`) → data tidak tercampur antar akun.
 *  - `queue`: transaksi yang dicatat saat offline, menunggu sinkronisasi.
 *    Setiap item memakai `client_ref` (UUID) yang sama saat dikirim ulang, sehingga
 *    server menolak duplikat (unique index) walau sinkronisasi terulang/terputus.
 *  - `cache`: salinan rekening & kategori agar form tetap bisa dipakai offline.
 *  - Hanya data transaksi yang disimpan; tidak ada token/kata sandi.
 *  - Saat logout seluruh database akun dihapus (clearLocalData).
 */
import type { AccountBalance, AllocMethod, Category, Pocket } from "@/lib/types";
import type { QueuedEdit } from "@/lib/queue-ops";

export interface QueuedTx {
  client_ref: string; // juga menjadi key
  kind: "income" | "expense" | "transfer" | "debt_payable" | "debt_receivable" | "debt_repay" | "debt_collect";
  amount: number;
  account_id: string;
  to_account_id?: string | null;
  category_id?: string | null;
  fee?: number;
  occurred_at: string;
  description: string | null;
  note: string | null;
  payment_method: string | null;
  source: "manual" | "voice" | "ocr" | "email";
  merchant?: string | null;
  items?: unknown;
  person_name?: string | null; // untuk utang/piutang
  // alokasi Pocket (opsional; tanpa ini transaksi diperlakukan sebagai metode manual)
  alloc_method?: AllocMethod | null;
  alloc_pocket_id?: string | null;
  alloc_overdraw?: boolean | null;
  reserve?: { source_account_id: string; source_pocket_id: string | null; amount: number }[] | null;
  dest_pocket_id?: string | null;
  use_reservation_ids?: string[] | null;
  // multi-mata uang: kurs (asing → IDR) bila rekening asing; nominal yang diterima rekening tujuan asing
  fx_rate?: number | null;
  to_amount?: number | null;
  created_at: string;
  attempts: number;
  last_error?: string | null;
}

const dbName = (userId: string) => `sft-${userId}`;

function open(userId: string): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(dbName(userId), 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      db.createObjectStore("queue", { keyPath: "client_ref" });
      db.createObjectStore("cache");
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx<T>(userId: string, store: "queue" | "cache", mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open(userId);
  return new Promise<T>((resolve, reject) => {
    const t = db.transaction(store, mode);
    const r = fn(t.objectStore(store));
    t.oncomplete = () => { db.close(); resolve(r.result); };
    t.onerror = () => { db.close(); reject(t.error); };
    t.onabort = () => { db.close(); reject(t.error); };
  });
}

export const idbSupported = () => typeof indexedDB !== "undefined";

export type QueueItem = QueuedTx | QueuedEdit;
export const enqueueTx = (userId: string, item: QueueItem) => tx(userId, "queue", "readwrite", (s) => s.put(item));
export const removeQueued = (userId: string, ref: string) => tx(userId, "queue", "readwrite", (s) => s.delete(ref));
export const listQueue = (userId: string) => tx<QueueItem[]>(userId, "queue", "readonly", (s) => s.getAll());

export async function cacheSet(userId: string, key: "accounts" | "categories" | "pockets", value: unknown) {
  try { await tx(userId, "cache", "readwrite", (s) => s.put(value, key)); } catch { /* cache bersifat opsional */ }
}
export async function cacheGet<T>(userId: string, key: "accounts" | "categories" | "pockets"): Promise<T | undefined> {
  try { return await tx<T | undefined>(userId, "cache", "readonly", (s) => s.get(key)); } catch { return undefined; }
}

export async function clearLocalData(userId: string) {
  await new Promise<void>((resolve) => {
    const req = indexedDB.deleteDatabase(dbName(userId));
    req.onsuccess = req.onerror = req.onblocked = () => resolve();
  });
}

export type RefData = { accounts: AccountBalance[]; categories: Category[]; pockets: Pocket[] };

/**
 * Cuplikan baca-saja untuk layar offline (data terakhir yang berhasil dimuat).
 * Disimpan di IndexedDB per ruang (sama seperti antrean), tidak pernah di Cache Storage/service worker,
 * dan ikut terhapus saat keluar (clearLocalData). Selalu bercap waktu agar tidak tampak seperti data terbaru.
 */
export type SnapKey = "dashboard" | "net-worth";
export interface Snap<T> { at: string; data: T }
export const LAST_USER_KEY = "sft-last-data-id";

export async function snapSet(userId: string, key: SnapKey, data: unknown) {
  try { await tx(userId, "cache", "readwrite", (s) => s.put({ at: new Date().toISOString(), data } satisfies Snap<unknown>, `snap:${key}`)); } catch { /* opsional */ }
}
export async function snapGet<T>(userId: string, key: SnapKey): Promise<Snap<T> | undefined> {
  try { return await tx<Snap<T> | undefined>(userId, "cache", "readonly", (s) => s.get(`snap:${key}`)); } catch { return undefined; }
}
