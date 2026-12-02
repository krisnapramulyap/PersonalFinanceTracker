/**
 * Pemroses kalimat transaksi bahasa Indonesia (tanpa AI eksternal, berjalan di perangkat).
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
}

export interface ParseContext {
  accounts: ParseAccount[];
  now?: Date;
}

// ---------------------------------------------------------------- kategori
const EXPENSE_CATEGORY_KEYWORDS: [string, RegExp][] = [
  ["Cicilan", /\b(cicilan|cicil|angsuran|kredit motor|kredit mobil|kpr|paylater)\b/],
  ["Tagihan", /\b(listrik|pln|token|pdam|air bulan|internet|indihome|wifi|pulsa|paket data|telepon|bpjs|tagihan|pajak|asuransi)\b/],
  ["Transportasi", /\b(bensin|pertalite|pertamax|solar|parkir|tol|ojek|ojol|grab|gojek|gocar|maxim|bus|busway|transjakarta|krl|kereta|mrt|lrt|angkot|taksi|taxi|servis motor|service motor|ganti oli)\b/],
  ["Makanan & Minuman", /\b(makan|nasi|mie|mi ayam|bakso|soto|sate|ayam|kopi|teh|minum|boba|jus|roti|sarapan|lunch|dinner|resto|restoran|warteg|warung|cafe|kafe|snack|jajan|gofood|grabfood|shopeefood|galon air minum|es krim|martabak|gorengan|bubur|geprek|seblak)\b/],
  ["Kesehatan", /\b(dokter|obat|apotek|rumah sakit|klinik|vitamin|periksa|rontgen|gigi|medical|checkup|check up)\b/],
  ["Hiburan", /\b(nonton|bioskop|film|game|netflix|spotify|youtube|konser|karaoke|hiburan|steam|playstation|disney)\b/],
  ["Pendidikan", /\b(sekolah|kuliah|spp|ukt|buku|kursus|les|seminar|pelatihan|workshop|alat tulis|udemy)\b/],
  ["Liburan", /\b(liburan|hotel|penginapan|villa|tiket pesawat|tiket kereta|wisata|traveloka|tiket\.com|homestay|resort)\b/],
  ["Investasi", /\b(saham|reksadana|reksa dana|emas|crypto|kripto|bitcoin|obligasi|deposito|investasi|sbn)\b/],
  ["Kebutuhan Rumah", /\b(galon|gas elpiji|elpiji|sabun|deterjen|sayur|beras|minyak goreng|perabot|kebutuhan rumah|sewa kos|kontrakan|sewa rumah|perbaikan rumah|belanja bulanan|belanja dapur|alfamart|indomaret|pasar|tisu|pembersih)\b/],
  ["Belanja", /\b(belanja|baju|kaos|celana|sepatu|tas|jaket|tokopedia|shopee|lazada|blibli|tiktok shop|aksesoris|elektronik|gadget|skincare|kosmetik|parfum|jam tangan)\b/],
];

const INCOME_CATEGORY_KEYWORDS: [string, RegExp][] = [
  ["Gaji", /\b(gaji|gajian|salary|upah bulanan)\b/],
  ["Bonus", /\b(bonus|thr|insentif|tunjangan)\b/],
  ["Freelance", /\b(freelance|proyek|project|honor|fee|komisi|jasa)\b/],
  ["Bisnis", /\b(jualan|jual|menjual|dijual|penjualan|omzet|omset|usaha|dagang|laba|untung)\b/],
  ["Investasi", /\b(dividen|bunga|profit|keuntungan investasi|cuan)\b/],
  ["Hadiah", /\b(hadiah|angpao|ang pao|kado|hibah|warisan|cashback|undian|giveaway)\b/],
];

export function suggestCategoryName(text: string, kind: "income" | "expense"): string | null {
  const t = text.toLowerCase();
  for (const [name, re] of kind === "expense" ? EXPENSE_CATEGORY_KEYWORDS : INCOME_CATEGORY_KEYWORDS) {
    if (re.test(t)) return name;
  }
  return kind === "expense" ? "Lainnya" : "Penghasilan Lainnya";
}

// ---------------------------------------------------------------- tanggal
const TIME_OF_DAY: [RegExp, [number, number]][] = [
  [/\bpagi\b/, [7, 0]],
  [/\bsiang\b/, [12, 30]],
  [/\bsore\b/, [16, 0]],
  [/\b(malam|tengah malam)\b/, [20, 0]],
  [/\bsubuh\b/, [5, 0]],
];

interface DateHint { dayOffset: number | null; dayOfMonth: number | null; time: [number, number] | null }

function readDateHint(t: string): DateHint {
  const hint: DateHint = { dayOffset: null, dayOfMonth: null, time: null };
  let m: RegExpMatchArray | null;
  if (/\b(kemarin lusa|lusa kemarin)\b/.test(t)) hint.dayOffset = -2;
  else if (/\bkemarin\b/.test(t)) hint.dayOffset = -1;
  else if ((m = t.match(/\b(\d{1,2})\s+hari\s+(?:yang\s+)?lalu\b/))) hint.dayOffset = -Number(m[1]);
  else if (/\bminggu\s+(?:yang\s+)?lalu\b/.test(t)) hint.dayOffset = -7;
  else if (/\b(hari ini|tadi|barusan|baru saja|baru aja|sekarang|barusan)\b/.test(t)) hint.dayOffset = 0;
  if ((m = t.match(/\btanggal\s+(\d{1,2})\b/))) hint.dayOfMonth = Number(m[1]);
  if (/\b(tadi|kemarin|hari ini|barusan)\b/.test(t) || hint.dayOffset !== null) {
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

interface AccountMention { account: ParseAccount; index: number; prep: "from" | "to" | null }

function findAccountMentions(clauseLower: string, accounts: ParseAccount[]): AccountMention[] {
  const t = norm(clauseLower);
  const found: AccountMention[] = [];
  const addMention = (account: ParseAccount, index: number, len: number) => {
    if (found.some((f) => f.account.id === account.id)) return;
    const before = t.slice(Math.max(0, index - 22), index);
    const prep: AccountMention["prep"] =
      /\b(dari|via|pakai|memakai|menggunakan|lewat|dengan|pake)\s+(?:rekening\s+|akun\s+|bank\s+|dompet\s+|e-?wallet\s+)?$/.test(before) ? "from"
      : /\b(ke|kepada|untuk|masuk ke)\s+(?:rekening\s+|akun\s+|bank\s+|dompet\s+|e-?wallet\s+)?$/.test(before) ? "to"
      : null;
    void len;
    found.push({ account, index, prep });
  };

  for (const acc of accounts) {
    const full = norm(acc.name);
    const first = full.split(" ")[0];
    const keys = [...new Set([full, first.length >= 3 ? first : ""])].filter(Boolean);
    for (const key of keys) {
      const re = new RegExp(`(?<![a-z0-9])${key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![a-z0-9])`);
      const m = re.exec(t);
      if (m) { addMention(acc, m.index, key.length); break; }
    }
  }
  // sinonim "tunai / cash / uang tunai / dompet" -> rekening bertipe cash
  const cash = accounts.find((a) => a.type === "cash");
  if (cash) {
    const m = /(?<![a-z0-9])(uang tunai|tunai|cash|kas)(?![a-z0-9])/.exec(t);
    if (m) addMention(cash, m.index, m[0].length);
  }
  return found.sort((a, b) => a.index - b.index);
}

// ---------------------------------------------------------------- pemisahan kalimat
const SEPARATORS = /\s*(?:;|\.\s+|,\s+(?=[a-z])|(?<!hari |minggu |bulan |yang |tahun )\blalu\b|\bkemudian\b|\bterus\b|\bhabis itu\b|\bsetelah itu\b|\bserta\b|\bdan\b)\s*/i;

