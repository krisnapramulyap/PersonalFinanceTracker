export type TxKind =
  | "income" | "expense" | "transfer_in" | "transfer_out"
  | "debt_in" | "debt_out" | "debt_repay" | "debt_collect";

export type AccountType = "cash" | "bank" | "ewallet" | "savings" | "credit" | "other";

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
}

export interface Category {
  id: string;
  name: string;
  kind: "income" | "expense";
  icon: string;
  color: string;
  sort_order: number;
}

export interface RecentTx {
  id: string;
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

export const KIND_LABEL: Record<TxKind, string> = {
  income: "Pemasukan",
  expense: "Pengeluaran",
  transfer_in: "Transfer masuk",
  transfer_out: "Transfer keluar",
  debt_in: "Terima pinjaman",
  debt_out: "Beri pinjaman",
  debt_repay: "Bayar utang",
  debt_collect: "Terima pelunasan",
};

export interface TxDetail {
  id: string;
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
  source: "manual" | "voice" | "ocr" | "import" | "recurring" | "system";
  transfer_id: string | null;
  debt_id: string | null;
  account_name: string;
  account_color: string;
  category_name: string | null;
  category_icon: string | null;
  category_color: string | null;
  attachment_count: number;
}

export const PAYMENT_METHOD_LABEL: Record<string, string> = {
  cash: "Tunai", debit: "Kartu debit", credit: "Kartu kredit", transfer: "Transfer bank", qris: "QRIS", ewallet: "E-wallet", other: "Lainnya",
};
export const SOURCE_LABEL: Record<TxDetail["source"], string> = {
  manual: "Manual", voice: "Suara", ocr: "Foto struk", import: "Import mutasi", recurring: "Berulang", system: "Sistem",
};
