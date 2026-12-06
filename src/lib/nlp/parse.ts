/**
 * Pemroses kalimat transaksi bahasa Indonesia dan Inggris (tanpa AI eksternal, berjalan di perangkat).
 * Dipakai untuk input suara/ketik kalimat. Hasilnya SELALU dikonfirmasi pengguna sebelum disimpan.
 */
import { findAmounts } from "./amount";

export type DraftKind =
  | "expense" | "income" | "transfer"
  | "debt_payable"    // saya meminjam (utang bertambah)
  | "debt_receivable" // saya meminjamkan (piutang bertambah)
  | "debt_repay"      // saya membayar utang
  | "debt_collect";   // orang membayar utang kepada saya

export interface ParseAccount { id: string; name: string; type: string }

/** Bagian yang tidak bisa dipastikan dari ketikan: UI meminta pengguna memilih sebelum menyimpan. */
export interface Ambiguity {
  field: "kind" | "accountId" | "toAccountId" | "person";
  reason: "unmatched" | "multiple" | "same" | "conflict" | "personOrLoan";
  /** id rekening yang masuk akal; kosong = semua rekening */
  candidates?: string[];
}

export interface ParsedItem {
  kind: DraftKind;
  amount: number;
  description: string;
  categoryName: string | null;
  accountId: string | null;
  toAccountId: string | null;
  person: string | null;
  occurredAt: Date;
  sourceText: string;
  ambiguities?: Ambiguity[];
}

export interface ParseContext {
  accounts: ParseAccount[];
  /** Kategori milik pengguna: bila namanya (atau kata utamanya) disebut dalam kalimat, kategori itu dipakai lebih dulu. */
  categories?: { name: string; kind: "income" | "expense" }[];
  now?: Date;
  /** Bahasa teks bawaan (mis. deskripsi transfer). Kalimat masukan boleh Indonesia atau Inggris. */
  locale?: "id" | "en";
}

