/** Satu berkas pesan = pasangan id & en berdampingan; tipe memaksa kedua bahasa punya kunci yang sama persis. */
export function defineMessages<const K extends string>(m: { id: Record<K, string>; en: Record<K, string> }) {
  return m;
}
export type Messages = Record<string, string>;