export function splitClauses(text: string): string[] {
  const raw = text.replace(/\s+/g, " ").trim().split(SEPARATORS).map((s) => s?.trim()).filter(Boolean) as string[];
  const out: string[] = [];
  let carry = "";
  for (const seg of raw) {
    const hasAmount = findAmounts(seg).length > 0;
    if (hasAmount) {
      out.push(carry ? `${carry} ${seg}` : seg);
      carry = "";
    } else if (out.length && !carry && /\b(pakai|via|dari|ke|lewat|menggunakan|pake)\b/i.test(seg.slice(0, 8))) {
      out[out.length - 1] += ` ${seg}`; // keterangan rekening milik kalimat sebelumnya
    } else {
      carry = carry ? `${carry} ${seg}` : seg;
    }
  }
  if (carry && out.length) out[out.length - 1] += ` ${carry}`;
  return out;
}

// ---------------------------------------------------------------- jenis transaksi
const LEND_RE = /\b(meminjamkan|minjamkan|pinjamkan|memberi pinjaman|memberikan pinjaman|kasih pinjam(?:an)?|kasih utang|minjami|meminjami|minjamin|pinjami|ngutangin|mengutangi|menghutangi|ngutangi|piutang)\b/;
const COLLECT_SUBJECT_RE = /(?:^|\s)(?!saya\b|aku\b|gue\b|gw\b|sy\b)([\p{L}]+)\s+(?:sudah\s+|udah\s+|telah\s+)?(?:bayar|membayar|melunasi|mengembalikan|balikin|nyicil|mencicil|membayarkan)\s+(?:utang|hutang|pinjaman|uang)/u;
const COLLECT_RE = /\b(pelunasan piutang|dilunasi|dikembalikan oleh|pembayaran utang dari|menerima pelunasan|terima pelunasan)\b/;
const REPAY_RE = /\b(bayar|membayar|melunasi|lunasi|cicil|mencicil|nyicil|membayarkan)\s+(?:utang|hutang|pinjaman)/;
const BORROW_RE = /\b(meminjam|pinjam|minjam|ngutang|berutang|berhutang|utang|hutang|pinjaman|dipinjami|dipinjamkan|diutangi)\b/;
const TRANSFER_RE = /\b(transfer|tf|kirim|pindahkan|pindah dana|pindah saldo|top ?up|topup|isi saldo|tarik tunai|setor tunai|tarik|setor)\b/;
const INCOME_RE = /\b(terima|menerima|diterima|dapat|dapet|mendapat|mendapatkan|gaji|gajian|bonus|thr|dibayar|dibayarkan|pemasukan|cashback|komisi|honor|upah|dividen|bunga|untung|laba|penjualan|jual|menjual|dijual|jualan|hasil|pendapatan|penghasilan|angpao|hadiah|kado|insentif|refund|pengembalian dana)\b/;
const EXPENSE_RE = /\b(beli|membeli|bayar|membayar|belanja|traktir|donasi|sedekah|sewa|langganan|cicilan|angsuran|ongkos|biaya|parkir|jajan|makan|isi bensin|isi pulsa|servis|service|keluar|habis|pengeluaran|bayarin|top ?up|topup)\b/;

