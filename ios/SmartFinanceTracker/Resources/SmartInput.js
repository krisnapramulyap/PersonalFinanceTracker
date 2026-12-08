// DIBUAT OTOMATIS oleh scripts/build-ios-parser.mjs. Jangan diubah langsung.
// sources-sha256: f2e37dc578eecdf63db0df83b547893d8978c739b981bc2aea638a4e1f18a1fc
const SFT = {};
// src/lib/nlp/amount.ts
(() => {

/** Membaca nominal uang dari teks bahasa Indonesia atau Inggris sehari-hari. */

const UNITS                         = {
  nol: 0, satu: 1, se: 1, dua: 2, tiga: 3, empat: 4, lima: 5, enam: 6, tujuh: 7, delapan: 8, sembilan: 9,
  sepuluh: 10, sebelas: 11,
};

                              
                
                
              
                                                                                                     
                 
 

/**
 * Angka berbentuk kata Indonesia dengan satuan majemuk:
 * "dua ribu lima ratus" -> 2.500, "satu juta dua ratus ribu" -> 1.200.000, "dua setengah juta" -> 2.500.000, "satu koma lima juta" -> 1.500.000.
 * Null bila urutannya tidak masuk akal (mis. dua satuan tanpa penghubung).
 */
function idWordsToNumber(words          )                                                            {
  const SCALE                         = { ribu: 1_000, seribu: 1_000, juta: 1_000_000, jeti: 1_000_000, sejuta: 1_000_000, miliar: 1_000_000_000, semiliar: 1_000_000_000 };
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

const MULT                         = {
  ribu: 1_000, rb: 1_000, k: 1_000, ceban: 10_000, goban: 50_000, gocap: 50_000, cepe: 100_000, cepek: 100_000, gopek: 500, jeti: 1_000_000,
  juta: 1_000_000, jt: 1_000_000, m: 1_000_000, miliar: 1_000_000_000,
  thousand: 1_000, grand: 1_000, million: 1_000_000, mn: 1_000_000, mil: 1_000_000, billion: 1_000_000_000, bn: 1_000_000_000,
};

const EN_UNITS                         = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
  thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
  twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
};

/** "twenty five" -> 25, "one hundred fifty" -> 150, "a hundred" -> 100. */
function englishWordsToNumber(words          )                {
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
function findAmounts(text        )                {
  const out                = [];
  const lower = text.toLowerCase();
  const taken                     = [];
  const overlaps = (s        , e        ) => taken.some(([a, b]) => s < b && e > a);

  // 1. angka + satuan opsional: "Rp 1.250.000", "1,5 juta", "20rb"
  const numRe = /(?:rp\.?\s*)?(\d{1,3}(?:,\d{3})+(?!\d)|\d{1,3}(?:\.\d{3})+|\d+\.\d+|\d+(?:,\d+)?)\s*(ribu|rb|k|juta|jt|jeti|miliar|mn|mil|m|ceban|goban|gocap|cepek|cepe|thousand|grand|million|billion|bn)?(?![a-z0-9])/gi;
  let m                        ;
  while ((m = numRe.exec(lower))) {
    const raw = m[1];
    const unit = m[2]?.toLowerCase();
    const hasRp = /^rp/i.test(m[0]);
    let n        ;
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
    const v = ({ seceng: 1000, goceng: 5000, gopek: 500, ceban: 10_000, goban: 50_000, gocap: 50_000, cepek: 100_000 }                          )[m[0]];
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
function mergeCompound(list               , text        )                {
  const sorted = [...list].sort((a, b) => a.start - b.start);
  const res                = [];
  for (const cur of sorted) {
    const prev = res[res.length - 1];
    if (prev && prev.scale && cur.scale && prev.scale > cur.scale && cur.value < prev.scale && /^\s*(?:dan\s+)?$/.test(text.slice(prev.end, cur.start))) {
      res[res.length - 1] = { value: prev.value + cur.value, start: prev.start, end: cur.end, scale: cur.scale };
    } else res.push(cur);
  }
  return res;
}

Object.assign(SFT, { idWordsToNumber, findAmounts });
})();
// src/lib/nlp/parse.ts
(() => {
const { findAmounts } = SFT;
/**
 * Pemroses kalimat transaksi bahasa Indonesia dan Inggris (tanpa AI eksternal, berjalan di perangkat).
 * Dipakai untuk input suara/ketik kalimat. Hasilnya SELALU dikonfirmasi pengguna sebelum disimpan.
 */

                       
                                     
                                                        
                                                             
                                            
                      // orang membayar utang kepada saya

                                                                        

/** Bagian yang tidak bisa dipastikan dari ketikan: UI meminta pengguna memilih sebelum menyimpan. */
                            
                                                         
                                                                          
                                                             
                        
 

                             
                  
                 
                      
                              
                           
                             
                        
                   
                     
                            
 

                               
                           
                                                                                                                           
                                                              
             
                                                                                                    
                       
 

// ---------------------------------------------------------------- kategori
const EXPENSE_CATEGORY_KEYWORDS                     = [
  ["Cicilan", /\b(cicilan|cicil|angsuran|kredit motor|kredit mobil|kpr|paylater|installment|instalment|loan payment|mortgage|car loan|motorbike loan)\b/],
  ["Tagihan", /\b(biaya admin|admin bank|admin|biaya bank|biaya transfer|provisi|listrik|pln|token|pdam|air bulan|internet|indihome|wifi|pulsa|paket data|telepon|bpjs|tagihan|pajak|asuransi|electricity|water bill|utility|utilities|phone bill|insurance|tax|bill|bills|data plan|mobile credit)\b/],
  ["Transportasi", /\b(etoll|e-toll|tiket bus|tiket travel|stnk|samsat|ganti ban|tambal ban|cuci motor|cuci mobil|bengkel|spbu|top up flazz|kartu tol|ongkir ojek|motor|mobil|bensin|pertalite|pertamax|solar|parkir|tol|ojek|ojol|grab|gojek|gocar|maxim|bus|busway|transjakarta|krl|kereta|mrt|lrt|angkot|taksi|taxi|servis motor|service motor|ganti oli|gas|fuel|petrol|gasoline|parking|toll|uber|lyft|bus fare|train|subway|metro|commute|car service|oil change|ride)\b/],
  ["Makanan & Minuman", /\b(makanan|minuman|nasi goreng|mie instan|indomie|cemilan|camilan|es teh|es jeruk|susu|kebab|dimsum|siomay|batagor|pecel|gado-gado|rawon|rendang|padang|bakmi|tahu|tempe|telur|daging|ikan|buah|donat|donut|kue|cake|brownies|pempek|cilok|cireng|batagor|ramen|sushi|steak|salad|boba|cappuccino|latte|matcha|burger|kfc|mcd|mcdonald|starbucks|sarapan|makan siang|makan malam|makan pagi|makan|nasi|mie|mi ayam|bakso|soto|sate|ayam|kopi|teh|minum|boba|jus|roti|sarapan|lunch|dinner|resto|restoran|warteg|warung|cafe|kafe|snack|jajan|gofood|grabfood|shopeefood|galon air minum|es krim|martabak|gorengan|bubur|geprek|seblak|food|eat|ate|meal|rice|noodles|chicken|coffee|tea|drink|juice|bread|breakfast|restaurant|snack|snacks|pizza|burger|groceries|grocery|ice cream|dessert|takeout|takeaway|delivery)\b/],
  ["Kesehatan", /\b(paracetamol|panadol|betadine|masker|antibiotik|bpjs kesehatan|lab|cek darah|terapi|fisioterapi|optik|kacamata|lensa kontak|dokter|obat|apotek|rumah sakit|klinik|vitamin|periksa|rontgen|gigi|medical|checkup|check up|doctor|medicine|pharmacy|hospital|clinic|vitamins|dentist|dental|health|medical)\b/],
  ["Hiburan", /\b(bowling|billiard|biliar|timezone|arcade|wahana|tiket konser|tiket film|langganan game|top up game|diamond|robux|vcs|genshin|mobile legends|ml|pubg|nongkrong|nonton|bioskop|film|game|netflix|spotify|youtube|konser|karaoke|hiburan|steam|playstation|disney|movie|movies|cinema|games|gaming|concert|entertainment|streaming|hulu|prime video)\b/],
  ["Pendidikan", /\b(sekolah|kuliah|spp|ukt|buku|kursus|les|seminar|pelatihan|workshop|alat tulis|udemy|school|tuition|college|university|books|book|course|courses|class|seminar|training|stationery|education)\b/],
  ["Liburan", /\b(liburan|hotel|penginapan|villa|tiket pesawat|tiket kereta|wisata|traveloka|tiket\.com|homestay|resort|vacation|holiday|flight|airfare|plane ticket|train ticket|trip|airbnb|booking|tour|travel)\b/],
  ["Investasi", /\b(saham|reksadana|reksa dana|emas|crypto|kripto|bitcoin|obligasi|deposito|investasi|sbn|stock|stocks|shares|mutual fund|gold|bonds|deposit|investment|invest|etf)\b/],
  ["Kebutuhan Rumah", /\b(shampo|sampo|sabun mandi|sabun cuci|pasta gigi|odol|sikat gigi|pewangi|pelembut|pembalut|popok|diapers|lampu|baterai|kantong sampah|sapu|pel lantai|spons|rinso|molto|sunlight|pepsodent|pampers|obat nyamuk|tissue|laundry|londri|gas 3 kg|air galon|isi galon|token listrik rumah|perabotan|galon|gas elpiji|elpiji|sabun|deterjen|sayur|beras|minyak goreng|perabot|kebutuhan rumah|sewa kos|kontrakan|sewa rumah|perbaikan rumah|belanja bulanan|belanja dapur|alfamart|indomaret|pasar|tisu|pembersih|household|detergent|soap|cooking oil|furniture|rent|home repair|monthly groceries|tissue|cleaning|supermarket|market)\b/],
  ["Belanja", /\b(kado|parfum|make up|makeup|lipstik|handuk|sprei|bantal|jam|dompet kulit|sandal|kemeja|dress|hoodie|celana|laptop|hp baru|headset|charger|casing|power bank|mouse|keyboard|belanja|baju|kaos|celana|sepatu|tas|jaket|tokopedia|shopee|lazada|blibli|tiktok shop|aksesoris|elektronik|gadget|skincare|kosmetik|parfum|jam tangan|shopping|shirt|t-shirt|pants|shoes|bag|jacket|amazon|clothes|clothing|accessories|electronics|cosmetics|perfume|watch|bought|shop)\b/],
];

const INCOME_CATEGORY_KEYWORDS                     = [
  ["Gaji", /\b(gaji|gajian|salary|upah bulanan|wage|wages|paycheck|payday|pay day)\b/],
  ["Bonus", /\b(bonus|thr|insentif|tunjangan|allowance|incentive)\b/],
  ["Freelance", /\b(freelance|proyek|project|honor|fee|komisi|jasa|contract work|gig|consulting|commission|royalty)\b/],
  ["Bisnis", /\b(jualan|jual|menjual|dijual|penjualan|omzet|omset|usaha|dagang|laba|untung|sold|sell|sale|sales|revenue|business)\b/],
  ["Investasi", /\b(dividen|bunga|profit|keuntungan investasi|cuan|dividend|dividends|interest|investment return|returns|capital gain)\b/],
  ["Hadiah", /\b(hadiah|angpao|ang pao|kado|hibah|warisan|cashback|undian|giveaway|gift|present|prize|reward|giveaway|inheritance)\b/],
];

/** Kata utama kategori buatan pengguna (≥4 huruf) yang disebut dalam kalimat. */
function userCategoryMatch(clauseLower        , kind                      , cats                             )                {
  if (!cats) return null;
  let best                                       = null;
  for (const c of cats) {
    if (c.kind !== kind) continue;
    const full = c.name.toLowerCase().trim();
    const keys = [full, ...full.split(/[^\p{L}0-9]+/u).filter((w) => w.length >= 4)];
    for (const k of keys) {
      if (k.length < 4) continue;
      const re = new RegExp(`(?<![\\p{L}0-9])${k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}0-9])`, "u");
      if (re.test(clauseLower) && (!best || k.length > best.len)) best = { name: c.name, len: k.length };
    }
  }
  return best?.name ?? null;
}

function suggestCategoryName(text        , kind                      )                {
  const t = text.toLowerCase();
  for (const [name, re] of kind === "expense" ? EXPENSE_CATEGORY_KEYWORDS : INCOME_CATEGORY_KEYWORDS) {
    if (re.test(t)) return name;
  }
  return kind === "expense" ? "Lainnya" : "Penghasilan Lainnya";
}

// ---------------------------------------------------------------- tanggal
const TIME_OF_DAY                               = [
  [/\b(pagi|morning)\b/, [7, 0]],
  [/\b(siang|noon|lunchtime)\b/, [12, 30]],
  [/\bafternoon\b/, [15, 0]],
  [/\b(sore|evening)\b/, [16, 0]],
  [/\b(malam|tengah malam|night|tonight)\b/, [20, 0]],
  [/\bsubuh\b/, [5, 0]],
];

                                                                                                         

function readDateHint(t        )           {
  const hint           = { dayOffset: null, dayOfMonth: null, time: null };
  let m                         ;
  if (/\b(kemarin lusa|lusa kemarin|day before yesterday)\b/.test(t)) hint.dayOffset = -2;
  else if (/\b(kemarin|yesterday)\b/.test(t)) hint.dayOffset = -1;
  else if ((m = t.match(/\b(\d{1,2})\s+hari\s+(?:yang\s+)?lalu\b/) ?? t.match(/\b(\d{1,2})\s+days?\s+ago\b/))) hint.dayOffset = -Number(m[1]);
  else if (/\b(minggu\s+(?:yang\s+)?lalu|last week|a week ago)\b/.test(t)) hint.dayOffset = -7;
  else if (/\b(hari ini|tadi|barusan|baru saja|baru aja|sekarang|today|earlier|just now|this morning|this afternoon|this evening|tonight)\b/.test(t)) hint.dayOffset = 0;
  if ((m = t.match(/\btanggal\s+(\d{1,2})\b/) ?? t.match(/\b(?:on\s+)?the\s+(\d{1,2})(?:st|nd|rd|th)\b/) ?? t.match(/\bon\s+(\d{1,2})(?:st|nd|rd|th)\b/))) hint.dayOfMonth = Number(m[1]);
  if (/\b(tadi|kemarin|hari ini|barusan|yesterday|today|earlier|just now|tonight|this (?:morning|afternoon|evening))\b/.test(t) || hint.dayOffset !== null) {
    for (const [re, tm] of TIME_OF_DAY) if (re.test(t)) { hint.time = tm; break; }
  }
  return hint;
}

function resolveDate(hint          , now      )       {
  const d = new Date(now);
  if (hint.dayOfMonth !== null) {
    d.setDate(1);
    if (hint.dayOfMonth > now.getDate()) d.setMonth(d.getMonth() - 1); // tanggal di masa depan -> bulan lalu
    d.setDate(Math.min(hint.dayOfMonth, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
    d.setHours(12, 0, 0, 0);
  } else if (hint.dayOffset) {
    d.setDate(d.getDate() + hint.dayOffset);
    d.setHours(12, 0, 0, 0);
  }
  if (hint.time) d.setHours(hint.time[0], hint.time[1], 0, 0);
  if (d.getTime() > now.getTime()) return now; // tidak mencatat di masa depan
  return d;
}

// ---------------------------------------------------------------- rekening
const norm = (s        ) => s.toLowerCase().replace(/[-_.]/g, "").replace(/\s+/g, " ").trim();

/** Kata pembuka nama rekening yang terlalu umum untuk dipakai sendirian ('uang masuk' bukan rekening Uang Tunai). */
const GENERIC_FIRST = new Set(["uang", "bank", "kartu", "dompet", "rekening", "akun", "saldo", "dana", "tabungan", "kas", "e", "ewallet"]);

                                                                                                                                                  

function findAccountMentions(clauseLower        , accounts                )                   {
  const t = norm(clauseLower);
  const found                   = [];
  const addMention = (account              , index        , len        , exact = false) => {
    if (found.some((f) => f.account.id === account.id)) return;
    const before = t.slice(Math.max(0, index - 22), index);
    const prep                         =
      /\b(dari|via|pakai|memakai|menggunakan|lewat|dengan|pake|from|using|with|by|through)\s+(?:my\s+|the\s+)?(?:rekening\s+|akun\s+|bank\s+|dompet\s+|e-?wallet\s+|account\s+)?$/.test(before) ? "from"
      : /\b(ke|kepada|untuk|masuk ke|to|into|onto)\s+(?:my\s+|the\s+)?(?:rekening\s+|akun\s+|bank\s+|dompet\s+|e-?wallet\s+|account\s+)?$/.test(before) ? "to"
      : null;
    found.push({ account, index, len, prep, exact });
  };

  for (const acc of accounts) {
    const full = norm(acc.name);
    const before = found.length;
    const first = full.split(" ")[0];
    const last = full.split(" ").pop() ?? "";
    const keys = [...new Set([full, first.length >= 3 && !GENERIC_FIRST.has(first) ? first : GENERIC_FIRST.has(first) && last.length >= 3 && !GENERIC_FIRST.has(last) ? last : ""])].filter(Boolean);
    for (const key of keys) {
      const re = new RegExp(`(?<![a-z0-9])${key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?:nya)?(?![a-z0-9])`);
      const m = re.exec(t);
      if (m) { addMention(acc, m.index, key.length, key === full); break; }
    }
    // nama rekening beberapa kata ditulis urutan lain ("kartu kredit bca" vs "bca kartu kredit")
    const words = full.split(" ").filter((w) => w.length >= 2);
    if (found.length === before && words.length >= 2 && words.every((w) => new RegExp(`(?<![a-z0-9])${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![a-z0-9])`).test(t))) {
      addMention(acc, Math.min(...words.map((w) => t.indexOf(w))), full.length);
    }
  }
  // sinonim "tunai / cash / uang tunai / dompet" -> rekening bertipe cash
  const cash = accounts.find((a) => a.type === "cash");
  if (cash) {
    const m = /(?<![a-z0-9])(uang tunai|tunai|cash|kas)(?![a-z0-9])/.exec(t);
    if (m) addMention(cash, m.index, m[0].length);
  }
  // sebutan di dalam sebutan lain yang lebih panjang ('bca' di dalam 'cc bca') dibuang
  const kept = found.filter((a) => !found.some((b) => b !== a && b.len > a.len && a.index >= b.index && a.index + a.len <= b.index + b.len));
  // di tempat yang sama, rekening yang namanya persis disebut mengalahkan yang hanya cocok sebagian kata ("BCA" vs "BCA Giro")
  for (const a of [...kept]) {
    if (!a.exact && kept.some((b) => b !== a && b.exact && b.index === a.index)) kept.splice(kept.indexOf(a), 1);
  }
  // dua rekening berbeda cocok pada tempat yang sama (mis. "bca" untuk "BCA Tabungan" dan "BCA Giro"): ambigu
  for (const a of kept) {
    const same = kept.filter((b) => b !== a && b.index === a.index && b.len === a.len).map((b) => b.account);
    if (same.length) a.alts = same;
  }
  const seen = new Set        ();
  const uniq = kept.filter((a) => (seen.has(`${a.index}:${a.len}`) ? false : (seen.add(`${a.index}:${a.len}`), true)));
  return uniq.sort((a, b) => a.index - b.index);
}

// ---------------------------------------------------------------- pemisahan kalimat
const SEPARATORS = /\s*(?:;|\.\s+|,\s+(?=[a-z])|(?<!hari |minggu |bulan |yang |tahun )\blalu\b|\bkemudian\b|\bterus\b|\bhabis itu\b|\bsetelah itu\b|\bserta\b|\bdan\b|\bthen\b|\bafter that\b|\band\b|\balso\b)\s*/i;

/** Setiap baris adalah catatan sendiri; baris tanpa nominal ("beli makan ayam") menyatu dengan baris berikutnya ("goreng 15.000"). */
function splitInput(text        , refs           = [])           {
  const out           = [];
  let carry = "";
  for (const raw of text.split(/\r?\n+/)) {
    const line = raw.trim();
    if (!line) continue;
    const joined = carry ? `${carry} ${line}` : line;
    if (!findAmounts(line).length) { carry = joined; continue; }
    carry = "";
    out.push(...splitClauses(joined, refs).flatMap(splitByAmounts));
  }
  if (carry && out.length) out[out.length - 1] += ` ${carry}`;
  return out;
}

/** Klausa tanpa nominal yang merujuk nominal sebelumnya ("uang masuk ke bca sejumlah tersebut"). */
const REF_RE = /\b(sejumlah|sebesar|senilai|sebanyak|segitu)\b.*\b(tersebut|itu|tadi)\b|\bnominal (yang )?sama\b|\bsegitu\b/i;

function splitClauses(text        , refs           = [])           {
  const raw = text.replace(/\s+/g, " ").trim().split(SEPARATORS).map((s) => s?.trim()).filter(Boolean)            ;
  const out           = [];
  let carry = "";
  for (const seg of raw) {
    const hasAmount = findAmounts(seg).length > 0;
    if (!hasAmount && REF_RE.test(seg)) { refs.push(seg); continue; }
    if (hasAmount) {
      out.push(carry ? `${carry} ${seg}` : seg);
      carry = "";
    } else if (out.length && !carry && /\b(pakai|via|dari|ke|lewat|menggunakan|pake|using|with|from|to)\b/i.test(seg.slice(0, 8))) {
      out[out.length - 1] += ` ${seg}`; // keterangan rekening milik kalimat sebelumnya
    } else {
      carry = carry ? `${carry} ${seg}` : seg;
    }
  }
  if (carry && out.length) out[out.length - 1] += ` ${carry}`;
  return out;
}

/** Beberapa nominal dalam satu klausa tanpa pemisah ("beli sabun 5.500 beli makan 12.000"): pecah per transaksi. */
const ACTION_WORD = /^(beli|membeli|bayar|membayar|belanja|makan|minum|isi|top|topup|terima|menerima|dapat|dapet|gaji|jual|menjual|pinjam|meminjam|meminjamkan|pinjamkan|kasih|transfer|tf|kirim|tarik|setor|bought|buy|paid|pay|spent|got|received|sold|lent|borrowed|sewa|servis|service|parkir|donasi|traktir|bayarin|talangin|nalangin|cicil|lunasi|melunasi)$/i;
const PREP_WORD = /^(pakai|pake|via|dari|ke|lewat|menggunakan|dengan|using|with|from|to)$/i;
function splitByAmounts(clause        )           {
  let amts = findAmounts(clause);
  if (amts.length < 2) return [clause];
  // transfer yang menyebut nominal dua kali ("transfer dari A 3.000.000 ke B 3.000.000"): nominal kedua hanya pengulangan
  if (/\b(transfer|tf|kirim|pindah|transferred|move)\b/i.test(clause)) {
    const merged              = [];
    for (const a of amts) {
      const last = merged[merged.length - 1];
      if (last && last.value === a.value && /\b(ke|to|kepada)\b/i.test(clause.slice(last.end, a.start))) merged[merged.length - 1] = { ...last, end: a.end };
      else merged.push(a);
    }
    amts = merged;
    if (amts.length < 2) return [clause];
  }
  const parts           = [];
  let from = 0;
  for (let i = 0; i < amts.length - 1; i++) {
    const gapStart = amts[i].end, gapEnd = amts[i + 1].start;
    const gap = clause.slice(gapStart, gapEnd);
    const toks = [...gap.matchAll(/\S+/g)].map((m) => ({ w: m[0], at: gapStart + (m.index ?? 0) }));
    let cut        ;
    const lastVerb = toks.find((t) => ACTION_WORD.test(t.w.replace(/[^\p{L}]/gu, "")));
    if (lastVerb) cut = lastVerb.at;
    else if (toks.length && PREP_WORD.test(toks[0].w)) cut = toks.length >= 3 ? toks[2].at : toks.length === 2 ? gapEnd : gapEnd; // "pakai BCA" tetap milik transaksi pertama
    else cut = toks.length ? toks[0].at : gapEnd;
    parts.push(clause.slice(from, cut).trim());
    from = cut;
  }
  parts.push(clause.slice(from).trim());
  return parts.filter(Boolean);
}

// ---------------------------------------------------------------- jenis transaksi
const LEND_RE = /\b(meminjamkan|minjamkan|pinjamkan|memberi pinjaman|memberikan pinjaman|kasih pinjam(?:an)?|kasih utang|minjami|meminjami|minjamin|pinjami|talangi|menalangi|nalangi|talangin|nalangin|dipinjam oleh|dipinjam|ngutangin|mengutangi|menghutangi|ngutangi|piutang|lent|lend|loaned|loan to|lending)\b/;
const COLLECT_SUBJECT_RE = /(?:^|\s)(?!saya\b|aku\b|gue\b|gw\b|sy\b)([\p{L}]+)\s+(?:sudah\s+|udah\s+|telah\s+)?(?:bayar|membayar|melunasi|mengembalikan|balikin|nyicil|mencicil|membayarkan)\s+(?:utang|hutang|pinjaman|uang)/u;
const COLLECT_SUBJECT_EN_RE = /(?:^|\s)(?!i\b|we\b|saya\b|aku\b)([\p{L}]+)\s+(?:has\s+|already\s+)?(?:paid me back|repaid me|paid back me|returned (?:my|the) (?:money|loan))/u;
const COLLECT_RE = /\b(pelunasan piutang|dilunasi|dikembalikan oleh|pembayaran utang dari|menerima pelunasan|terima pelunasan|paid me back|repaid me|pays me back|paid back me|returned my (?:money|loan)|debt repayment from)\b/;
const REPAY_RE = /\b(bayar|membayar|melunasi|lunasi|cicil|mencicil|nyicil|membayarkan)\s+(?:utang|hutang|pinjaman)|\b(?:paid|pay|repaid|repay)\s+(?:back|off)\b|\b(?:repaid|repay|repaying)\b/;
const OUT_VERB_RE = /\b(transfer|tf|kirim|kirimin|transferin|setor)\b/;
const LOAN_WORD_RE = /\b(pinjam|pinjaman|dipinjam|utang|hutang|kasbon)\b/;
const BORROW_RE = /\b(kasbon|ngebon|bon|meminjam|pinjam|minjam|ngutang|berutang|berhutang|utang|hutang|pinjaman|dipinjami|dipinjamkan|diutangi|borrowed|borrow|borrowing|owe|debt|loan from)\b/;
const SPEND_WORD_RE = /\b(beli|membeli|bayar|membayar|belanja|makan|minum|bought|buy|paid|pay|spent|sewa|servis|parkir|donasi|traktir|bayarin|cicil|pinjam|utang|hutang|piutang)\b/;
const TRANSFER_RE = /\b(transfer|tf|kirim|pindahkan|pindah dana|pindah saldo|top ?up|topup|isi saldo|tarik tunai|ambil tunai|ambil uang|setor tunai|tarik|setor|transferred|send|sent|move|moved|withdraw|withdrew|deposit|deposited)\b/;
const INCOME_RE = /\b(uang masuk|dana masuk|saldo masuk|kiriman|transferan|ditransfer|terima|menerima|diterima|dapat|dapet|mendapat|mendapatkan|gaji|gajian|bonus|thr|dibayar|dibayarkan|pemasukan|cashback|komisi|honor|upah|dividen|bunga|untung|laba|penjualan|jual|menjual|dijual|jualan|hasil|pendapatan|penghasilan|angpao|hadiah|kado|insentif|refund|pengembalian dana|received|receive|got|earned|earn|salary|income|sold|sell|revenue|wage|wages|paycheck|dividend|interest|reimbursement)\b/;
const EXPENSE_RE = /\b(beli|membeli|bayar|membayar|belanja|traktir|donasi|sedekah|sewa|langganan|cicilan|angsuran|ongkos|biaya|parkir|jajan|makan|isi bensin|isi pulsa|servis|service|keluar|habis|pengeluaran|bayarin|top ?up|topup|bought|buy|paid|pay|spent|spend|purchase|purchased|bill|rent|subscription|installment|fee|fare|ate|eat|lunch|dinner|breakfast|coffee|groceries)\b/;

const NAME_STOP = new Set([
  "rekening", "akun", "bank", "dompet", "uang", "rp", "sebesar", "sejumlah", "sebanyak", "untuk", "pakai", "via", "dari", "ke", "kepada",
  "karena", "tanggal", "hari", "tadi", "kemarin", "barusan", "lewat", "dengan", "sebesarnya", "saya", "aku", "yang", "nya", "sudah", "udah",
  "belum", "lagi", "pada", "sama", "si", "the", "a", "my", "me", "back", "for", "to", "from", "account", "cash", "i", "and", "then", "in", "on", "of", "his", "her", "pak", "bu", "mas", "mbak", "bang", "kak", "om", "tante", "teman", "temen", "kakak", "adik",
]);
const TITLES = new Set(["si", "pak", "bu", "mas", "mbak", "bang", "kak", "om", "tante", "teman", "temen", "kakak", "adik"]);

const titleCase = (s        ) => s.replace(/\b\p{L}/gu, (c) => c.toUpperCase());

function extractPerson(clause        , accounts                , mode                           )                {
  const accountWords = new Set(accounts.flatMap((a) => norm(a.name).split(" ")));
  const words = clause.toLowerCase().replace(/[^\p{L}0-9\s]/gu, " ").split(/\s+/).filter(Boolean);
  const isName = (w        ) => /^\p{L}{2,}$/u.test(w) && !NAME_STOP.has(w) && !accountWords.has(w);

  if (mode === "subject") {
    const low = clause.toLowerCase();
    const m = COLLECT_SUBJECT_RE.exec(low) ?? COLLECT_SUBJECT_EN_RE.exec(low);
    if (m && isName(m[1])) return titleCase(m[1]);
    return null;
  }
  const preps = mode === "to"
    ? ["kepada", "ke", "sama", "pada", "untuk", "to", "lent", "lend", "loaned", "back"]
    : ["dari", "oleh", "sama", "pada", "from", "by"];
  for (let i = 0; i < words.length; i++) {
    if (!preps.includes(words[i])) continue;
    let j = i + 1;
    while (j < words.length && TITLES.has(words[j])) j++;
    const name           = [];
    while (j < words.length && name.length < 2 && isName(words[j])) name.push(words[j++]);
    if (name.length) return titleCase(name.join(" "));
  }
  // tanpa kata depan: "pinjamkan budi 200rb", "nalangin andi 75rb"
  if (mode === "to") {
    const at = words.findIndex((w) => /^(meminjamkan|minjamkan|pinjamkan|minjami|meminjami|pinjami|minjamin|talangi|menalangi|nalangi|talangin|nalangin|ngutangin|mengutangi|menghutangi|ngutangi|lend|lent|loaned)$/.test(w));
    if (at >= 0) {
      let j = at + 1;
      while (j < words.length && TITLES.has(words[j])) j++;
      const name           = [];
      while (j < words.length && name.length < 2 && isName(words[j])) name.push(words[j++]);
      if (name.length) return titleCase(name.join(" "));
    }
  }
  return null;
}

// ---------------------------------------------------------------- deskripsi
const FILLER = /\b(tadi|barusan|baru saja|baru aja|hari ini|kemarin lusa|kemarin|sekarang|saya|aku|gue|gw|sebesar|sejumlah|sebanyak|sudah|udah|telah|pagi|siang|sore|malam|subuh|yesterday|today|just|earlier|now|i|my|spent|morning|afternoon|evening|tonight|this|day before yesterday|ago)\b/gi;

function buildDescription(clause        , amountSpan                  , accounts                )         {
  let t = clause.slice(0, amountSpan[0]) + " " + clause.slice(amountSpan[1]);
  t = t.replace(/\btanggal\s+\d{1,2}\b/gi, " ").replace(/\b\d{1,2}\s+hari\s+(?:yang\s+)?lalu\b/gi, " ");
  t = t.replace(/\b(?:on\s+)?the\s+\d{1,2}(?:st|nd|rd|th)\b/gi, " ").replace(/\b\d{1,2}\s+days?\s+ago\b/gi, " ");
  t = t.replace(/\b(rp\.?|idr)\b/gi, " ");
  // buang "pakai cash", "dari Mandiri", "ke rekening BCA" hanya bila itu rekening yang dikenal
  for (const acc of accounts) {
    const key = acc.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    t = t.replace(new RegExp(`\\b(?:pakai|pake|via|dari|lewat|menggunakan|dengan|ke|using|with|from|to|by|into)\\s+(?:my\\s+|the\\s+)?(?:rekening\\s+|akun\\s+|bank\\s+|account\\s+)?${key}(?:nya)?\\b`, "gi"), " ");
  }
  t = t.replace(/\b(?:pakai|pake|via|dari|lewat|menggunakan|dengan|using|with|from|in|by)\s+(?:uang\s+)?(?:tunai|cash)\b/gi, " ");
  t = t.replace(FILLER, " ").replace(/\s+/g, " ").replace(/^[\s,.;:-]+|[\s,.;:-]+$/g, "");
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : "";
}

// ---------------------------------------------------------------- utama
/** Keterangan dari klausa rujukan: buang kata penunjuk nominal. */
function buildRefDescription(ref        )         {
  const t = ref.replace(/\b(sejumlah|sebesar|senilai|sebanyak)\s+(tersebut|itu|tadi)\b|\bnominal (yang )?sama\b|\bsegitu\b/gi, " ").replace(/\s+/g, " ").trim();
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : "";
}

function parseTransactions(text        , ctx              )               {
  const now = ctx.now ?? new Date();
  const items               = [];
  let previousHint                  = null;
  text = text.replace(/\b(trf|tranfer|transver|trnsfr)\b/gi, "transfer"); // singkatan umum
  const refs           = [];
  const clauses = splitInput(text, refs);

  for (const clause of clauses) {
    const amb              = [];
    const amounts = findAmounts(clause);
    if (!amounts.length) continue;
    const amt = amounts[0];
    const lower = clause.toLowerCase();

    const own = readDateHint(lower);
    const hint           = (own.dayOffset === null && own.dayOfMonth === null && previousHint)
      ? { ...own, dayOffset: previousHint.dayOffset, dayOfMonth: previousHint.dayOfMonth, time: own.time ?? previousHint.time }
      : own;
    previousHint = hint;
    const occurredAt = resolveDate(hint, now);

    const mentions = findAccountMentions(lower, ctx.accounts);
    const fromM = mentions.find((m) => m.prep === "from");
    const toM = mentions.find((m) => m.prep === "to");
    const cashAcc = ctx.accounts.find((a) => a.type === "cash") ?? null;

    let kind            = "expense";
    let person                = null;
    let accountId                = null;
    let toAccountId                = null;

    const incomeIdx = lower.search(INCOME_RE);
    const expenseIdx = lower.search(EXPENSE_RE);

    const loanOut = OUT_VERB_RE.test(lower) && LOAN_WORD_RE.test(lower) && !toM && /\b(ke|kepada)\s+(?!rekening\b)[\p{L}]/u.test(lower) && extractPerson(clause, ctx.accounts, "to") !== null;
    if (LEND_RE.test(lower) || loanOut) {
      kind = "debt_receivable";
      person = extractPerson(clause, ctx.accounts, "to");
      accountId = (fromM ?? mentions[0])?.account.id ?? null;
    } else if (COLLECT_RE.test(lower) || ((COLLECT_SUBJECT_RE.test(lower) || COLLECT_SUBJECT_EN_RE.test(lower)) && !/\b(saya|aku|gue|gw|i)\s+(?:sudah\s+|already\s+)?(?:bayar|membayar|melunasi|paid|repaid)/.test(lower))) {
      kind = "debt_collect";
      person = extractPerson(clause, ctx.accounts, "subject") ?? extractPerson(clause, ctx.accounts, "from");
      accountId = (toM ?? mentions[0])?.account.id ?? null;
    } else if (REPAY_RE.test(lower)) {
      kind = "debt_repay";
      person = extractPerson(clause, ctx.accounts, "to");
      accountId = (fromM ?? mentions[0])?.account.id ?? null;
    } else if (BORROW_RE.test(lower)) {
      kind = "debt_payable";
      person = extractPerson(clause, ctx.accounts, "from") ?? extractPerson(clause, ctx.accounts, "to");
      accountId = (toM ?? mentions[0])?.account.id ?? null;
    } else if (/\b(?:dari|from)\s+.+?\s+(?:ke|to)\s+.+/.test(lower) && /\b(transfer|tf|pindah|pindahin|pindahkan|memindahkan|mindahin|kirim)\b/.test(lower) && findAccountMentions(lower, ctx.accounts).length > 0) {
      kind = "transfer";
      const seg = lower.match(/\b(?:dari|from)\s+(.+?)\s+(?:ke|to)\s+(.+)$/) ;
      const fm = findAccountMentions(seg[1], ctx.accounts)[0];
      const tm = findAccountMentions(seg[2], ctx.accounts)[0];
      if (fm?.alts) amb.push({ field: "accountId", reason: "multiple", candidates: [fm.account.id, ...fm.alts.map((a) => a.id)] });
      else accountId = fm?.account.id ?? null;
      if (tm?.alts) amb.push({ field: "toAccountId", reason: "multiple", candidates: [tm.account.id, ...tm.alts.map((a) => a.id)] });
      else toAccountId = tm?.account.id ?? null;
    } else if (!SPEND_WORD_RE.test(lower) && (() => {
      const sg = lower.match(/(?:\b(?:dari|from)\s+)?(\S.*?)\s+(?:ke|to)\s+(.+)$/);
      if (!sg) return false;
      const a = findAccountMentions(sg[1], ctx.accounts)[0], b = findAccountMentions(sg[2], ctx.accounts)[0];
      return !!a && !!b && a.account.id !== b.account.id;
    })()) {
      // "dari BCA ke Dana 100rb" / "BCA ke Dana 100rb": dua rekening milik sendiri = transfer, walau tanpa kata "transfer"
      kind = "transfer";
      const sg = lower.match(/(?:\b(?:dari|from)\s+)?(\S.*?)\s+(?:ke|to)\s+(.+)$/) ;
      const fm = findAccountMentions(sg[1], ctx.accounts)[0];
      const tm = findAccountMentions(sg[2], ctx.accounts)[0];
      if (fm?.alts) amb.push({ field: "accountId", reason: "multiple", candidates: [fm.account.id, ...fm.alts.map((a) => a.id)] });
      else accountId = fm?.account.id ?? null;
      if (tm?.alts) amb.push({ field: "toAccountId", reason: "multiple", candidates: [tm.account.id, ...tm.alts.map((a) => a.id)] });
      else toAccountId = tm?.account.id ?? null;
    } else if (TRANSFER_RE.test(lower) && /\b(transfer|transferred|tf|pindah|top ?up|topup|isi saldo|tarik|ambil tunai|ambil uang|setor|send|sent|move|moved|withdraw|withdrew|deposit|deposited)\b/.test(lower) && mentions.length > 0) {
      kind = "transfer";
      if (/\btarik tunai\b|\btarik\b|\bambil (?:tunai|uang)\b|\bwithdr(?:aw|ew)\b/.test(lower)) {
        toAccountId = cashAcc?.id ?? null;
        accountId = (mentions.find((m) => m.account.id !== cashAcc?.id) ?? fromM)?.account.id ?? null;
      } else if (/\bsetor tunai\b|\bsetor\b|\bdeposit(?:ed)?\b/.test(lower)) {
        accountId = cashAcc?.id ?? null;
        toAccountId = (mentions.find((m) => m.account.id !== cashAcc?.id) ?? toM)?.account.id ?? null;
      } else if (/\b(top ?up|topup|isi saldo)\b/.test(lower)) {
        toAccountId = (toM ?? mentions.find((m) => m.prep !== "from") ?? mentions[0])?.account.id ?? null;
        accountId = (fromM ?? mentions.find((m) => m.account.id !== toAccountId))?.account.id ?? null;
        if (accountId === toAccountId) accountId = null;
      } else {
        if (mentions.length === 1 && fromM) { accountId = fromM.account.id; toAccountId = null; }
        else {
          toAccountId = (toM ?? (mentions.length > 1 ? mentions[mentions.length - 1] : mentions[0]))?.account.id ?? null;
          accountId = (fromM ?? mentions.find((m) => m.account.id !== toAccountId))?.account.id ?? null;
          if (accountId === toAccountId) accountId = null;
        }
      }
    } else if (incomeIdx >= 0 && (expenseIdx < 0 || incomeIdx < expenseIdx)) {
      kind = "income";
      accountId = (toM ?? fromM ?? mentions[0])?.account.id ?? null;
    } else {
      kind = "expense";
      const m0 = fromM ?? mentions[0];
      if (m0?.alts) amb.push({ field: "accountId", reason: "multiple", candidates: [m0.account.id, ...m0.alts.map((a) => a.id)] });
      else accountId = m0?.account.id ?? null;
      // "kirim/transfer ke <orang>" tanpa kata pinjaman dan tanpa rekening tujuan: pengeluaran biasa atau pinjaman?
      if (OUT_VERB_RE.test(lower) && mentions.length === 0 && extractPerson(clause, ctx.accounts, "to") !== null) {
        person = extractPerson(clause, ctx.accounts, "to");
        amb.push({ field: "kind", reason: "personOrLoan" });
      }
    }

    // transfer: dua sisi harus jelas
    if (kind === "transfer") {
      if (accountId && accountId === toAccountId) { toAccountId = null; amb.push({ field: "toAccountId", reason: "same" }); }
      if (!accountId && !amb.some((a) => a.field === "accountId")) amb.push({ field: "accountId", reason: "unmatched" });
      if (!toAccountId && !amb.some((a) => a.field === "toAccountId")) amb.push({ field: "toAccountId", reason: "unmatched" });
    }

    let description = buildDescription(clause, [amt.start, amt.end], ctx.accounts);
    if (kind === "debt_payable" || kind === "debt_receivable" || kind === "debt_repay" || kind === "debt_collect") {
      // catatan = kalimat setelah "untuk/buat/karena" persis seperti diketik ("untuk coaching" -> "Coaching")
      const why = clause.slice(amt.end).match(/\b(?:untuk|buat|karena|for|because)\s+(.+)$/i)?.[1]?.trim() ?? "";
      description = why ? why.charAt(0).toUpperCase() + why.slice(1) : "";
    }
    const catKind = kind === "income" ? "income" : kind === "expense" ? "expense" : null;
    const categoryName = catKind ? (userCategoryMatch(lower, catKind, ctx.categories) ?? suggestCategoryName(clause, catKind)) : null;
    if (kind === "transfer") {
      const why = clause.slice(amt.end).match(/\b(?:untuk|buat|karena|for|because)\s+(.+)$/i)?.[1]?.trim() ?? "";
      description = why ? why.charAt(0).toUpperCase() + why.slice(1) : "";
    }
    if (kind === "transfer" && !description) description = ctx.locale === "en" ? "Transfer between accounts" : "Transfer antar rekening";

    // biaya admin langsung setelah transfer: dibebankan ke rekening sumber transfer itu
    const prev = items[items.length - 1];
    if (kind === "expense" && !accountId && prev?.kind === "transfer" && /\b(admin|biaya transfer|fee)\b/.test(lower)) accountId = prev.accountId;

    items.push({
      kind, amount: amt.value, description, categoryName, accountId, toAccountId, person, occurredAt, sourceText: clause,
      ...(amb.length ? { ambiguities: amb } : {}),
    });
  }

  // "uang masuk ke rekening BCA sejumlah tersebut": sisi penerima transfer yang sama (bukan pemasukan baru); tanpa transfer = pemasukan
  for (const ref of refs) {
    const m = findAccountMentions(ref.toLowerCase(), ctx.accounts)[0];
    if (!m || m.alts) continue;
    const transfer = [...items].reverse().find((i) => i.kind === "transfer");
    if (transfer) {
      if (!transfer.toAccountId) { transfer.toAccountId = m.account.id; transfer.ambiguities = transfer.ambiguities?.filter((a) => a.field !== "toAccountId"); }
      else if (transfer.toAccountId !== m.account.id) (transfer.ambiguities ??= []).push({ field: "toAccountId", reason: "conflict", candidates: [transfer.toAccountId, m.account.id] });
    } else {
      const last = items[items.length - 1];
      if (last) items.push({ ...last, kind: "income", accountId: m.account.id, toAccountId: null, person: null, description: buildRefDescription(ref), categoryName: suggestCategoryName(ref, "income"), sourceText: ref, ambiguities: undefined });
    }
  }
  return items;
}

Object.assign(SFT, { suggestCategoryName, splitInput, splitClauses, parseTransactions });
})();
// src/lib/nlp/receipt.ts
(() => {

/** Mengubah teks hasil OCR struk/nota/bukti transfer menjadi data terstruktur (perkiraan terbaik; selalu diedit pengguna). */

                                                                         
                                
                          
                    
                       
                       
                                                                                      
                              
                           
                                                                                                                                         
                                                         
 

const MONTHS                         = {
  jan: 0, januari: 0, feb: 1, februari: 1, mar: 2, maret: 2, apr: 3, april: 3, mei: 4, may: 4, jun: 5, juni: 5, jul: 6, juli: 6,
  agu: 7, agt: 7, agustus: 7, aug: 7, sep: 8, sept: 8, september: 8, okt: 9, oktober: 9, oct: 9, nov: 10, november: 10, des: 11, desember: 11, dec: 11,
};

/** "Rp 1.250.000", "1.250.000,00", "125,000" -> angka. */
function parseMoney(raw        )                {
  let s = raw.replace(/rp\.?|idr/gi, "").replace(/[^\d.,]/g, "");
  if (!s) return null;
  // desimal ",00" / ".00" di akhir dibuang
  s = s.replace(/[.,]\d{1,2}$/, (m) => (/^[.,]\d{2}$/.test(m) && /\d[.,]\d{3}[.,]\d{2}$/.test(s) ? "" : m));
  const digits = s.replace(/[.,]/g, "");
  const n = Number(digits);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function findDate(text        , now      )              {
  let m = text.match(/\b(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})\b/);
  if (m) {
    let [d, mo, y] = [Number(m[1]), Number(m[2]), Number(m[3])];
    if (y < 100) y += 2000;
    if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31) return withTime(new Date(y, mo - 1, d), text, now);
  }
  m = text.match(/\b(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})\b/);
  if (m) return withTime(new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])), text, now);
  m = text.toLowerCase().match(/\b(\d{1,2})\s+(jan(?:uari)?|feb(?:ruari)?|mar(?:et)?|apr(?:il)?|mei|may|jun[i]?|jul[i]?|agu(?:stus)?|agt|aug|sep(?:t(?:ember)?)?|okt(?:ober)?|oct|nov(?:ember)?|des(?:ember)?|dec)[a-z]*\.?\s*['’`´]?\s*(\d{2,4})\b/); // "3 Dec 2026", "3 Dec'26"
  if (m) {
    let y = Number(m[3]);
    if (y < 100) y += 2000;
    return withTime(new Date(y, MONTHS[m[2]] ?? MONTHS[m[2].slice(0, 3)], Number(m[1])), text, now);
  }
  return null;
}

function withTime(d      , text        , now      )       {
  const t = text.match(/\b([01]?\d|2[0-3])[:.]([0-5]\d)(?::[0-5]\d)?\b(?!\s*(?:\/|-)\d)/);
  if (t) d.setHours(Number(t[1]), Number(t[2]), 0, 0);
  else d.setHours(12, 0, 0, 0);
  return d.getTime() > now.getTime() ? now : d;
}

const NON_ITEM_RE = /\b(no\.?|tanggal|tgl|date|cashier|receipt|invoice|phone|address|kasir|struk|nota|telp|npwp|alamat|jl\.?|debit|kredit|credit|qris|gopay|ovo|dana|shopeepay|linkaja|visa|mastercard|flazz|tapcash|brizzi)\b/i;
const TOTAL_RE = /\b(grand\s*total|total\s*bayar|total\s*belanja|total\s*pembayaran|total\s*tagihan|jumlah\s*bayar|jumlah\s*total|total\s*due|amount\s*due|balance\s*due|total|jumlah|tagihan|amount|nominal|bayar)\b/i;
const NOT_TOTAL_RE = /\b(sub\s*total|subtotal|kembali|kembalian|change|tunai|cash|diskon|discount|ppn|pajak|tax|service|hemat|saving|potongan|dpp|purchase|vat)\b/i;

const CATEGORY_HINTS                     = [
  ["Makanan & Minuman", /\b(resto|restoran|cafe|kafe|coffee|kopi|bakery|warung|bakso|ayam|mie|nasi|pizza|burger|kfc|mcd|starbucks|food|kitchen|dapur|geprek|sate|boba|tea|teh)\b/i],
  ["Transportasi", /\b(spbu|pertamina|shell|bp\s|bensin|pertalite|pertamax|parkir|tol|grab|gojek|ojek|kereta|tiket)\b/i],
  ["Kebutuhan Rumah", /\b(alfamart|indomaret|supermarket|hypermart|superindo|giant|lotte mart|farmers|transmart|minimarket|swalayan)\b/i],
  ["Kesehatan", /\b(apotek|farmasi|kimia farma|guardian|klinik|rumah sakit|dokter|k24)\b/i],
  ["Tagihan", /\b(pln|listrik|pdam|indihome|telkom|pulsa|bpjs|token|tagihan)\b/i],
  ["Belanja", /\b(mall|fashion|uniqlo|h&m|zara|shop|store|toko|tokopedia|shopee)\b/i],
  ["Hiburan", /\b(cinema|bioskop|xxi|cgv|game|karaoke)\b/i],
  ["Pendidikan", /\b(gramedia|sekolah|kursus|buku|university|universitas)\b/i],
];


/** Koreksi salah baca OCR pada token angka: "l28.9OO" -> "128.900". Hanya token yang sebagian besar angka dan sudah memuat >= 2 digit asli. */
const OCR_DIGIT                         = { O: "0", o: "0", l: "1", I: "1", "|": "1", S: "5", s: "5", B: "8", Z: "2" };
function fixOcrNumbers(line        )         {
  return line.replace(/\S+/g, (tok) => {
    const core = tok.replace(/^[^\w|]+|[^\w|]+$/g, "");
    if (core.length < 3 || !/^[\dOolIS|sBZ.,]+$/.test(core)) return tok;
    const realDigits = (core.match(/\d/g) ?? []).length;
    if (realDigits < 2) return tok;
    const fixed = core.replace(/[OolIS|sBZ]/g, (c) => OCR_DIGIT[c]);
    return /^\d[\d.,]*\d$/.test(fixed) ? tok.replace(core, fixed) : tok;
  });
}

/** Tesseract sering menulis "174. 500" (spasi setelah pemisah ribuan) dan salah membaca awalan "IDR" ("1DRG4.000", "10RE4,000", "1064,000"). */
const DIGITLIKE                         = { G: "6", g: "6", S: "5", s: "5", B: "8", b: "8" };
function normSeparators(line        )         {
  return line
    .replace(/\b[1Il|][DdOoNn0][RrBbFfEeKk]([A-Za-z]?)(?=\d{0,2}\d?[.,]\s?\d{3}\b)/g, (_m, l        ) => DIGITLIKE[l] ?? "")
    .replace(/\b[1Il][0Oo](?=\d{2,3}[.,]\s?\d{3}\b)/g, "")
    .replace(/(\d)\s?([.,])\s+(?=\d{3}(?!\d))/g, "$1$2");
}

/** Angka uang pada satu baris (setelah koreksi OCR). */
function moneyTokens(line        )           {
  return (fixOcrNumbers(line).match(/(?:rp\.?\s*)?\d[\d.,]*/gi) ?? []).map(parseMoney).filter((n)              => !!n);
}

/** Kata kunci OCR sering salah huruf/angka ("T0TAL", "TOTA1"): samakan sebelum dicocokkan. */
const kwNorm = (line        ) => line.toLowerCase().replace(/(?<=[a-z])[01245]|[01245](?=[a-z])/g, (c) => ({ "0": "o", "1": "l", "2": "z", "4": "a", "5": "s" }                          )[c]);

/** Beda tepat satu digit pada panjang yang sama (khas salah baca OCR: 128.900 vs 126.900). */
function oneDigitOff(a        , b        )          {
  const x = String(a), y = String(b);
  if (x.length !== y.length || a === b) return false;
  let d = 0;
  for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) d++;
  return d === 1;
}

function levenshtein(a        , b        )         {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...new Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
    dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return dp[a.length][b.length];
}

const BRANDS = ["Alfamart", "Alfamidi", "Indomaret", "Superindo", "Hypermart", "Giant", "Transmart", "Lotte Mart", "Carrefour", "Ranch Market", "Farmers Market",
  "FamilyMart", "Circle K", "Lawson", "Starbucks", "Kopi Kenangan", "Janji Jiwa", "Fore Coffee", "Tomoro Coffee", "McDonald's", "KFC", "Burger King", "Pizza Hut",
  "Domino's", "HokBen", "Yoshinoya", "Sushi Tei", "Solaria", "Es Teler 77", "Bakmi GM", "Gramedia", "Guardian", "Watsons", "Kimia Farma", "Apotek K24", "Century",
  "ACE Hardware", "Informa", "Miniso", "Uniqlo", "Matahari", "Pertamina", "Shell", "Tokopedia", "Shopee", "Blue Bird", "CGV", "Warung Makan", "Dunkin", "J.CO Donuts", "Chatime", "Boost Juice", "Breadtalk", "Krispy Kreme", "Cinnabon", "Excelso", "Pancious"];

/** Nama toko dari baris awal: perbaiki salah baca OCR dengan mencocokkan ke daftar jaringan toko yang umum. */
function matchBrand(lines          )                {
  for (const line of lines.slice(0, 6)) {
    const norm = line.toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (norm.length < 4) continue;
    for (const b of BRANDS) {
      const bn = b.toUpperCase().replace(/[^A-Z0-9]/g, "");
      if (norm.includes(bn)) return line.replace(/[^\p{L}0-9&'.\- ]/gu, "").trim();
      if (bn.length >= 5) {
        let sim = 0;
        for (const k of [bn.length - 1, bn.length, bn.length + 1]) sim = Math.max(sim, 1 - levenshtein(norm.slice(0, k), bn) / Math.max(k, bn.length));
        const sim2 = 1 - levenshtein(norm, bn) / Math.max(norm.length, bn.length);
        if (Math.max(sim, sim2) >= 0.72) return b;
      }
    }
  }
  // nama jaringan sering hanya tercetak di bagian bawah (situs, email): cari di seluruh teks, toleran satu salah huruf
  for (const line of lines) {
    const norm = line.toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (norm.length < 6) continue;
    for (const b of BRANDS) {
      const bn = b.toUpperCase().replace(/[^A-Z0-9]/g, "");
      if (bn.length < 6) continue;
      const tol = Math.floor(bn.length / 5);
      for (let i = 0; i + bn.length <= norm.length; i++) if (levenshtein(norm.slice(i, i + bn.length), bn) <= tol) return b;
    }
  }
  return null;
}

function parseReceiptText(text        , now       = new Date())                {
  text = text.split(/\r?\n/).map(normSeparators).join("\n");
  const lines = text.split(/\r?\n/).map((l) => fixOcrNumbers(l.trim())).filter(Boolean);
  const lower = text.toLowerCase();
  const isTransferProof = /\b(transfer berhasil|transfer successful|transaction successful|transfer receipt|reference no|beneficiary|transaksi berhasil|bukti transfer|berhasil transfer|bi-fast|bifast|no\.?\s*ref|nomor referensi|rekening tujuan|penerima)\b/i.test(text);

  // item: "NAMA  2 x 15.000  30.000" | "NAMA  30.000" | "2 NAMA 30.000"
  const items                = [];
  for (const line of lines) {
    if (TOTAL_RE.test(line) || NOT_TOTAL_RE.test(line) || NON_ITEM_RE.test(line)) continue;
    let m = line.match(/^(.+?)\s+(\d{1,3})\s*[xX@]\s*([\d.,]+)\s+([\d.,]+)$/);
    if (m) {
      const price = parseMoney(m[4]);
      if (price && /[a-z]{2,}/i.test(m[1])) items.push({ name: m[1].trim(), qty: Number(m[2]), price });
      continue;
    }
    m = line.match(/^(\d{1,3})\s*[xX]?\s+(.+?)\s+([\d.,]{4,})$/);
    if (m && /[a-z]{2,}/i.test(m[2])) {
      const price = parseMoney(m[3]);
      if (price) items.push({ name: m[2].trim(), qty: Number(m[1]), price });
      continue;
    }
    m = line.match(/^(.*[a-z]{2,}.*?)\s+(?:rp\.?\s*)?([\d]{1,3}(?:[.,]\d{3})+)$/i);
    if (m) {
      const price = parseMoney(m[2]);
      if (price) items.push({ name: m[1].trim(), qty: 1, price });
    }
  }

  // total: gabungkan beberapa sumber (kata kunci TOTAL, tunai − kembali, jumlah item) agar salah baca satu digit bisa dikoreksi
  const candidates                                       = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const k = kwNorm(line);
    if (!TOTAL_RE.test(k)) continue;
    let nums = moneyTokens(line).filter((n) => n >= 100);
    if (!nums.length) {
      // jumlah ada di baris berikutnya (kolom kanan terbaca terpisah)
      for (const next of lines.slice(i + 1, i + 3)) {
        if (/[a-z]{3,}/i.test(next.replace(/rp\.?|idr/gi, ""))) break;
        nums = moneyTokens(next).filter((n) => n >= 100);
        if (nums.length) break;
      }
    }
    if (!nums.length) continue;
    const strong = !NOT_TOTAL_RE.test(k) && /\b(grand\s*total|total|jumlah|tagihan|nominal|amount\s*due|balance\s*due)\b/i.test(k);
    candidates.push({ value: nums[nums.length - 1], strong });
  }
  const strongOnes = candidates.filter((c) => c.strong);
  let total                = null;
  if (strongOnes.length) total = Math.max(...strongOnes.map((c) => c.value));
  else if (candidates.length) total = Math.max(...candidates.map((c) => c.value));
  // baris pembayaran non-tunai (QRIS/debit/dll.) memuat jumlah yang sama dengan total; Subtotal sebagai cadangan
  const PAY_RE = /\b(qris|[o0]ris|qr|debit|kredit|credit|gopay|ovo|dana|shopeepay|linkaja|payment|visa|master|flazz|card|ewallet|bni|bca|bri|mandiri|cimb|permata|jenius)\b/i;
  const payAmts           = [];
  const subAmts           = [];
  for (const line of lines) {
    const k = kwNorm(line);
    const nums = moneyTokens(line).filter((n) => n >= 100);
    if (!nums.length) continue;
    if (/\b(sub\s*total|subtotal)\b/i.test(k)) subAmts.push(nums[nums.length - 1]);
    else if (PAY_RE.test(line) && !/\b(approval|ref|trace|batch|mid|tid)\b/i.test(k)) payAmts.push(nums[nums.length - 1]);
  }
  // pilih jumlah yang didukung paling banyak sumber; angka terpotong ("4.000") ikut mendukung angka penuh ("64.000")
  const anchorList = [...payAmts, ...subAmts];
  const support = (a        ) => anchorList.filter((b) => b === a || String(a).endsWith(String(b))).length;
  const anchor = anchorList.length ? [...anchorList].sort((a, b) => support(b) - support(a) || b - a)[0] : null;
  // total terbaca terpotong ("500" dari "174.500") atau tak ada: pakai jumlah di baris pembayaran/subtotal bila akhirannya cocok
  if (total === null && anchor !== null) total = anchor;
  else if (total !== null && anchor !== null && anchor !== total && anchor > total && String(anchor).endsWith(String(total))) total = anchor;
  // satu digit di depan jumlah sering hilang pada baris berawalan mata uang ("IDR64,000" terbaca "IDR4,000"):
  // jumlah polos tanpa pemisah di baris item ("64000") yang berakhiran sama dan kelipatan 100 dipakai sebagai angka penuh
  if (total !== null) {
    const bare           = [];
    for (const line of lines) {
      if (TOTAL_RE.test(line) || NOT_TOTAL_RE.test(line) || PAY_RE.test(line) || NON_ITEM_RE.test(line) || /\d:\d|\d[-/]\d{1,2}[-/]\d/.test(line)) continue;
      if (!/[a-z]{3,}.*\s\d{4,7}$/i.test(line)) continue; // hanya baris item: ada nama, jumlah di ujung kanan
      for (const tok of line.match(/(?<![\d.,])\d{4,7}(?![\d.,])/g) ?? []) {
        const v = Number(tok);
        if (v > total && v % 100 === 0 && String(v).endsWith(String(total)) && String(v).length - String(total).length === 1) bare.push(v);
      }
    }
    if (bare.length) total = Math.max(...bare);
  }
  const keywordTotal = total;
  let corrected = false;

  const lastMoney = (re        ) => {
    for (const line of lines) if (re.test(kwNorm(line))) { const n = moneyTokens(line).filter((x) => x >= 100); if (n.length) return n[n.length - 1]; }
    return null;
  };
  const paid = lastMoney(/\b(tunai|cash)\b/i);
  const change = lastMoney(/\b(kembali|kembalian|change)\b/i);
  const derived = paid && change && paid > change ? paid - change : null;
  const itemsSum = items.length >= 2 ? items.reduce((sum, it) => sum + it.price, 0) : null;
  // angka yang sama muncul di dua baris (mis. TOTAL dan baris pembayaran QRIS/DEBIT) = sudah terkonfirmasi, jangan "dikoreksi"
  const corroborated = total !== null && lines.filter((l) => moneyTokens(l).includes(total )).length >= 2;
  if (total !== null) {
    if (!corroborated) {
      // sumber independen yang sepakat mengalahkan satu pembacaan; selisih satu digit dianggap salah baca OCR
      const alt = [derived, itemsSum].filter((v)              => !!v && v !== total);
      if (derived && itemsSum && derived === itemsSum && derived !== total) { total = derived; corrected = true; }
      else if (alt.some((v) => oneDigitOff(total , v))) { total = alt.find((v) => oneDigitOff(total , v)) ; corrected = true; }
    }
  } else if (derived) total = derived;
  else if (itemsSum) total = itemsSum;
  if (total === null) {
    const all = (fixOcrNumbers(text).match(/(?:rp\.?\s*)?\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{2})?|\brp\.?\s*\d+/gi) ?? []).map(parseMoney).filter((n)              => !!n);
    if (all.length) total = Math.max(...all);
  }

  // toko: baris pertama yang berisi huruf & bukan tanggal/alamat/telepon
  let merchant                = matchBrand(lines);
  for (const line of merchant ? [] : lines.slice(0, 6)) {
    if (/\d{2}[\/\-.]\d{2}/.test(line) || /\b(jl\.?|jalan|telp|tel\.?|npwp|www|http)\b/i.test(line)) continue;
    const letters = (line.match(/\p{L}/gu) ?? []).length;
    if (letters >= 4 && letters / line.length > 0.5) { merchant = line.replace(/[^\p{L}0-9&'.\- ]/gu, "").trim(); break; }
  }

  let paymentMethod                                 = null;
  if (isTransferProof) paymentMethod = "transfer";
  else if (/\bqris\b/i.test(lower)) paymentMethod = "qris";
  else if (/\b(gopay|ovo|dana|shopeepay|linkaja)\b/i.test(lower)) paymentMethod = "ewallet";
  else if (/\b(kartu kredit|credit|visa|mastercard)\b/i.test(lower)) paymentMethod = "credit";
  else if (/\b(debit|bca card|mandiri debit)\b/i.test(lower)) paymentMethod = "debit";
  else if (/\b(tunai|cash)\b/i.test(lower)) paymentMethod = "cash";

  const hint = `${merchant ?? ""} ${items.map((i) => i.name).join(" ")} ${lower}`;
  const categoryName = CATEGORY_HINTS.find(([, re]) => re.test(hint))?.[0] ?? null;

  // yakin = ada sumber independen yang cocok; total yang hanya "diturunkan" dari jumlah item bukan bukti (melingkar)
  const agree = (v               ) => v !== null && (v === derived || v === itemsSum);
  const totalCheck                              =
    total === null ? "none"
    : keywordTotal !== null ? (corrected || corroborated || (anchor !== null && total === anchor && support(anchor) >= 2) || agree(keywordTotal) ? "verified" : strongOnes.length ? "keyword" : "guess")
    : derived && total === derived ? (itemsSum === derived ? "verified" : "keyword")
    : "guess";
  return { merchant: merchant || null, date: findDate(text, now), total, items: items.slice(0, 40), paymentMethod, categoryName, isTransferProof, totalCheck };
}

Object.assign(SFT, { parseMoney, fixOcrNumbers, normSeparators, parseReceiptText });
})();
// src/lib/nlp/ai-map.ts
(() => {

                                                                   
                                               

const KINDS              = ["expense", "income", "transfer", "debt_payable", "debt_receivable", "debt_repay", "debt_collect"];
const findAcc = (accounts                , name         ) =>
  name ? accounts.find((a) => a.name.toLowerCase() === name.toLowerCase())?.id ?? null : null;

/** Mengubah JSON dari AI menjadi ParsedItem; menolak nilai yang tidak valid (tidak mengarang nominal). */
function fromAiItems(raw           , accounts                , now = new Date())               {
  const out               = [];
  for (const r of raw                             ) {
    const kind = r.kind             ;
    const amount = Number(r.amount);
    if (!KINDS.includes(kind) || !Number.isFinite(amount) || amount <= 0) continue;
    let when = new Date(now);
    const d = typeof r.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(r.date) ? r.date : null;
    if (d) {
      const [y, m, day] = d.split("-").map(Number);
      const [hh, mm] = typeof r.time === "string" && /^\d{2}:\d{2}$/.test(r.time) ? r.time.split(":").map(Number) : [12, 0];
      when = new Date(y, m - 1, day, hh, mm);
      if (when.getTime() > now.getTime()) when = now;
    }
    out.push({
      kind, amount: Math.round(amount),
      description: String(r.description ?? "").slice(0, 200),
      categoryName: (kind === "expense" || kind === "income") && r.categoryName ? String(r.categoryName) : null,
      accountId: findAcc(accounts, r.accountName          ),
      toAccountId: findAcc(accounts, r.toAccountName          ),
      person: r.person ? String(r.person).slice(0, 80) : null,
      occurredAt: when,
      sourceText: "",
    });
  }
  return out;
}

function fromAiReceipt(r                         , now = new Date())                {
  const total = Number(r.total);
  let date              = null;
  if (typeof r.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(r.date)) {
    const [y, m, d] = r.date.split("-").map(Number);
    const [hh, mm] = typeof r.time === "string" && /^\d{2}:\d{2}$/.test(r.time) ? r.time.split(":").map(Number) : [12, 0];
    date = new Date(y, m - 1, d, hh, mm);
    if (date.getTime() > now.getTime()) date = now;
  }
  const pm = String(r.paymentMethod ?? "");
  return {
    merchant: r.merchant ? String(r.merchant).slice(0, 120) : null,
    date,
    total: Number.isFinite(total) && total > 0 ? Math.round(total) : null,
    items: Array.isArray(r.items)
      ? (r.items                             ).map((i) => ({ name: String(i.name ?? "").slice(0, 80), qty: Number(i.qty) || 1, price: Math.round(Number(i.price) || 0) })).filter((i) => i.name && i.price > 0).slice(0, 40)
      : [],
    paymentMethod: (["cash", "debit", "credit", "qris", "ewallet", "transfer"]         ).find((x) => x === pm) ?? null,
    categoryName: r.categoryName ? String(r.categoryName) : null,
    isTransferProof: r.isTransferProof === true,
  };
}

Object.assign(SFT, { fromAiItems, fromAiReceipt });
})();
// src/lib/category-keys.ts
(() => {

/** Nama kanonik (Indonesia) yang dikeluarkan parser -> kunci kategori bawaan, agar cocok di bahasa apa pun. */
const CANON_KEY                         = {
  "expense|makanan & minuman": "expense.food", "expense|transportasi": "expense.transport", "expense|belanja": "expense.shopping",
  "expense|tagihan": "expense.bills", "expense|kesehatan": "expense.health", "expense|hiburan": "expense.entertainment",
  "expense|pendidikan": "expense.education", "expense|kebutuhan rumah": "expense.household", "expense|cicilan": "expense.installment",
  "expense|investasi": "expense.investment", "expense|liburan": "expense.travel", "expense|biaya admin": "expense.admin_fee",
  "expense|lainnya": "expense.other", "income|gaji": "income.salary", "income|bonus": "income.bonus", "income|freelance": "income.freelance",
  "income|bisnis": "income.business", "income|investasi": "income.investment", "income|hadiah": "income.gift", "income|penghasilan lainnya": "income.other",
};


/** Cari id kategori dari nama kanonik (Indonesia): lewat kunci bawaan dulu (tahan ganti bahasa), lalu nama persis. */
function findCategoryId(cats                                                                           , canonName               , kind                      )         {
  if (!canonName) return "";
  const lower = canonName.toLowerCase();
  const key = CANON_KEY[`${kind}|${lower}`];
  return (
    (key ? cats.find((c) => c.kind === kind && c.default_key === key) : undefined) ??
    cats.find((c) => c.kind === kind && c.name.toLowerCase() === lower)
  )?.id ?? "";
}

/** Subkategori (satu tingkat): urutkan induk lalu anak-anaknya; label "Induk › Anak" untuk pilihan. */
function sortWithChildren                                                     (cats     )      {
  const ids = new Set(cats.map((c) => c.id));
  const top = cats.filter((c) => !c.parent_id || !ids.has(c.parent_id));
  return top.flatMap((p) => [p, ...cats.filter((c) => c.parent_id === p.id)]);
}
function categoryLabel(c                                             , all                                )         {
  const p = c.parent_id ? all.find((x) => x.id === c.parent_id) : null;
  return p ? `${p.name} › ${c.name}` : c.name;
}

Object.assign(SFT, { CANON_KEY, findCategoryId, sortWithChildren, categoryLabel });
})();
// src/lib/investment-import.ts
(() => {

/** Parser CSV transaksi investasi (tanpa dependensi). Kolom dikenali dari judul (Indonesia/Inggris): tanggal, jenis, nama, unit, harga, biaya, kode. */
                                                                                                                                                                           
                                                                                                

const HEAD                           = {
  date: ["date", "tanggal", "tgl"],
  type: ["type", "jenis", "tipe", "transaksi", "action", "side"],
  name: ["name", "nama", "asset", "aset", "produk", "product", "fund", "instrument"],
  symbol: ["symbol", "kode", "ticker"],
  units: ["units", "unit", "quantity", "qty", "jumlah unit", "lot"],
  price: ["price", "harga", "nav"],
  amount: ["amount", "total", "nominal", "value", "nilai"],
  fee: ["fee", "biaya", "komisi", "commission"],
};

/** Angka format Indonesia (1.234,56) maupun Inggris (1,234.56); pemisah terakhir dianggap desimal bila diikuti 1–2 digit (atau selalu bila hanya ada satu jenis dan bukan ribuan). */
function parseNumber(raw        )                {
  let s = raw.replace(/[^\d.,-]/g, "");
  if (!s || s === "-") return null;
  const lastDot = s.lastIndexOf("."), lastComma = s.lastIndexOf(",");
  if (lastDot >= 0 && lastComma >= 0) {
    const dec = lastDot > lastComma ? "." : ",";
    s = s.replace(dec === "." ? /,/g : /\./g, "").replace(dec, ".");
  } else if (lastDot >= 0 || lastComma >= 0) {
    const sep = lastDot >= 0 ? "." : ",";
    const parts = s.split(sep);
    const thousands = parts.length > 2 || (parts.length === 2 && parts[1].length === 3 && parts[0].length <= 3 && parts[0] !== "0");
    s = thousands ? parts.join("") : parts.join(".");
  }
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

function parseDate(raw        )                {
  const s = raw.trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  let y        , mo        , d        ;
  if (m) { y = +m[1]; mo = +m[2]; d = +m[3]; }
  else if ((m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/))) { d = +m[1]; mo = +m[2]; y = +m[3]; }
  else return null;
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  const iso = `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  return new Date(iso + "T00:00:00Z").toISOString().slice(0, 10) === iso ? iso : null;
}

function parseType(raw        )                           {
  const s = raw.trim().toLowerCase();
  if (/^(buy|beli|pembelian|subscription|subscribe|b)$/.test(s)) return "buy";
  if (/^(sell|jual|penjualan|redemption|redeem|s)$/.test(s)) return "sell";
  if (/^(dividend|dividen|bunga|interest|div)$/.test(s)) return "dividend";
  return null;
}

function splitLine(line        , delim        )           {
  const out           = []; let cur = "", q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) { if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c; }
    else if (c === '"') q = true;
    else if (c === delim) { out.push(cur); cur = ""; }
    else cur += c;
  }
  out.push(cur);
  return out.map((x) => x.trim());
}

function parseInvestmentCsv(text        )               {
  const lines = text.replace(/^﻿/, "").split(/\r?\n/).filter((l) => l.trim());
  const res               = { rows: [], errors: [] };
  if (lines.length < 2) { res.errors.push({ line: 1, message: "Berkas kosong atau tanpa baris data." }); return res; }
  const delim = [";", "\t", ","].map((d) => [d, lines[0].split(d).length]         ).sort((a, b) => b[1] - a[1])[0][0];
  const head = splitLine(lines[0], delim).map((h) => h.toLowerCase());
  const col = (k        ) => head.findIndex((h) => HEAD[k].includes(h));
  const idx = Object.fromEntries(Object.keys(HEAD).map((k) => [k, col(k)]))                          ;
  for (const k of ["date", "type", "name"]) if (idx[k] < 0) { res.errors.push({ line: 1, message: `Kolom "${HEAD[k][0]}" tidak ditemukan di baris judul.` }); return res; }
  for (let i = 1; i < lines.length; i++) {
    const c = splitLine(lines[i], delim);
    const get = (k        ) => (idx[k] >= 0 ? c[idx[k]] ?? "" : "");
    const date = parseDate(get("date")), type = parseType(get("type")), name = get("name");
    if (!date) { res.errors.push({ line: i + 1, message: "Tanggal tidak valid." }); continue; }
    if (!type) { res.errors.push({ line: i + 1, message: "Jenis harus beli/jual/dividen." }); continue; }
    if (!name) { res.errors.push({ line: i + 1, message: "Nama aset kosong." }); continue; }
    const units = parseNumber(get("units")) ?? undefined, price = parseNumber(get("price")) ?? undefined, amount = parseNumber(get("amount")) ?? undefined;
    if (type !== "dividend" && (!units || units <= 0)) { res.errors.push({ line: i + 1, message: "Jumlah unit wajib untuk beli/jual." }); continue; }
    if (type !== "dividend" && amount == null && price == null) { res.errors.push({ line: i + 1, message: "Isi harga atau total." }); continue; }
    if (type === "dividend" && (amount == null || amount <= 0)) { res.errors.push({ line: i + 1, message: "Nominal dividen wajib." }); continue; }
    res.rows.push({ date, type, name, symbol: get("symbol") || undefined, units, price, amount, fee: parseNumber(get("fee")) ?? 0 });
  }
  return res;
}

Object.assign(SFT, { parseNumber, parseDate, parseType, parseInvestmentCsv });
})();
// src/lib/import/statement.ts
(() => {
const { findCategoryId } = SFT;
/**
 * Pemroses mutasi rekening (CSV/XLSX yang sudah dijadikan tabel string).
 * Murni (tanpa I/O) agar mudah diuji. Format bank Indonesia sangat beragam, jadi pengguna selalu
 * memeriksa & dapat mengoreksi hasil sebelum disimpan.
 */

/* ------------------------------------------------------------------ CSV */

/** Memecah teks CSV; mendeteksi pemisah (`,` `;` tab) dan menangani tanda kutip. */
function parseCsv(text        )             {
  const src = text.replace(/^﻿/, "");
  const firstLines = src.split(/\r?\n/).slice(0, 10).join("\n");
  const count = (c        ) => (firstLines.match(new RegExp(c === "\t" ? "\t" : `\\${c}`, "g")) ?? []).length;
  const delim = [",", ";", "\t"].sort((a, b) => count(b) - count(a))[0];

  const rows             = [];
  let row           = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"') { if (src[i + 1] === '"') { cell += '"'; i++; } else quoted = false; }
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === delim) { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i++;
      row.push(cell); cell = "";
      if (row.some((c) => c.trim() !== "")) rows.push(row);
      row = [];
    } else cell += ch;
  }
  row.push(cell);
  if (row.some((c) => c.trim() !== "")) rows.push(row);
  return rows.map((r) => r.map((c) => c.trim()));
}

/* ------------------------------------------------------------------ tanggal */

const MONTHS                         = {
  jan: 1, januari: 1, january: 1, feb: 2, februari: 2, february: 2, mar: 3, maret: 3, march: 3, apr: 4, april: 4,
  mei: 5, may: 5, jun: 6, juni: 6, june: 6, jul: 7, juli: 7, july: 7, agu: 8, agt: 8, agustus: 8, aug: 8, august: 8,
  sep: 9, sept: 9, september: 9, okt: 10, oktober: 10, oct: 10, october: 10, nov: 11, november: 11, des: 12, desember: 12, dec: 12, december: 12,
};

const pad = (n        ) => String(n).padStart(2, "0");
function valid(y        , m        , d        )                {
  if (y < 1990 || y > 2100 || m < 1 || m > 12 || d < 1) return null;
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return d <= last ? `${y}-${pad(m)}-${pad(d)}` : null;
}

/** Mengembalikan "YYYY-MM-DD" atau null. `defaultYear` dipakai untuk format tanpa tahun (mis. "05/03"). */
function parseDate(input        , defaultYear         )                {
  const s = input.trim().replace(/[T\s]+\d{1,2}[:.]\d{2}([:.]\d{2})?(\s*(am|pm|wib|wita|wit))?.*$/i, "").trim();
  if (!s) return null;
  let m                         ;
  if ((m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/))) return valid(+m[1], +m[2], +m[3]);
  if ((m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/))) return valid(+m[3], +m[2], +m[1]);
  if ((m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2})$/))) return valid(2000 + +m[3], +m[2], +m[1]);
  if ((m = s.match(/^(\d{1,2})[-/ .]([A-Za-z]{3,9})[-/ .,]*(\d{4}|\d{2})?$/))) {
    const mo = MONTHS[m[2].toLowerCase()];
    if (!mo) return null;
    const y = m[3] ? (m[3].length === 2 ? 2000 + +m[3] : +m[3]) : defaultYear;
    return y ? valid(y, mo, +m[1]) : null;
  }
  if (defaultYear && (m = s.match(/^(\d{1,2})[/-](\d{1,2})$/))) return valid(defaultYear, +m[2], +m[1]);
  return null;
}

/* ------------------------------------------------------------------ nominal */

/**
 * Membaca nominal dari berbagai format: "1.250.000,50", "1,250,000.50", "Rp 1.250.000", "(1.250.000)",
 * "-1.250.000", "1.250.000 DB". Hasil bertanda: negatif bila minus / kurung / DB / DR. Null bila bukan angka.
 */
function parseMoney(input        )                {
  let s = input.trim();
  if (!s) return null;
  let negative = false;
  if (/^\(.*\)$/.test(s)) { negative = true; s = s.slice(1, -1); }
  if (/(\bDB\b|\bDR\b|\bD\b)\s*$/i.test(s)) negative = true;
  s = s.replace(/(\bCR\b|\bDB\b|\bDR\b|\bCD\b|\bD\b|\bK\b)\s*$/i, "");
  if (/^[-−–]/.test(s.trim()) || /[-−–]$/.test(s.trim())) negative = true;
  s = s.replace(/rp\.?/i, "").replace(/idr/i, "").replace(/[-−–\s]/g, "");
  if (!/^[\d.,]+$/.test(s) || !/\d/.test(s)) return null;

  const lastDot = s.lastIndexOf(".");
  const lastComma = s.lastIndexOf(",");
  let normalized        ;
  if (lastDot >= 0 && lastComma >= 0) {
    const dec = lastDot > lastComma ? "." : ",";
    const thou = dec === "." ? "," : ".";
    normalized = s.split(thou).join("").replace(dec, ".");
  } else if (lastDot >= 0 || lastComma >= 0) {
    const sep = lastDot >= 0 ? "." : ",";
    const parts = s.split(sep);
    const tail = parts[parts.length - 1];
    // beberapa pemisah, atau tepat 3 digit di belakang -> pemisah ribuan; selain itu desimal
    normalized = parts.length > 2 || tail.length === 3 ? parts.join("") : parts.join(".");
  } else normalized = s;
  const n = Number(normalized);
  if (!Number.isFinite(n)) return null;
  return negative ? -n : n;
}

/* ------------------------------------------------------------------ kolom */

                          
               
                      
                                       
                 
                                                                              
                                                          
                                                              
 

const HEAD = {
  date: /^(tanggal|tgl|date|tanggal transaksi|tgl transaksi|waktu|posting date)\b/i,
  description: /(keterangan|deskripsi|description|uraian|remark|berita|transaksi|narasi|detail|rincian)/i,
  debit: /^(debit|db|debet|uang keluar|pengeluaran|keluar|withdrawal|mutasi debit)\b/i,
  credit: /^(kredit|credit|cr|uang masuk|pemasukan|masuk|deposit|mutasi kredit)\b/i,
  amount: /^(nominal|jumlah|amount|mutasi|nilai|total)\b/i,
  type: /^(jenis|tipe|type|cr\/db|db\/cr|d\/k|k\/d|dc)\b/i,
  balance: /^(saldo|balance)\b/i,
};

function detectMapping(rows            )          {
  const empty          = { date: -1, description: -1, debit: -1, credit: -1, amount: -1, type: -1, headerRow: -1 };
  const limit = Math.min(rows.length, 25);
  for (let r = 0; r < limit; r++) {
    const cells = rows[r];
    const m = { ...empty, headerRow: r };
    cells.forEach((c, i) => {
      const t = c.trim();
      if (!t) return;
      if (m.date < 0 && HEAD.date.test(t)) m.date = i;
      else if (m.type < 0 && HEAD.type.test(t)) m.type = i;
      else if (m.debit < 0 && HEAD.debit.test(t)) m.debit = i;
      else if (m.credit < 0 && HEAD.credit.test(t)) m.credit = i;
      else if (m.amount < 0 && HEAD.amount.test(t) && !HEAD.balance.test(t)) m.amount = i;
      else if (m.description < 0 && HEAD.description.test(t)) m.description = i;
    });
    const hasMoney = m.debit >= 0 || m.credit >= 0 || m.amount >= 0;
    if (m.date >= 0 && hasMoney) {
      if (m.description < 0) m.description = cells.findIndex((_, i) => ![m.date, m.debit, m.credit, m.amount, m.type].includes(i) && !HEAD.balance.test(cells[i]));
      return m;
    }
  }
  // tanpa judul: tebak dari isi baris pertama yang berisi tanggal
  for (let r = 0; r < limit; r++) {
    const cells = rows[r];
    const di = cells.findIndex((c) => parseDate(c, 2000) !== null);
    if (di < 0) continue;
    const money = cells.map((c, i) => ({ i, v: i === di ? null : parseMoney(c) })).filter((x) => x.v !== null);
    if (!money.length) continue;
    const desc = cells.findIndex((c, i) => i !== di && !money.some((x) => x.i === i) && c.length > 2);
    return { ...empty, date: di, description: desc, amount: money[0].i, headerRow: -1 };
  }
  return empty;
}

/* ------------------------------------------------------------------ normalisasi */

                                
                                                                  
                                             
                      
                                                 
                             
 
/** `reason` adalah kunci pesan (im.skip.*) yang diterjemahkan di tampilan. */
                                                                                                    

const DEBIT_WORDS = /^(db|dr|d|debit|debet|keluar|out)$/i;
const CREDIT_WORDS = /^(cr|cd|k|kredit|credit|masuk|in)$/i;

function normalizeRows(rows            , map         , opts                           = {})                                                   {
  const out                  = [];
  const skipped               = [];
  const start = map.headerRow + 1;
  for (let r = start; r < rows.length; r++) {
    const c = rows[r];
    const raw = c.join(" | ").slice(0, 120);
    const line = r + 1;
    if (c.every((x) => !x.trim())) continue;
    const date = map.date >= 0 ? parseDate(c[map.date] ?? "", opts.defaultYear) : null;
    if (!date) { skipped.push({ line, reason: "im.skip.date", raw }); continue; }
    const description = (map.description >= 0 ? c[map.description] ?? "" : "").replace(/\s+/g, " ").trim();

    let signed                = null;
    const debit = map.debit >= 0 ? parseMoney(c[map.debit] ?? "") : null;
    const credit = map.credit >= 0 ? parseMoney(c[map.credit] ?? "") : null;
    if ((debit && debit !== 0) || (credit && credit !== 0)) {
      if (credit && Math.abs(credit) > 0 && (!debit || debit === 0)) signed = Math.abs(credit);
      else if (debit && Math.abs(debit) > 0 && (!credit || credit === 0)) signed = -Math.abs(debit);
      else signed = Math.abs(credit ?? 0) - Math.abs(debit ?? 0);
    } else if (map.amount >= 0) {
      const v = parseMoney(c[map.amount] ?? "");
      if (v !== null) {
        signed = v;
        const t = map.type >= 0 ? (c[map.type] ?? "").trim() : "";
        if (DEBIT_WORDS.test(t)) signed = -Math.abs(v);
        else if (CREDIT_WORDS.test(t)) signed = Math.abs(v);
      }
    }
    if (signed === null || signed === 0) { skipped.push({ line, reason: "im.skip.amount", raw }); continue; }
    out.push({ line, date, description, amount: Math.abs(signed), kind: signed > 0 ? "income" : "expense" });
  }
  return { rows: out, skipped };
}

/* ------------------------------------------------------------------ kategori otomatis */

const RULES                                                                      = [
  { kind: "income", category: "Gaji", pattern: /\b(gaji|salary|payroll)\b/i },
  { kind: "income", category: "Bonus", pattern: /\b(bonus|thr|insentif)\b/i },
  { kind: "income", category: "Investasi", pattern: /\b(dividen|bunga|interest|kupon)\b/i },
  { kind: "expense", category: "Makanan & Minuman", pattern: /(gofood|grabfood|shopeefood|kfc|mcd|mcdonald|starbucks|kopi|warung|resto|restoran|cafe|bakso|nasi|ayam|indomaret|alfamart|alfa mart|food|bakery|burger|pizza|restaurant|coffee|grocer|supermarket food|doordash|ubereats|uber eats)/i },
  { kind: "expense", category: "Transportasi", pattern: /(gojek|goride|gocar|grab(?!food)|maxim|bluebird|tol\b|e-?toll|etoll|parkir|bensin|pertamina|shell|spbu|kai\b|krl|transjakarta|mrt|lrt|tiket kereta|uber|lyft|fuel|parking|toll)/i },
  { kind: "expense", category: "Belanja", pattern: /(tokopedia|shopee|lazada|blibli|bukalapak|tiktok ?shop|zalora|supermarket|hypermart|transmart|superindo|giant|lotte|ikea|ace hardware|uniqlo|h&m|amazon|walmart|target)/i },
  { kind: "expense", category: "Tagihan", pattern: /(pln|listrik|token|pdam|telkom|indihome|firstmedia|biznet|telkomsel|xl\b|indosat|smartfren|pulsa|bpjs|asuransi|pajak|pbb|electricity|insurance|utility|utilities|internet|phone bill)/i },
  { kind: "expense", category: "Hiburan", pattern: /(netflix|spotify|youtube|disney|vidio|cgv|xxi|steam|playstation|bioskop|games?|cinema|hulu|movie)/i },
  { kind: "expense", category: "Kesehatan", pattern: /(apotek|apotik|kimia farma|guardian|klinik|rumah sakit|rs\b|dokter|halodoc|k24|pharmacy|hospital|clinic|doctor)/i },
  { kind: "expense", category: "Pendidikan", pattern: /(sekolah|kuliah|spp|ruangguru|udemy|coursera|buku|gramedia|tuition|school|bookstore)/i },
  { kind: "expense", category: "Cicilan", pattern: /(cicilan|angsuran|kredit motor|kredit mobil|adira|fif\b|kpr|leasing|mortgage|installment)/i },
  { kind: "expense", category: "Biaya Admin", pattern: /(biaya admin|admin fee|biaya adm|adm bulanan|biaya layanan|biaya transfer)/i },
  { kind: "expense", category: "Investasi", pattern: /(bibit|bareksa|ajaib|reksa ?dana|saham|stockbit|emas|pluang)/i },
];

/** Saran kategori dari kata kunci pada keterangan. Mengembalikan id kategori atau null (pengguna memilih sendiri). */
function suggestCategory(description        , kind                      , categories                                                                           )                {
  for (const r of RULES) {
    if (r.kind !== kind || !r.pattern.test(description)) continue;
    const id = findCategoryId(categories, r.category, kind);
    if (id) return id;
  }
  return null;
}

Object.assign(SFT, { parseCsv, parseDate, parseMoney, detectMapping, normalizeRows, suggestCategory });
})();
// src/lib/import/templates.ts
(() => {
const { parseDate, parseMoney } = SFT;

/**
 * Template format mutasi per bank / dompet digital. Setiap template mengubah tabel mentah dari berkas menjadi tabel baku
 * [Tanggal, Keterangan, Debit, Kredit] (baris judul di indeks 0, tanggal ISO, nominal positif) yang lalu diproses
 * seperti biasa oleh `detectMapping` + `normalizeRows`. Murni (tanpa I/O).
 *
 * Catatan: tata letak disusun dari format ekspor yang umum diketahui; bank dapat mengubah formatnya sewaktu-waktu.
 * Pengguna selalu memeriksa hasil sebelum disimpan, dan dapat memilih "Format umum" bila template tidak cocok.
 */

                                                                           

                                                                                                     

const TEMPLATES                 = [
  { id: "bca", name: "BCA (KlikBCA / myBCA)", group: "bank" },
  { id: "bni", name: "BNI (BNI Direct)", group: "bank" },
  { id: "mandiri", name: "Mandiri (Internet Banking / Cash Management)", group: "bank" },
  { id: "ewallet", name: "GoPay / OVO / DANA / ShopeePay", group: "ewallet" },
  { id: "generic", name: "generic", group: "generic" },
];

const CANON_HEADER = ["Tanggal", "Keterangan", "Debit", "Kredit"];

const norm = (s        ) => s.toLowerCase().replace(/\s+/g, " ").trim();
const clean = (s        ) => s.replace(/^['’`´]+/, "").replace(/\s+/g, " ").trim();
const num = (n        ) => String(Math.round(n * 100) / 100);

function findHeader(grid            , pred                              , limit = 30)         {
  for (let r = 0; r < Math.min(grid.length, limit); r++) if (pred(grid[r].map(norm))) return r;
  return -1;
}
const idx = (cells          , re        ) => cells.findIndex((c) => re.test(c));

/** Tahun tiap bulan pada baris bertanggal "dd/mm" berdasarkan baris "Periode : dd/mm/yyyy - dd/mm/yyyy". */
function periodYear(grid            )                                     {
  for (let r = 0; r < Math.min(grid.length, 20); r++) {
    const line = grid[r].join(" ");
    const m = line.match(/period[e]?\s*:?\s*(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})\s*(?:-|s\/d|sd|to|sampai)\s*(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/i);
    if (m) {
      const [sm, sy, ey] = [+m[2], +m[3], +m[6]];
      return (month) => (sy === ey ? sy : month >= sm ? sy : ey);
    }
  }
  return null;
}

/** "01/03" / "'01/03" -> ISO memakai tahun dari periode; tanggal lengkap dibiarkan apa adanya. */
function isoDate(raw        , yearOf                                )         {
  const s = clean(raw);
  const short = s.match(/^(\d{1,2})[/-](\d{1,2})$/);
  if (short && yearOf) return parseDate(s, yearOf(+short[2])) ?? s;
  return parseDate(s) ?? s;
}

function emit(date        , desc        , signed        )           {
  return [date, desc, signed < 0 ? num(-signed) : "", signed > 0 ? num(signed) : ""];
}

/* ------------------------------------------------------------------ BCA */
const BCA = {
  head: (c          ) => c.some((x) => /^tanggal( transaksi)?$/.test(x)) && c.some((x) => x === "keterangan") && c.some((x) => x === "jumlah") && c.some((x) => x === "cabang"),
  prepare(grid            )                    {
    const h = findHeader(grid, BCA.head);
    if (h < 0) return null;
    const head = grid[h].map(norm);
    const di = idx(head, /^tanggal/), ki = idx(head, /^keterangan$/), ji = idx(head, /^jumlah$/);
    const yearOf = periodYear(grid);
    const out             = [CANON_HEADER];
    for (const row of grid.slice(h + 1)) {
      const date = isoDate(row[di] ?? "", yearOf);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;   // PEND, Saldo Awal/Akhir, total, dll.
      const amount = parseMoney(clean(row[ji] ?? "").replace(/\s*(CR|DB)\s*$/i, ""));
      if (amount === null || amount === 0) continue;
      const side = ((row[ji + 1] ?? "").trim() || (row[ji] ?? "").match(/\b(CR|DB)\s*$/i)?.[1] || "").toUpperCase();
      const signed = side === "DB" ? -Math.abs(amount) : side === "CR" ? Math.abs(amount) : amount;
      out.push(emit(date, clean(row[ki] ?? ""), signed));
    }
    return out;
  },
};

/* ------------------------------------------------------------------ BNI Direct */
const BNI = {
  head: (c          ) => c.some((x) => x === "posting date") && c.some((x) => /transaction description|description/.test(x)) && c.some((x) => x === "amount") && c.some((x) => /^db\/cr$|^cr\/db$/.test(x)),
  prepare(grid            )                    {
    const h = findHeader(grid, BNI.head);
    if (h < 0) return null;
    const head = grid[h].map(norm);
    const di = idx(head, /^posting date$/), ki = idx(head, /description/), ai = idx(head, /^amount$/), ti = idx(head, /^(db\/cr|cr\/db)$/);
    const out             = [CANON_HEADER];
    for (const row of grid.slice(h + 1)) {
      const date = isoDate(row[di] ?? "", null);
      const amount = parseMoney(row[ai] ?? "");
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || amount === null || amount === 0) continue;
      const side = (row[ti] ?? "").trim().toUpperCase();
      out.push(emit(date, clean(row[ki] ?? ""), side.startsWith("D") ? -Math.abs(amount) : Math.abs(amount)));
    }
    return out;
  },
};

/* ------------------------------------------------------------------ Mandiri */
const MANDIRI = {
  head: (c          ) => c.some((x) => /^(date|tanggal)$/.test(x)) && c.some((x) => /^(val(ue)? date|tgl valuta|tanggal valuta)$/.test(x)) && c.some((x) => /^(debit|debet)$/.test(x)) && c.some((x) => /^(credit|kredit)$/.test(x)),
  prepare(grid            )                    {
    const h = findHeader(grid, MANDIRI.head);
    if (h < 0) return null;
    const head = grid[h].map(norm);
    const di = idx(head, /^(date|tanggal)$/), db = idx(head, /^(debit|debet)$/), cr = idx(head, /^(credit|kredit)$/);
    const descCols = head.map((c, i) => (/description|keterangan|remark/.test(c) ? i : -1)).filter((i) => i >= 0);
    const out             = [CANON_HEADER];
    for (const row of grid.slice(h + 1)) {
      const date = isoDate(row[di] ?? "", null);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
      const d = parseMoney(row[db] ?? "") ?? 0, k = parseMoney(row[cr] ?? "") ?? 0;
      const signed = Math.abs(k) - Math.abs(d);
      if (signed === 0) continue;
      out.push(emit(date, clean(descCols.map((i) => row[i] ?? "").filter(Boolean).join(" ")), signed));
    }
    return out;
  },
};

/* ------------------------------------------------------------------ dompet digital */
const FAILED = /\b(gagal|failed|dibatalkan|cancel(l)?ed|expired|kedaluwarsa|ditolak|rejected|pending|menunggu)\b/i;
const IN_WORDS = /\b(masuk|terima|diterima|top ?-?up|isi saldo|refund|pengembalian|cashback|received|incoming|deposit)\b/i;
const OUT_WORDS = /\b(keluar|bayar|pembayaran|kirim|dikirim|transfer ke|payment|purchase|pembelian|withdraw|tarik|beli|tagihan|outgoing)\b/i;

const EWALLET = {
  head: (c          ) =>
    c.some((x) => /^(waktu|tanggal|tgl|date|time|tanggal transaksi)\b/.test(x)) && c.some((x) => /^(jumlah|nominal|amount|total)\b/.test(x)) &&
    c.some((x) => /^(status|jenis|tipe|type|kategori)\b/.test(x)),
  prepare(grid            )                    {
    const h = findHeader(grid, EWALLET.head);
    if (h < 0) return null;
    const head = grid[h].map(norm);
    const di = idx(head, /^(waktu|tanggal|tgl|date|time|tanggal transaksi)\b/), ai = idx(head, /^(jumlah|nominal|amount|total)\b/);
    const si = idx(head, /^status\b/), ti = idx(head, /^(jenis|tipe|type|kategori)\b/);
    const descCols = head.map((c, i) => (i !== di && i !== ai && i !== si && /(nama|merchant|keterangan|deskripsi|description|tujuan|penerima|pengirim|detail|judul|title|transaksi)/.test(c) ? i : -1)).filter((i) => i >= 0);
    const out             = [CANON_HEADER];
    for (const row of grid.slice(h + 1)) {
      const date = isoDate(row[di] ?? "", null);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
      if (si >= 0 && FAILED.test(row[si] ?? "")) continue;          // transaksi gagal/dibatalkan tidak menggerakkan saldo
      const amount = parseMoney(row[ai] ?? "");
      if (amount === null || amount === 0) continue;
      const type = ti >= 0 ? row[ti] ?? "" : "";
      const words = `${type} ${descCols.map((i) => row[i] ?? "").join(" ")}`;
      // nominal sudah bertanda (+/-) -> pakai tandanya; selain itu tebak dari kata jenis transaksi
      const signed = amount < 0 || /^\s*\+/.test(row[ai] ?? "") ? amount : IN_WORDS.test(type) ? Math.abs(amount) : OUT_WORDS.test(type) ? -Math.abs(amount) : IN_WORDS.test(words) && !OUT_WORDS.test(words) ? Math.abs(amount) : -Math.abs(amount);
      out.push(emit(date, clean([type, ...descCols.map((i) => row[i] ?? "")].filter(Boolean).join(" · ")), signed));
    }
    return out.length > 1 ? out : null;
  },
};

const IMPL                                                                                                                            = { bca: BCA, bni: BNI, mandiri: MANDIRI, ewallet: EWALLET };

/** Template yang cocok dengan tabel ini (urutan: yang paling spesifik dulu), atau "generic". */
function detectTemplate(grid            )             {
  for (const id of ["bca", "bni", "mandiri", "ewallet"]         ) if (findHeader(grid, IMPL[id].head) >= 0 && IMPL[id].prepare(grid)) return id;
  return "generic";
}

/** Terapkan template. `generic` mengembalikan tabel apa adanya. Template yang tidak cocok jatuh ke tabel asli. */
function applyTemplate(grid            , id            )                                       {
  if (id === "generic") return { id, grid };
  const out = IMPL[id].prepare(grid);
  return out && out.length > 1 ? { id, grid: out } : { id: "generic", grid };
}

Object.assign(SFT, { TEMPLATES, CANON_HEADER, detectTemplate, applyTemplate });
})();
// src/lib/financial-period.ts
(() => {

/**
 * Periode keuangan (WEB_MASTER_PROMPT §5 Planning). Murni & bebas zona waktu: bekerja pada TANGGAL kalender
 * "YYYY-MM-DD" (hari menurut zona waktu pengguna, ditentukan pemanggil). Satu definisi untuk server, Web, dan iOS.
 *
 * Aturan:
 *  - month   : tanggal 1 s.d. akhir bulan.
 *  - payday  : mulai di tanggal `paydayDay` (1–31); pada bulan yang lebih pendek, dipakai hari terakhir bulan itu
 *              (gajian 31 → 28/29 Feb, 30 Apr). Periode berakhir sehari sebelum awal periode berikutnya.
 *              Contoh gajian 25: 25 Nov – 24 Des.
 *  - week    : Senin – Minggu.
 *  - custom  : mulai `customStart`, panjang `customDays` hari, berulang.
 *  - Semua batas inklusif di `start` & `end`; `nextStart` = hari sesudah `end`.
 *  - Sisa hari memakai hari ini SEBAGAI HARI YANG MASIH BISA DIBELANJAKAN (inklusif): hari terakhir periode → 1.
 */
                                                                
                                                                                                                 
                                                                                                

                                    
const parse = (s        )      => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) throw new RangeError(`Tanggal tidak valid: ${s}`);
  const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
  if (mo < 1 || mo > 12 || d < 1 || d > daysInMonth(y, mo)) throw new RangeError(`Tanggal tidak valid: ${s}`);
  return [y, mo, d];
};
const pad = (n        ) => String(n).padStart(2, "0");
const fmt = ([y, m, d]     ) => `${y}-${pad(m)}-${pad(d)}`;
const daysInMonth = (y        , m        ) => new Date(Date.UTC(y, m, 0)).getUTCDate();
const toDay = (s        ) => { const [y, m, d] = parse(s); return Math.floor(Date.UTC(y, m - 1, d) / 86400000); };
const fromDay = (n        ) => { const t = new Date(n * 86400000); return fmt([t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate()]); };
const addDays = (s        , n        ) => fromDay(toDay(s) + n);
const diffDays = (a        , b        ) => toDay(b) - toDay(a);

function paydayStart(y        , m        , day        )         {
  return fmt([y, m, Math.min(day, daysInMonth(y, m))]);
}

/** Periode yang memuat `today`. */
function periodFor(today        , cfg              )                  {
  const [y, m] = parse(today);
  let start        , nextStart        ;
  switch (cfg.mode) {
    case "month":
      start = fmt([y, m, 1]);
      nextStart = m === 12 ? fmt([y + 1, 1, 1]) : fmt([y, m + 1, 1]);
      break;
    case "payday": {
      const day = cfg.paydayDay ?? 1;
      if (!Number.isInteger(day) || day < 1 || day > 31) throw new RangeError("Tanggal gajian harus 1–31.");
      const thisStart = paydayStart(y, m, day);
      const [py, pm] = m === 1 ? [y - 1, 12] : [y, m - 1];
      const [ny, nm] = m === 12 ? [y + 1, 1] : [y, m + 1];
      if (today >= thisStart) { start = thisStart; nextStart = paydayStart(ny, nm, day); }
      else { start = paydayStart(py, pm, day); nextStart = thisStart; }
      break;
    }
    case "week": {
      const dow = (((toDay(today) + 3) % 7) + 7) % 7; // 1970-01-01 = Kamis → Senin = 0
      start = addDays(today, -dow);
      nextStart = addDays(start, 7);
      break;
    }
    case "custom": {
      const len = cfg.customDays ?? 0;
      if (!cfg.customStart || !Number.isInteger(len) || len < 1) throw new RangeError("Periode kustom butuh tanggal mulai dan panjang ≥ 1 hari.");
      const k = Math.floor(diffDays(cfg.customStart, today) / len);
      start = addDays(cfg.customStart, k * len);
      nextStart = addDays(start, len);
      break;
    }
  }
  return { start, end: addDays(nextStart, -1), nextStart, days: diffDays(start, nextStart) };
}

/** Sisa hari yang masih bisa dibelanjakan, termasuk hari ini (hari terakhir = 1). 0 bila `today` di luar periode. */
function remainingDays(today        , p                 )         {
  if (today < p.start || today > p.end) return 0;
  return diffDays(today, p.end) + 1;
}

/**
 * Jatah harian = sisa anggaran yang layak ÷ sisa hari (dibulatkan ke bawah ke sen agar tidak melebihi sisa).
 * Sisa ≤ 0 atau tanpa sisa hari → 0 (tidak pernah negatif). Transfer, perpindahan Pocket, dan pembayaran kartu
 * bukan pengeluaran sehingga tidak ikut di `spent` (tanggung jawab pemanggil: pakai sumber pl_entries).
 */
function dailyAllowance(budget        , spent        , today        , p                 )                                                      {
  const remaining = Math.max(0, Math.round((budget - spent) * 100) / 100);
  const days = remainingDays(today, p);
  if (days === 0 || remaining === 0) return { perDay: 0, remaining, days };
  return { perDay: Math.floor((remaining * 100) / days) / 100, remaining, days };
}

/** Rollover: sisa anggaran periode lalu (hanya yang positif; kelebihan belanja tidak dibawa) ditambahkan bila diaktifkan. */
function rolloverCarry(prevBudget        , prevSpent        , enabled         )         {
  return enabled ? Math.max(0, Math.round((prevBudget - prevSpent) * 100) / 100) : 0;
}

/** Periode anggaran untuk label bulan `YYYY-MM` (hanya mode month/payday): payday → mulai tgl H bulan itu. */
function periodForLabel(label        , cfg              )                  {
  const m = /^(\d{4})-(\d{2})$/.exec(label);
  if (!m) throw new RangeError("Bulan tidak valid");
  const y = Number(m[1]), mo = Number(m[2]);
  if (mo < 1 || mo > 12) throw new RangeError("Bulan tidak valid");
  if (cfg.mode === "payday") return periodFor(paydayStart(y, mo, cfg.paydayDay ?? 1), cfg);
  return periodFor(`${label}-01`, { mode: "month" });
}
const prevLabel = (label        ) => { const [y, m] = label.split("-").map(Number); return m === 1 ? `${y - 1}-12` : `${y}-${pad(m - 1)}`; };

Object.assign(SFT, { daysInMonth, addDays, diffDays, periodFor, remainingDays, dailyAllowance, rolloverCarry, periodForLabel, prevLabel });
})();
// src/lib/tracking.ts
(() => {

/**
 * Mode pelacakan & dasbor kustom (WEB_MASTER_PROMPT §5). Murni dan dipakai bersama server, Web, dan iOS.
 * ATURAN: mode HANYA mengubah keterlihatan menu/widget. Data tidak pernah dihapus, dan rute/API tetap dapat diakses.
 */
                                                              
const TRACKING_MODES                 = ["simple", "standard", "advanced"];

/** Modul opsional → menu yang dikendalikan. Menu lain (dashboard, transaksi, rekening, panduan, notifikasi, pengaturan) selalu tampil. */
const MODULE_HREFS = {
  budgets: "/anggaran", debts: "/utang-piutang", bills: "/tagihan", subscriptions: "/langganan", savings: "/tabungan",
  investments: "/investasi", reports: "/laporan", cards: "/kartu-kredit", inbox: "/kotak-masuk", import: "/impor", assistant: "/asisten",
}         ;
                                                  
const MODULE_KEYS = Object.keys(MODULE_HREFS)               ;

/** Simple: pengeluaran + kategori + dasbor dasar. Standard: + anggaran, arus kas (laporan), impor. Advanced: semua. */
const MODE_MODULES                                    = {
  simple: [],
  standard: ["budgets", "reports", "import"],
  advanced: MODULE_KEYS,
};

                                                                  

function visibleModules(mode              , overrides                  = {})                 {
  const s = new Set           (MODE_MODULES[mode] ?? MODE_MODULES.advanced);
  for (const k of MODULE_KEYS) { const o = overrides[k]; if (o === true) s.add(k); else if (o === false) s.delete(k); }
  return s;
}

const HREF_TO_MODULE = new Map                   (MODULE_KEYS.map((k) => [MODULE_HREFS[k], k]));
function isHrefVisible(href        , mods                )          {
  const m = HREF_TO_MODULE.get(href);
  return !m || mods.has(m);
}

const DASH_WIDGETS = ["networth", "position", "cashflow", "by_category", "monthly", "recent"]         ;
                                                     
                                                              

/** Widget yang disembunyikan secara bawaan per mode (hanya bila pengguna belum menyesuaikan). */
const MODE_HIDDEN                                   = { simple: ["position", "monthly"], standard: [], advanced: [] };

/** Gabungkan tata letak tersimpan dengan daftar widget saat ini: buang id tak dikenal/ganda, tambahkan widget baru di akhir. */
function resolveWidgets(mode              , stored         )               {
  const known = new Set        (DASH_WIDGETS);
  const out               = [];
  if (Array.isArray(stored)) {
    for (const w of stored) {
      const id = (w                    )?.id;
      if (typeof id === "string" && known.has(id) && !out.some((x) => x.id === id)) out.push({ id: id            , visible: (w                         ).visible !== false });
    }
    for (const id of DASH_WIDGETS) if (!out.some((x) => x.id === id)) out.push({ id, visible: true });
    return out;
  }
  return DASH_WIDGETS.map((id) => ({ id, visible: !MODE_HIDDEN[mode].includes(id) }));
}

                                                                                                                                        

Object.assign(SFT, { TRACKING_MODES, MODULE_HREFS, MODULE_KEYS, visibleModules, isHrefVisible, DASH_WIDGETS, resolveWidgets });
})();
