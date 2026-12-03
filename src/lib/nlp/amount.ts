/** Membaca nominal uang dari teks bahasa Indonesia atau Inggris sehari-hari. */

const UNITS: Record<string, number> = {
  nol: 0, satu: 1, se: 1, dua: 2, tiga: 3, empat: 4, lima: 5, enam: 6, tujuh: 7, delapan: 8, sembilan: 9,
  sepuluh: 10, sebelas: 11,
};

export interface AmountMatch {
  value: number;
  start: number;
  end: number;
}

/** "dua puluh lima" -> 25, "tiga ratus lima puluh" -> 350. Null bila bukan angka berbentuk kata. */
function wordsToNumber(words: string[]): number | null {
  let current = 0; // kelompok yang sudah selesai
  let pending = 0; // satuan terakhir yang menunggu pengali (puluh/ratus/belas)
  let seen = false;
  for (const w of words) {
    if (w === "sepuluh") { current += pending + 10; pending = 0; seen = true; }
    else if (w === "sebelas") { current += pending + 11; pending = 0; seen = true; }
    else if (w in UNITS && w !== "se") { pending = UNITS[w]; seen = true; }
    else if (w === "belas") { current += pending + 10; pending = 0; seen = true; }
    else if (w === "puluh") { current += (pending || 1) * 10; pending = 0; seen = true; }
    else if (w === "seratus") { current += 100; seen = true; }
    else if (w === "ratus") { current += (pending || 1) * 100; pending = 0; seen = true; }
    else return null;
  }
  return seen ? current + pending : null;
}

const MULT: Record<string, number> = {
  ribu: 1_000, rb: 1_000, k: 1_000, ceban: 10_000, goban: 50_000, cepe: 100_000, gopek: 500,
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
  const numRe = /(?:rp\.?\s*)?(\d{1,3}(?:,\d{3})+(?!\d)|\d{1,3}(?:\.\d{3})+|\d+\.\d+|\d+(?:,\d+)?)\s*(ribu|rb|k|juta|jt|miliar|mn|mil|m|ceban|goban|cepe|thousand|grand|million|billion|bn)?(?![a-z0-9])/gi;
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
    out.push({ value: Math.round(n), start, end });
    taken.push([start, end]);
  }

  // 2. angka berbentuk kata: "dua puluh ribu", "setengah juta", "seratus lima puluh ribu"
  const wordRe = /\b((?:setengah|se|nol|satu|dua|tiga|empat|lima|enam|tujuh|delapan|sembilan|sepuluh|sebelas|belas|puluh|ratus|seratus|seribu)(?:\s+(?:satu|dua|tiga|empat|lima|enam|tujuh|delapan|sembilan|sepuluh|sebelas|belas|puluh|ratus|seratus))*)\s*(ribu|juta|miliar)\b/g;
  while ((m = wordRe.exec(lower))) {
    const start = m.index;
    const end = m.index + m[0].length;
    if (overlaps(start, end)) continue;
    const unit = MULT[m[2]];
    let base: number | null;
    if (m[1] === "setengah") base = 0.5;
    else base = wordsToNumber(m[1].split(/\s+/));
    if (base === null) continue;
    out.push({ value: Math.round(base * unit), start, end });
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
  // "seribu", "seratus ribu" tertangkap di atas; "setengah juta" juga.
  const specials = /\b(seribu|sejuta|seratus ribu)\b/g;
  while ((m = specials.exec(lower))) {
    const start = m.index;
    const end = start + m[0].length;
    if (overlaps(start, end)) continue;
    const v = m[0] === "seribu" ? 1000 : m[0] === "sejuta" ? 1_000_000 : 100_000;
    out.push({ value: v, start, end });
    taken.push([start, end]);
  }

  return out.sort((a, b) => a.start - b.start);
}
