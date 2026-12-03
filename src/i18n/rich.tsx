import type { ReactNode } from "react";

/** Mengubah "teks <b>tebal</b>" dari kamus menjadi elemen React (hanya tag <b>; selain itu tetap teks). */
export function rich(text: string): ReactNode[] {
  return text.split(/(<b>.*?<\/b>)/g).filter(Boolean).map((part, i) =>
    part.startsWith("<b>") ? <b key={i}>{part.slice(3, -4)}</b> : part);
}