// ---------------------------------------------------------------- kategori
const EXPENSE_CATEGORY_KEYWORDS: [string, RegExp][] = [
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

const INCOME_CATEGORY_KEYWORDS: [string, RegExp][] = [
  ["Gaji", /\b(gaji|gajian|salary|upah bulanan|wage|wages|paycheck|payday|pay day)\b/],
  ["Bonus", /\b(bonus|thr|insentif|tunjangan|allowance|incentive)\b/],
  ["Freelance", /\b(freelance|proyek|project|honor|fee|komisi|jasa|contract work|gig|consulting|commission|royalty)\b/],
  ["Bisnis", /\b(jualan|jual|menjual|dijual|penjualan|omzet|omset|usaha|dagang|laba|untung|sold|sell|sale|sales|revenue|business)\b/],
  ["Investasi", /\b(dividen|bunga|profit|keuntungan investasi|cuan|dividend|dividends|interest|investment return|returns|capital gain)\b/],
  ["Hadiah", /\b(hadiah|angpao|ang pao|kado|hibah|warisan|cashback|undian|giveaway|gift|present|prize|reward|giveaway|inheritance)\b/],
];

/** Kata utama kategori buatan pengguna (≥4 huruf) yang disebut dalam kalimat. */
function userCategoryMatch(clauseLower: string, kind: "income" | "expense", cats?: ParseContext["categories"]): string | null {
  if (!cats) return null;
  let best: { name: string; len: number } | null = null;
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

export function suggestCategoryName(text: string, kind: "income" | "expense"): string | null {
  const t = text.toLowerCase();
  for (const [name, re] of kind === "expense" ? EXPENSE_CATEGORY_KEYWORDS : INCOME_CATEGORY_KEYWORDS) {
    if (re.test(t)) return name;
  }
  return kind === "expense" ? "Lainnya" : "Penghasilan Lainnya";
}

// ---------------------------------------------------------------- tanggal
const TIME_OF_DAY: [RegExp, [number, number]][] = [
  [/\b(pagi|morning)\b/, [7, 0]],
  [/\b(siang|noon|lunchtime)\b/, [12, 30]],
  [/\bafternoon\b/, [15, 0]],
  [/\b(sore|evening)\b/, [16, 0]],
  [/\b(malam|tengah malam|night|tonight)\b/, [20, 0]],
  [/\bsubuh\b/, [5, 0]],
];

interface DateHint { dayOffset: number | null; dayOfMonth: number | null; time: [number, number] | null }

function readDateHint(t: string): DateHint {
  const hint: DateHint = { dayOffset: null, dayOfMonth: null, time: null };
  let m: RegExpMatchArray | null;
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

function resolveDate(hint: DateHint, now: Date): Date {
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
const norm = (s: string) => s.toLowerCase().replace(/[-_.]/g, "").replace(/\s+/g, " ").trim();

/** Kata pembuka nama rekening yang terlalu umum untuk dipakai sendirian ('uang masuk' bukan rekening Uang Tunai). */
const GENERIC_FIRST = new Set(["uang", "bank", "kartu", "dompet", "rekening", "akun", "saldo", "dana", "tabungan", "kas", "e", "ewallet"]);

interface AccountMention { account: ParseAccount; index: number; len: number; prep: "from" | "to" | null; exact?: boolean; alts?: ParseAccount[] }

function findAccountMentions(clauseLower: string, accounts: ParseAccount[]): AccountMention[] {
  const t = norm(clauseLower);
  const found: AccountMention[] = [];
  const addMention = (account: ParseAccount, index: number, len: number, exact = false) => {
    if (found.some((f) => f.account.id === account.id)) return;
    const before = t.slice(Math.max(0, index - 22), index);
    const prep: AccountMention["prep"] =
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
  const seen = new Set<string>();
  const uniq = kept.filter((a) => (seen.has(`${a.index}:${a.len}`) ? false : (seen.add(`${a.index}:${a.len}`), true)));
  return uniq.sort((a, b) => a.index - b.index);
}

// ---------------------------------------------------------------- pemisahan kalimat
const SEPARATORS = /\s*(?:;|\.\s+|,\s+(?=[a-z])|(?<!hari |minggu |bulan |yang |tahun )\blalu\b|\bkemudian\b|\bterus\b|\bhabis itu\b|\bsetelah itu\b|\bserta\b|\bdan\b|\bthen\b|\bafter that\b|\band\b|\balso\b)\s*/i;

/** Setiap baris adalah catatan sendiri; baris tanpa nominal ("beli makan ayam") menyatu dengan baris berikutnya ("goreng 15.000"). */
export function splitInput(text: string, refs: string[] = []): string[] {
  const out: string[] = [];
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

export function splitClauses(text: string, refs: string[] = []): string[] {
  const raw = text.replace(/\s+/g, " ").trim().split(SEPARATORS).map((s) => s?.trim()).filter(Boolean) as string[];
  const out: string[] = [];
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
function splitByAmounts(clause: string): string[] {
  let amts = findAmounts(clause);
  if (amts.length < 2) return [clause];
  // transfer yang menyebut nominal dua kali ("transfer dari A 3.000.000 ke B 3.000.000"): nominal kedua hanya pengulangan
  if (/\b(transfer|tf|kirim|pindah|transferred|move)\b/i.test(clause)) {
    const merged: typeof amts = [];
    for (const a of amts) {
      const last = merged[merged.length - 1];
      if (last && last.value === a.value && /\b(ke|to|kepada)\b/i.test(clause.slice(last.end, a.start))) merged[merged.length - 1] = { ...last, end: a.end };
      else merged.push(a);
    }
    amts = merged;
    if (amts.length < 2) return [clause];
  }
  const parts: string[] = [];
  let from = 0;
  for (let i = 0; i < amts.length - 1; i++) {
    const gapStart = amts[i].end, gapEnd = amts[i + 1].start;
    const gap = clause.slice(gapStart, gapEnd);
    const toks = [...gap.matchAll(/\S+/g)].map((m) => ({ w: m[0], at: gapStart + (m.index ?? 0) }));
    let cut: number;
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

const titleCase = (s: string) => s.replace(/\b\p{L}/gu, (c) => c.toUpperCase());

function extractPerson(clause: string, accounts: ParseAccount[], mode: "to" | "from" | "subject"): string | null {
  const accountWords = new Set(accounts.flatMap((a) => norm(a.name).split(" ")));
  const words = clause.toLowerCase().replace(/[^\p{L}0-9\s]/gu, " ").split(/\s+/).filter(Boolean);
  const isName = (w: string) => /^\p{L}{2,}$/u.test(w) && !NAME_STOP.has(w) && !accountWords.has(w);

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
    const name: string[] = [];
    while (j < words.length && name.length < 2 && isName(words[j])) name.push(words[j++]);
    if (name.length) return titleCase(name.join(" "));
  }
  // tanpa kata depan: "pinjamkan budi 200rb", "nalangin andi 75rb"
  if (mode === "to") {
    const at = words.findIndex((w) => /^(meminjamkan|minjamkan|pinjamkan|minjami|meminjami|pinjami|minjamin|talangi|menalangi|nalangi|talangin|nalangin|ngutangin|mengutangi|menghutangi|ngutangi|lend|lent|loaned)$/.test(w));
    if (at >= 0) {
      let j = at + 1;
      while (j < words.length && TITLES.has(words[j])) j++;
      const name: string[] = [];
      while (j < words.length && name.length < 2 && isName(words[j])) name.push(words[j++]);
      if (name.length) return titleCase(name.join(" "));
    }
  }
  return null;
}

// ---------------------------------------------------------------- deskripsi
const FILLER = /\b(tadi|barusan|baru saja|baru aja|hari ini|kemarin lusa|kemarin|sekarang|saya|aku|gue|gw|sebesar|sejumlah|sebanyak|sudah|udah|telah|pagi|siang|sore|malam|subuh|yesterday|today|just|earlier|now|i|my|spent|morning|afternoon|evening|tonight|this|day before yesterday|ago)\b/gi;

function buildDescription(clause: string, amountSpan: [number, number], accounts: ParseAccount[]): string {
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
function buildRefDescription(ref: string): string {
  const t = ref.replace(/\b(sejumlah|sebesar|senilai|sebanyak)\s+(tersebut|itu|tadi)\b|\bnominal (yang )?sama\b|\bsegitu\b/gi, " ").replace(/\s+/g, " ").trim();
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : "";
}

export function parseTransactions(text: string, ctx: ParseContext): ParsedItem[] {
  const now = ctx.now ?? new Date();
  const items: ParsedItem[] = [];
  let previousHint: DateHint | null = null;
  text = text.replace(/\b(trf|tranfer|transver|trnsfr)\b/gi, "transfer"); // singkatan umum
  const refs: string[] = [];
  const clauses = splitInput(text, refs);

  for (const clause of clauses) {
    const amb: Ambiguity[] = [];
    const amounts = findAmounts(clause);
    if (!amounts.length) continue;
    const amt = amounts[0];
    const lower = clause.toLowerCase();

    const own = readDateHint(lower);
    const hint: DateHint = (own.dayOffset === null && own.dayOfMonth === null && previousHint)
      ? { ...own, dayOffset: previousHint.dayOffset, dayOfMonth: previousHint.dayOfMonth, time: own.time ?? previousHint.time }
      : own;
    previousHint = hint;
    const occurredAt = resolveDate(hint, now);

    const mentions = findAccountMentions(lower, ctx.accounts);
    const fromM = mentions.find((m) => m.prep === "from");
    const toM = mentions.find((m) => m.prep === "to");
    const cashAcc = ctx.accounts.find((a) => a.type === "cash") ?? null;

    let kind: DraftKind = "expense";
    let person: string | null = null;
    let accountId: string | null = null;
    let toAccountId: string | null = null;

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
      const seg = lower.match(/\b(?:dari|from)\s+(.+?)\s+(?:ke|to)\s+(.+)$/)!;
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
      const sg = lower.match(/(?:\b(?:dari|from)\s+)?(\S.*?)\s+(?:ke|to)\s+(.+)$/)!;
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
