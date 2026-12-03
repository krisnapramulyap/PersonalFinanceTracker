"use client";
import { api } from "@/lib/api";
import { cacheGet, cacheSet } from "@/lib/offline";
import type { AccountBalance, Category, Pocket } from "@/lib/types";

export interface RefData { accounts: AccountBalance[]; categories: Category[]; pockets: Pocket[]; fromCache: boolean }

/** Rekening aktif + kategori + Pocket dari server; bila offline, memakai salinan lokal milik akun ini. */
export async function loadRefData(userId: string): Promise<RefData> {
  try {
    const d = await api<{ accounts: AccountBalance[]; categories: Category[]; pockets?: Pocket[] }>("/api/ref");
    const pockets = d.pockets ?? [];
    cacheSet(userId, "accounts", d.accounts);
    cacheSet(userId, "categories", d.categories);
    cacheSet(userId, "pockets", pockets);
    return { ...d, pockets, fromCache: false };
  } catch (err) {
    const [accounts, categories, pockets] = await Promise.all([
      cacheGet<AccountBalance[]>(userId, "accounts"), cacheGet<Category[]>(userId, "categories"), cacheGet<Pocket[]>(userId, "pockets"),
    ]);
    if (accounts && categories) return { accounts, categories, pockets: pockets ?? [], fromCache: true };
    throw err;
  }
}
