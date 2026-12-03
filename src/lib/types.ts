import type { MsgKey } from "@/i18n/messages";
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
  default_key?: string | null;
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

export const KIND_LABEL: Record<TxKind, MsgKey> = {
  income: "kind.income", expense: "kind.expense", transfer_in: "kind.transfer_in", transfer_out: "kind.transfer_out",
  debt_in: "kind.debt_in", debt_out: "kind.debt_out", debt_repay: "kind.debt_repay", debt_collect: "kind.debt_collect",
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

export const PAYMENT_METHOD_LABEL: Record<string, MsgKey> = {
  cash: "pay.cash", debit: "pay.debit", credit: "pay.credit", transfer: "pay.transfer", qris: "pay.qris", ewallet: "pay.ewallet", other: "pay.other",
};
export const SOURCE_LABEL: Record<TxDetail["source"], MsgKey> = {
  manual: "src.manual", voice: "src.voice", ocr: "src.ocr", import: "src.import", recurring: "src.recurring", system: "src.system",
};
