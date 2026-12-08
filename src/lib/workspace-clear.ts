"use client";
import { api } from "@/lib/api";
import { clearAiKey } from "@/lib/ai-key";
import { clearLocalData, LAST_USER_KEY } from "@/lib/offline";

/** Saat logout: hapus data lokal (offline) milik SEMUA ruang akun ini dari perangkat, bukan hanya ruang yang sedang aktif. */
export async function clearAllWorkspaceData(currentId: string): Promise<void> {
  let ids = [currentId];
  try { const r = await api<{ list: { id: string }[] }>("/api/workspaces"); ids = [...new Set([...ids, ...r.list.map((w) => w.id)])]; } catch { /* offline: hapus yang diketahui */ }
  await Promise.all(ids.map((id) => clearLocalData(id)));
  clearAiKey(); // kunci Gemini mode sesi ikut dihapus saat keluar
  try { localStorage.removeItem(LAST_USER_KEY); } catch { /* mode privat */ }
}
