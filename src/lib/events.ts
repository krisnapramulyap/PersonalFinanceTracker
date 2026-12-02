"use client";
import { useEffect, useRef } from "react";

const EVENT = "sft:data-changed";

/** Beri tahu halaman lain bahwa data keuangan berubah (mis. transaksi baru disimpan). */
export function emitDataChanged() {
  window.dispatchEvent(new Event(EVENT));
}

export function useDataChanged(callback: () => void) {
  const ref = useRef(callback);
  ref.current = callback;
  useEffect(() => {
    const handler = () => ref.current();
    window.addEventListener(EVENT, handler);
    return () => window.removeEventListener(EVENT, handler);
  }, []);
}
