"use client";
import { createContext, useContext } from "react";
import type { TxTab } from "@/components/transaction-modal";

// Dipisah dari app-shell agar halaman yang hanya butuh konteks ini tidak ikut menarik seluruh cangkang aplikasi ke bundelnya.
export const QuickAddContext = createContext<(tab?: TxTab) => void>(() => {});
/** Membuka modal tambah transaksi dari halaman mana saja. */
export const useQuickAdd = () => useContext(QuickAddContext);
