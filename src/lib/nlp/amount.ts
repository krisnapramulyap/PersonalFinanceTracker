/** Membaca nominal uang dari teks bahasa Indonesia atau Inggris sehari-hari. */

const UNITS: Record<string, number> = {
  nol: 0, satu: 1, se: 1, dua: 2, tiga: 3, empat: 4, lima: 5, enam: 6, tujuh: 7, delapan: 8, sembilan: 9,
  sepuluh: 10, sebelas: 11,
};

export interface AmountMatch {
  value: number;
  start: number;
  end: number;
  /** satuan terbesar yang dipakai (1000 = ribu, 1e6 = juta) untuk menggabungkan "2 juta 500 ribu" */
  scale?: number;
}

/**
 * Angka berbentuk kata Indonesia dengan satuan majemuk:
 * "dua ribu lima ratus" -> 2.500, "satu juta dua ratus ribu" -> 1.200.000, "dua setengah juta" -> 2.500.000, "satu koma lima juta" -> 1.500.000.
 * Null bila urutannya tidak masuk akal (mis. dua satuan tanpa penghubung).
 */
export function idWordsToNumber(words: string[]): { value: number; scaled: boolean; scale?: number } | null {
  const SCALE: Record<string, number> = { ribu: 1_000, seribu: 1_000, juta: 1_000_000, jeti: 1_000_000, sejuta: 1_000_000, miliar: 1_000_000_000, semiliar: 1_000_000_000 };
  let total = 0;
  let group = 0; // nilai kelompok di bawah 1.000
  let pend = 0; // satuan yang menunggu pengali
  let half = 0;
  let decimals = "";
  let inDecimal = false;
  let scaled = false;
  let seen = false;
  let lastScale = 0;
  let prevScale = Infinity;
  for (const w of words) {
    if (inDecimal && w in UNITS && w !== "se") { decimals += UNITS[w]; seen = true; continue; }
    if (w in SCALE) {
      const sc = SCALE[w];
      if (sc >= prevScale) return null; // urutan skala harus menurun
      let g = group + pend + half;
      if (decimals) g += Number(`0.${decimals}`);
      if (w.startsWith("se") && g === 0) g = 1;
      else if (g === 0) return null;
      total += g * sc;
      group = pend = half = 0; decimals = ""; inDecimal = false; scaled = true; seen = true; lastScale = sc; prevScale = sc;
      continue;
    }
    if (w === "koma") { if (inDecimal || !(group + pend)) return null; inDecimal = true; continue; }
    if (w === "setengah") { if (half) return null; half = 0.5; seen = true; continue; }
    if (inDecimal) return null;
    if (w === "sepuluh") { if (pend) return null; group += 10; seen = true; }
    else if (w === "sebelas") { if (pend) return null; group += 11; seen = true; }
    else if (w === "belas") { if (!pend) return null; group += pend + 10; pend = 0; }
    else if (w === "puluh") { group += (pend || 1) * 10; pend = 0; seen = true; }
    else if (w === "seratus") { if (pend) return null; group += 100; seen = true; }
    else if (w === "ratus") { group += (pend || 1) * 100; pend = 0; seen = true; }
    else if (w in UNITS && w !== "se") { if (pend) return null; pend = UNITS[w]; seen = true; }
    else return null;
  }
  if (!seen) return null;
  if (half && !scaled) return null; // "setengah" tanpa satuan
  const value = total + group + pend;
  if (value <= 0) return null;
  return { value, scaled, scale: lastScale || undefined };
}

const MULT: Record<string, number> = {
  ribu: 1_000, rb: 1_000, k: 1_000, ceban: 10_000, goban: 50_000, gocap: 50_000, cepe: 100_000, cepek: 100_000, gopek: 500, jeti: 1_000_000,
  juta: 1_000_000, jt: 1_000_000, m: 1_000_000, miliar: 1_000_000_000,
  thousand: 1_000, grand: 1_000, million: 1_000_000, mn: 1_000_000, mil: 1_000_000, billion: 1_000_000_000, bn: 1_000_000_000,
};

const EN_UNITS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
  thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
  twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
};

/** "twenty five" -> 25, "one hundred fifty" -> 150, "a hundred" -> 100. */
function englishWordsToNumber(words: string[]): number | null {
  let total = 0;
  let seen = false;
  for (const w of words) {
    if (w === "and") continue;
    if (w === "a") { total += 1; seen = true; }
    else if (w in EN_UNITS) { total += EN_UNITS[w]; seen = true; }
    else if (w === "hundred") { total = (total || 1) * 100; seen = true; }
    else return null;
  }
  return seen ? total : null;
}

/**
 * Menemukan semua nominal. Contoh yang didukung:
 *  "20 ribu", "20rb", "20k", "1,5 juta", "Rp 50.000", "50.000", "7 juta", "tiga puluh ribu", "setengah juta", "seratus ribu"
 */
