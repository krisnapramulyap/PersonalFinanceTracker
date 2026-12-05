"use client";
import { useEffect, useRef, useState } from "react";
import { formatRupiah } from "@/lib/format";

/** Angka Rupiah yang "menghitung" halus saat pertama tampil (±0,35 dtk). Perubahan berikutnya langsung tampil. Nonaktif bila perangkat meminta kurangi gerakan. */
export function Money({ value }: { value: number }) {
  const [shown, setShown] = useState(0);
  const from = useRef(0);
  const first = useRef(true);
  useEffect(() => {
    const intro = first.current; first.current = false;
    if (!intro || typeof window === "undefined" || window.matchMedia("(prefers-reduced-motion: reduce)").matches || from.current === value) { from.current = value; setShown(value); return; }
    const start = from.current, delta = value - start, t0 = performance.now(), dur = 350;
    let raf = 0;
    const tick = (now: number) => {
      const p = Math.min(1, (now - t0) / dur);
      setShown(Math.round(start + delta * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(tick); else from.current = value;
    };
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); from.current = value; };
  }, [value]);
  return <span aria-label={formatRupiah(value)}>{formatRupiah(shown)}</span>;
}