const NAME_STOP = new Set([
  "rekening", "akun", "bank", "dompet", "uang", "rp", "sebesar", "sejumlah", "sebanyak", "untuk", "pakai", "via", "dari", "ke", "kepada",
  "karena", "tanggal", "hari", "tadi", "kemarin", "barusan", "lewat", "dengan", "sebesarnya", "saya", "aku", "yang", "nya", "sudah", "udah",
  "belum", "lagi", "pada", "sama", "si", "pak", "bu", "mas", "mbak", "bang", "kak", "om", "tante", "teman", "temen", "kakak", "adik",
]);
const TITLES = new Set(["si", "pak", "bu", "mas", "mbak", "bang", "kak", "om", "tante", "teman", "temen", "kakak", "adik"]);

const titleCase = (s: string) => s.replace(/\b\p{L}/gu, (c) => c.toUpperCase());

function extractPerson(clause: string, accounts: ParseAccount[], mode: "to" | "from" | "subject"): string | null {
  const accountWords = new Set(accounts.flatMap((a) => norm(a.name).split(" ")));
  const words = clause.toLowerCase().replace(/[^\p{L}0-9\s]/gu, " ").split(/\s+/).filter(Boolean);
  const isName = (w: string) => /^\p{L}{2,}$/u.test(w) && !NAME_STOP.has(w) && !accountWords.has(w);

  if (mode === "subject") {
    const m = COLLECT_SUBJECT_RE.exec(clause.toLowerCase());
    if (m && isName(m[1])) return titleCase(m[1]);
    return null;
  }
  const preps = mode === "to" ? ["kepada", "ke", "sama", "pada", "untuk"] : ["dari", "oleh", "sama", "pada"];
  for (let i = 0; i < words.length; i++) {
    if (!preps.includes(words[i])) continue;
    let j = i + 1;
    while (j < words.length && TITLES.has(words[j])) j++;
    const name: string[] = [];
    while (j < words.length && name.length < 2 && isName(words[j])) name.push(words[j++]);
    if (name.length) return titleCase(name.join(" "));
  }
  return null;
}

// ---------------------------------------------------------------- deskripsi
const FILLER = /\b(tadi|barusan|baru saja|baru aja|hari ini|kemarin lusa|kemarin|sekarang|saya|aku|gue|gw|sebesar|sejumlah|sebanyak|sudah|udah|telah|pagi|siang|sore|malam|subuh)\b/gi;