export function findAmounts(text: string): AmountMatch[] {
  const out: AmountMatch[] = [];
  const lower = text.toLowerCase();
  const taken: [number, number][] = [];
  const overlaps = (s: number, e: number) => taken.some(([a, b]) => s < b && e > a);

  // 1. angka + satuan opsional: "Rp 1.250.000", "1,5 juta", "20rb"
  const numRe = /(?:rp\.?\s*)?(\d{1,3}(?:,\d{3})+(?!\d)|\d{1,3}(?:\.\d{3})+|\d+\.\d+|\d+(?:,\d+)?)\s*(ribu|rb|k|juta|jt|jeti|miliar|mn|mil|m|ceban|goban|gocap|cepek|cepe|thousand|grand|million|billion|bn)?(?![a-z0-9])/gi;
  let m: RegExpExecArray | null;
  while ((m = numRe.exec(lower))) {
    const raw = m[1];
    const unit = m[2]?.toLowerCase();
    const hasRp = /^rp/i.test(m[0]);
    let n: number;
    if (/^\d{1,3}(,\d{3})+$/.test(raw)) n = Number(raw.replace(/,/g, "")); // 1,500 (format Inggris)
    else if (/^\d{1,3}(\.\d{3})+$/.test(raw)) n = Number(raw.replace(/\./g, ""));
    else if (raw.includes(",")) n = Number(raw.replace(",", "."));
    else if (/^\d+\.\d+$/.test(raw)) n = unit ? Number(raw) : Number(raw.replace(".", ""));
    else n = Number(raw);
    if (unit) n *= MULT[unit];
    // Angka kecil tanpa "Rp"/satuan (mis. "2 porsi", "tanggal 5") bukan nominal
    if (!unit && !hasRp && n < 1000) continue;
    if (!Number.isFinite(n) || n <= 0) continue;
    const start = m.index;
    const end = m.index + m[0].length;
    out.push({ value: Math.round(n), start, end, scale: unit && MULT[unit] >= 1000 ? MULT[unit] : undefined });
    taken.push([start, end]);
  }

  // 2. angka berbentuk kata (ucapan): "dua puluh ribu", "dua ribu lima ratus", "satu juta dua ratus ribu", "dua setengah juta", "satu koma lima juta"
  const W = "setengah|koma|nol|satu|dua|tiga|empat|lima|enam|tujuh|delapan|sembilan|sepuluh|sebelas|belas|puluh|ratus|ribu|juta|jeti|miliar|seratus|seribu|sejuta|semiliar|dan";
  const runRe = new RegExp(`\\b(?:${W})(?:\\s+(?:${W}))*\\b`, "g");
  while ((m = runRe.exec(lower))) {
    const start = m.index;
    const end = m.index + m[0].length;
    if (overlaps(start, end)) continue;
    const r = idWordsToNumber(m[0].split(/\s+/).filter((w) => w !== "dan"));
    if (!r) continue;
    if (!r.scaled && r.value < 1000) continue; // "dua porsi" bukan nominal
    out.push({ value: Math.round(r.value), start, end, scale: r.scale });
    taken.push([start, end]);
  }
  // slang: "goceng" (5.000), "ceban" (10.000), "gocap/goban" (50.000), "cepek" (100.000), "seceng" (1.000), "gopek" (500)
  const slangRe = /\b(seceng|goceng|gopek|ceban|goban|gocap|cepek)\b/g;
  while ((m = slangRe.exec(lower))) {
    const start = m.index;
    const end = start + m[0].length;
    if (overlaps(start, end)) continue;
    const v = ({ seceng: 1000, goceng: 5000, gopek: 500, ceban: 10_000, goban: 50_000, gocap: 50_000, cepek: 100_000 } as Record<string, number>)[m[0]];
    out.push({ value: v, start, end });
    taken.push([start, end]);
  }
  // 2b. angka berbentuk kata Inggris: "twenty thousand", "half a million", "a hundred thousand"
  const enRe = /\b(half a|(?:a|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|and)(?:[\s-]+(?:a|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|and))*)\s+(thousand|million|billion|grand)\b/g;
  while ((m = enRe.exec(lower))) {
    const start = m.index;
    const end = m.index + m[0].length;
    if (overlaps(start, end)) continue;
    const base = m[1] === "half a" ? 0.5 : englishWordsToNumber(m[1].split(/[\s-]+/));
    if (base === null) continue;
    out.push({ value: Math.round(base * MULT[m[2]]), start, end });
    taken.push([start, end]);
  }
  return mergeCompound(out, lower);
}

/** "2 juta 500 ribu" -> 2.500.000: dua nominal bersatuan berurutan (besar lalu kecil) digabung. */
function mergeCompound(list: AmountMatch[], text: string): AmountMatch[] {
  const sorted = [...list].sort((a, b) => a.start - b.start);
  const res: AmountMatch[] = [];
  for (const cur of sorted) {
    const prev = res[res.length - 1];
    if (prev && prev.scale && cur.scale && prev.scale > cur.scale && cur.value < prev.scale && /^\s*(?:dan\s+)?$/.test(text.slice(prev.end, cur.start))) {
      res[res.length - 1] = { value: prev.value + cur.value, start: prev.start, end: cur.end, scale: cur.scale };
    } else res.push(cur);
  }
  return res;
}
