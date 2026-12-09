import type { MsgKey } from "@/i18n/messages";
export type TxKind =
  | "income" | "expense" | "transfer_in" | "transfer_out"
  | "debt_in" | "debt_out" | "debt_repay" | "debt_collect";

export type AccountType = "cash" | "bank" | "ewallet" | "savings" | "credit" | "investment" | "other";

export interface Profile {
  id: string;
  full_name: string | null;
  avatar_url: string | null;
  currency: string;
  date_format: string;
  timezone: string;
  theme: "light" | "dark" | "system";
}

export interface AccountBalance {
  id: string;
  name: string;
  type: AccountType;
  icon: string;
  color: string;
  initial_balance: number;
  balance: number;
  is_active: boolean;
  sort_order: number;
  tx_count: number;
  // multi-mata uang (rekening asing saja): saldo dalam mata uang rekening
  currency?: string | null;
  balance_native?: number | string | null;
  initial_native?: number | string | null;
  initial_rate?: number | string | null;
  // alokasi Pocket (dihitung server)
  pockets_total: number;
  pocket_count: number;
  reserved_total: number;
  unallocated: number;
  overallocated: number;
  allocated_pct: number;
  default_alloc_method: AllocMethod;
}

export type AllocMethod = "direct" | "manual" | "unallocated";

export interface Pocket {
  id: string;
  account_id: string;
  name: string;
  icon: string;
  color: string;
  target_amount: number | null;
  balance: number;
  status?: "active" | "archived";
}

export interface CcReservation {
  id: string;
  credit_account_id: string;
  credit_account_name: string;
  transaction_id: string | null;
  source_account_id: string;
  source_account_name: string;
  source_pocket_id: string | null;
  source_pocket_name: string | null;
  amount: number;
  status: "held" | "used" | "released";
  payment_transfer_id: string | null;
  note: string | null;
  created_at: string;
  tx_description: string | null;
}

export interface Category {
  id: string;
  name: string;
  kind: "income" | "expense";
  icon: string;
  color: string;
  sort_order: number;
  default_key?: string | null;
  /** subkategori satu tingkat: id kategori induk (null/kosong = tingkat atas) */
  parent_id?: string | null;
}

export interface RecentTx {
  id: string;
  fx_currency?: string | null;
  fx_amount?: number | string | null;
  fx_rate?: number | string | null;
  kind: TxKind;
  amount: number;
  occurred_at: string;
  description: string | null;
  merchant: string | null;
  transfer_id: string | null;
  account_name: string;
  category_name: string | null;
  category_icon: string | null;
  category_color: string | null;
  created_by_name?: string | null;
}

export interface DashboardSummary {
  total_balance: number;
  income: number;
  expense: number;
  net: number;
  cash_in: number;
  cash_out: number;
  tx_count: number;
  savings_total: number;
  debt_payable: number;
  debt_receivable: number;
  unpaid_bills: number;
  unpaid_bills_count: number;
  granularity: "day" | "month";
  series: { bucket: string; income: number; expense: number }[];
  by_category: { id: string | null; name: string; color: string; icon: string; total: number; count: number }[];
  monthly: { month: string; income: number; expense: number }[];
  recent: RecentTx[];
}

/** Arah arus kas tiap jenis transaksi: +1 menambah saldo, -1 mengurangi. */
export const KIND_SIGN: Record<TxKind, 1 | -1> = {
  income: 1, transfer_in: 1, debt_in: 1, debt_collect: 1,
  expense: -1, transfer_out: -1, debt_out: -1, debt_repay: -1,
};

export const KIND_LABEL: Record<TxKind, MsgKey> = {
  income: "kind.income", expense: "kind.expense", transfer_in: "kind.transfer_in", transfer_out: "kind.transfer_out",
  debt_in: "kind.debt_in", debt_out: "kind.debt_out", debt_repay: "kind.debt_repay", debt_collect: "kind.debt_collect",
};

export interface TxDetail {
  id: string;
  /** multi-mata uang: nominal asli + kurs beku bila transaksi di rekening asing */
  fx_currency?: string | null;
  fx_amount?: number | string | null;
  fx_rate?: number | string | null;
  account_id: string;
  category_id: string | null;
  kind: TxKind;
  amount: number;
  occurred_at: string;
  description: string | null;
  note: string | null;
  payment_method: string | null;
  merchant: string | null;
  items: { name: string; qty: number; price: number }[] | null;
  source: "manual" | "voice" | "ocr" | "import" | "recurring" | "system" | "email";
  transfer_id: string | null;
  debt_id: string | null;
  account_name: string;
  account_color: string;
  category_name: string | null;
  category_icon: string | null;
  category_color: string | null;
  attachment_count: number;
  created_by_name?: string | null;
  alloc_method?: AllocMethod | null;
  alloc_pocket_id?: string | null;
  alloc_pocket_name?: string | null;
  alloc_amount?: number;
  alloc_overdraw?: boolean;
  alloc_at?: string | null;
  account_type?: AccountType;
  reserved_amount?: number;
  is_refund?: boolean;
}

export const PAYMENT_METHOD_LABEL: Record<string, MsgKey> = {
  cash: "pay.cash", debit: "pay.debit", credit: "pay.credit", transfer: "pay.transfer", qris: "pay.qris", ewallet: "pay.ewallet", other: "pay.other",
};
export const SOURCE_LABEL: Record<TxDetail["source"], MsgKey> = {
  manual: "src.manual", voice: "src.voice", ocr: "src.ocr", import: "src.import", recurring: "src.recurring", system: "src.system", email: "src.email",
};
