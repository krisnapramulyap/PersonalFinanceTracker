"use client";
import { api } from "@/lib/api";
import { cacheGet, cacheSet } from "@/lib/offline";
import type { AccountBalance, Category } from "@/lib/types";

export interface RefData { accounts: AccountBalance[]; categories: Category[]; fromCache: boolean }

/** Rekening aktif + kategori dari server; bila offline, memakai salinan lokal milik akun ini. */
export async function loadRefData(userId: string): Promise<RefData> {
  try {
    const d = await api<{ accounts: AccountBalance[]; categories: Category[] }>("/api/ref");
    cacheSet(userId, "accounts", d.accounts);
    cacheSet(userId, "categories", d.categories);
    return { ...d, fromCache: false };
  } catch (err) {
    const [accounts, categories] = await Promise.all([cacheGet<AccountBalance[]>(userId, "accounts"), cacheGet<Category[]>(userId, "categories")]);
    if (accounts && categories) return { accounts, categories, fromCache: true };
    throw err;
  }
}
