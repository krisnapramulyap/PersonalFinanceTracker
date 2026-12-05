"use client";
import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";

export type HouseholdState =
  | { state: "none"; incoming: { id: string; fromName: string; fromEmail: string } | null }
  | { state: "invited"; partnerEmail: string }
  | { state: "active"; role: "owner" | "member"; partnerName: string; partnerEmail: string };

/** Status akun gabungan; `reload` memuat ulang (data lain berubah: halaman dimuat ulang setelah gabung/putus). */
export function useHousehold() {
  const [data, setData] = useState<HouseholdState | null>(null);
  const reload = useCallback(() => { api<HouseholdState>("/api/household").then(setData).catch(() => setData(null)); }, []);
  useEffect(() => { reload(); }, [reload]);
  return { data, reload, setData };
}
