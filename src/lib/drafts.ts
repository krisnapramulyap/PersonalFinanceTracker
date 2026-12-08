import type { MsgKey } from "@/i18n/messages";
import { makeT, type TFn } from "@/i18n/translate";
import { getFormatLocale } from "@/lib/format";
import type { AccountBalance, Category } from "@/lib/types";
import type { QueuedTx } from "@/lib/offline";
import type { Ambiguity, DraftKind, ParsedItem } from "@/lib/nlp/parse";
import type { ParsedReceipt, ReceiptItem } from "@/lib/nlp/receipt";
import { toDateInput, toTimeInput } from "@/lib/periods";
import { newClientRef } from "@/lib/utils";
import { findCategoryId } from "@/lib/category-keys";

/** Satu transaksi hasil suara/foto yang menunggu konfirmasi pengguna. */
export interface Draft {
  key: string; // = client_ref: mencegah duplikat jika disimpan ulang
  kind: DraftKind;
  amount: number;
  description: string;
  categoryId: string;
  accountId: string;
  toAccountId: string;
  person: string;
  date: string;
  time: string;
  merchant?: string;
  items?: ReceiptItem[];
  paymentMethod?: string;
  source: "voice" | "ocr" | "email";
  error?: string;
  /** hal yang tak bisa dipastikan dari ketikan: harus dipilih pengguna sebelum disimpan */
  ambiguities?: Ambiguity[];
}

export const DRAFT_KIND_LABEL: Record<DraftKind, MsgKey> = {
  expense: "draft.expense", income: "draft.income", transfer: "draft.transfer",
  debt_payable: "draft.debt_payable", debt_receivable: "draft.debt_receivable",
  debt_repay: "draft.debt_repay", debt_collect: "draft.debt_collect",
};

const catIdByName = findCategoryId;

export function parsedToDrafts(items: ParsedItem[], accounts: AccountBalance[], cats: Category[], source: Draft["source"]): Draft[] {
  const first = accounts[0]?.id ?? "";
  return items.map((p) => {
    const toAcc = p.toAccountId ?? "";
    let from = p.accountId ?? "";
    if (p.kind === "transfer") from = from || accounts.find((a) => a.id !== toAcc)?.id || "";
    else from = from || first;
    return {
      key: newClientRef(),
      kind: p.kind,
      amount: p.amount,
      description: p.description,
      categoryId: p.kind === "income" || p.kind === "expense" ? catIdByName(cats, p.categoryName, p.kind) : "",
      accountId: from,
      toAccountId: toAcc,
      person: p.person ?? "",
      date: toDateInput(p.occurredAt),
      time: toTimeInput(p.occurredAt),
      source,
      ambiguities: p.ambiguities,
    };
  });
}

export function receiptToDraft(r: ParsedReceipt, accounts: AccountBalance[], cats: Category[], now = new Date()): Draft {
  const when = r.date ?? now;
  return {
    key: newClientRef(),
    kind: "expense",
    amount: r.total ?? 0,
    description: r.merchant ? makeT(getFormatLocale())("dv.shopAt", { merchant: r.merchant }) : "",
    categoryId: catIdByName(cats, r.categoryName, "expense"),
    accountId: accounts[0]?.id ?? "",
    toAccountId: "",
    person: "",
    date: toDateInput(when),
    time: toTimeInput(when),
    merchant: r.merchant ?? undefined,
    items: r.items.length ? r.items : undefined,
    paymentMethod: r.paymentMethod ?? undefined,
    source: "ocr",
  };
}

/** Validasi; mengembalikan pesan error atau null. */
export function validateDraft(d: Draft, t: TFn): string | null {
  if (!(d.amount > 0)) return t("dv.amountMissing");
  if (!d.accountId) return t("dv.pickAccount");
  if (d.kind === "transfer" && (!d.toAccountId || d.toAccountId === d.accountId)) return t("dv.diffAccount");
  if ((d.kind === "expense" || d.kind === "income") && !d.categoryId) return t("dv.pickCategory");
  if (d.kind.startsWith("debt_") && !d.person.trim()) return t("dv.person");
  if (Number.isNaN(new Date(`${d.date}T${d.time || "00:00"}`).getTime())) return t("dv.badDate");
  return null;
}

export function draftToQueued(d: Draft): QueuedTx {
  const occurred = new Date(`${d.date}T${d.time || "00:00"}`);
  const isDebt = d.kind.startsWith("debt_");
  return {
    client_ref: d.key,
    kind: d.kind,
    amount: d.amount,
    account_id: d.accountId,
    to_account_id: d.kind === "transfer" ? d.toAccountId : null,
    category_id: d.kind === "income" || d.kind === "expense" ? d.categoryId : null,
    fee: 0,
    occurred_at: occurred.toISOString(),
    description: d.description.trim() || null,
    note: null,
    payment_method: d.paymentMethod ?? null,
    source: d.source === "ocr" ? "ocr" : d.source === "email" ? "email" : "voice",
    merchant: d.merchant ?? null,
    items: d.items ?? null,
    person_name: isDebt ? d.person.trim() : null,
    created_at: new Date().toISOString(),
    attempts: 0,
  };
}