function buildDescription(clause: string, amountSpan: [number, number], accounts: ParseAccount[]): string {
  let t = clause.slice(0, amountSpan[0]) + " " + clause.slice(amountSpan[1]);
  t = t.replace(/\btanggal\s+\d{1,2}\b/gi, " ").replace(/\b\d{1,2}\s+hari\s+(?:yang\s+)?lalu\b/gi, " ");
  t = t.replace(/\b(rp\.?|idr)\b/gi, " ");
  // buang "pakai cash", "dari Mandiri", "ke rekening BCA" hanya bila itu rekening yang dikenal
  for (const acc of accounts) {
    const key = acc.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    t = t.replace(new RegExp(`\\b(?:pakai|pake|via|dari|lewat|menggunakan|dengan|ke)\\s+(?:rekening\\s+|akun\\s+|bank\\s+)?${key}\\b`, "gi"), " ");
  }
  t = t.replace(/\b(?:pakai|pake|via|dari|lewat|menggunakan|dengan)\s+(?:uang\s+)?(?:tunai|cash)\b/gi, " ");
  t = t.replace(FILLER, " ").replace(/\s+/g, " ").replace(/^[\s,.;:-]+|[\s,.;:-]+$/g, "");
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : "";
}

// ---------------------------------------------------------------- utama
export function parseTransactions(text: string, ctx: ParseContext): ParsedItem[] {
  const now = ctx.now ?? new Date();
  const items: ParsedItem[] = [];
  let previousHint: DateHint | null = null;

  for (const clause of splitClauses(text)) {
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

    if (LEND_RE.test(lower)) {
      kind = "debt_receivable";
      person = extractPerson(clause, ctx.accounts, "to");
      accountId = (fromM ?? mentions[0])?.account.id ?? null;
    } else if (COLLECT_RE.test(lower) || (COLLECT_SUBJECT_RE.test(lower) && !/\b(saya|aku|gue|gw)\s+(?:sudah\s+)?(?:bayar|membayar|melunasi)/.test(lower))) {
      kind = "debt_collect";
      person = extractPerson(clause, ctx.accounts, "subject") ?? extractPerson(clause, ctx.accounts, "from");
      accountId = (toM ?? mentions[0])?.account.id ?? null;
    } else if (REPAY_RE.test(lower)) {
      kind = "debt_repay";
      person = extractPerson(clause, ctx.accounts, "to");
      accountId = (fromM ?? mentions[0])?.account.id ?? null;
    } else if (BORROW_RE.test(lower)) {
      kind = "debt_payable";
      person = extractPerson(clause, ctx.accounts, "from");
      accountId = (toM ?? mentions[0])?.account.id ?? null;
    } else if (TRANSFER_RE.test(lower) && /\b(transfer|tf|pindah|top ?up|topup|isi saldo|tarik|setor)\b/.test(lower) && mentions.length > 0) {
      kind = "transfer";
      if (/\btarik tunai\b|\btarik\b/.test(lower)) {
        toAccountId = cashAcc?.id ?? null;
        accountId = (mentions.find((m) => m.account.id !== cashAcc?.id) ?? fromM)?.account.id ?? null;
      } else if (/\bsetor tunai\b|\bsetor\b/.test(lower)) {
        accountId = cashAcc?.id ?? null;
        toAccountId = (mentions.find((m) => m.account.id !== cashAcc?.id) ?? toM)?.account.id ?? null;
      } else if (/\b(top ?up|topup|isi saldo)\b/.test(lower)) {
        toAccountId = (toM ?? mentions.find((m) => m.prep !== "from") ?? mentions[0])?.account.id ?? null;
        accountId = (fromM ?? mentions.find((m) => m.account.id !== toAccountId))?.account.id ?? null;
        if (accountId === toAccountId) accountId = null;
      } else {
        toAccountId = (toM ?? (mentions.length > 1 ? mentions[mentions.length - 1] : mentions[0]))?.account.id ?? null;
        accountId = (fromM ?? mentions.find((m) => m.account.id !== toAccountId))?.account.id ?? null;
        if (accountId === toAccountId) accountId = null;
      }
    } else if (incomeIdx >= 0 && (expenseIdx < 0 || incomeIdx < expenseIdx)) {
      kind = "income";
      accountId = (toM ?? fromM ?? mentions[0])?.account.id ?? null;
    } else {
      kind = "expense";
      accountId = (fromM ?? mentions[0])?.account.id ?? null;
    }

    let description = buildDescription(clause, [amt.start, amt.end], ctx.accounts);
    if (kind === "debt_payable" || kind === "debt_receivable" || kind === "debt_repay" || kind === "debt_collect") {
      description = "";
    }
    const catKind = kind === "income" ? "income" : kind === "expense" ? "expense" : null;
    const categoryName = catKind ? suggestCategoryName(clause, catKind) : null;
    if (kind === "transfer" && !description) description = "Transfer antar rekening";

    items.push({
      kind, amount: amt.value, description, categoryName, accountId, toAccountId, person, occurredAt, sourceText: clause,
    });
  }
  return items;
}
