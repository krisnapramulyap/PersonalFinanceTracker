"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Inbox } from "lucide-react";
import { toast } from "sonner";
import { ReviewModal } from "@/components/review-modal";
import { useRef2 } from "@/components/forms";
import { Button, Card, CardTitle, EmptyState, Field, Skeleton, Textarea } from "@/components/ui";
import { useT } from "@/i18n/provider";
import { api } from "@/lib/api";
import { useDataChanged } from "@/lib/events";
import { formatDate, formatRupiah } from "@/lib/format";
import { findCategoryId } from "@/lib/category-keys";
import { toDateInput, toTimeInput } from "@/lib/periods";
import type { Draft } from "@/lib/drafts";
import { friendlyError } from "@/lib/utils";

interface DraftJson {
  kind: "expense" | "income"; amount: number; merchant: string | null; description: string; occurredAt: string;
  bank: string | null; reference: string | null; uncertain: boolean;
}
interface Item {
  id: string; sender: string | null; subject: string | null; snippet: string | null; received_at: string;
  draft: DraftJson; status: "pending" | "accepted" | "dismissed";
}

export function InboxView() {
  const t = useT();
  const { accounts, categories } = useRef2();
  const [items, setItems] = useState<Item[] | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [review, setReview] = useState<Draft[]>([]);
  const [open, setOpen] = useState(false);

  const load = useCallback(() => {
    api<{ items: Item[] }>("/api/inbox").then((d) => setItems(d.items)).catch((e) => { toast.error(friendlyError(e)); setItems([]); });
  }, []);
  useEffect(() => { load(); }, [load]);
  useDataChanged(load);

  const pending = useMemo(() => (items ?? []).filter((i) => i.status === "pending").length, [items]);

  async function add() {
    setBusy(true);
    try {
      const r = await api<{ duplicate: boolean }>("/api/inbox", { method: "POST", body: { text } });
      toast.success(r.duplicate ? t("inbox.duplicate") : t("inbox.created"));
      setText(""); load();
    } catch (e) { toast.error(friendlyError(e)); } finally { setBusy(false); }
  }

  function startReview(it: Item) {
    const when = new Date(it.draft.occurredAt);
    const d: Draft = {
      key: it.id, // = client_ref → konfirmasi idempoten; status item diturunkan dari transaksi
      kind: it.draft.kind, amount: it.draft.amount, description: it.draft.description,
      categoryId: findCategoryId(categories, null, it.draft.kind), accountId: accounts[0]?.id ?? "", toAccountId: "", person: "",
      date: toDateInput(when), time: toTimeInput(when), merchant: it.draft.merchant ?? undefined, source: "email",
    };
    setReview([d]); setOpen(true);
  }

  async function dismiss(it: Item) {
    try { await api(`/api/inbox/${it.id}`, { method: "PATCH", body: { status: "dismissed" } }); toast.success(t("inbox.dismissed")); load(); }
    catch (e) { toast.error(friendlyError(e)); }
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold">{t("inbox.title")}</h1>
        <p className="text-sm text-muted">{t("inbox.desc")}</p>
      </div>
      <Card>
        <Field label={t("inbox.paste")} htmlFor="inbox-text" hint={t("inbox.pasteHint")}>
          <Textarea id="inbox-text" rows={5} value={text} onChange={(e) => setText(e.target.value)} />
        </Field>
        <div className="mt-3 flex items-center justify-between gap-3">
          <p className="text-xs text-muted">{t("inbox.connect")}</p>
          <Button onClick={add} loading={busy} disabled={text.trim().length < 10}>{t("inbox.add")}</Button>
        </div>
      </Card>
      <Card>
        <CardTitle>{pending > 0 ? t("inbox.pendingN", { n: pending }) : t("inbox.heading")}</CardTitle>
        {items === null ? <Skeleton className="h-16" /> : items.length === 0 ? (
          <EmptyState icon={<Inbox className="h-6 w-6" />} title={t("inbox.empty")} />
        ) : (
          <ul className="divide-y divide-border" data-testid="inbox-list">
            {items.map((it) => (
              <li key={it.id} className="flex flex-wrap items-center justify-between gap-2 py-3" data-testid="inbox-item">
                <div className="min-w-0">
                  <p className="truncate font-medium">{it.draft.merchant || it.draft.description}</p>
                  <p className="text-xs text-muted">
                    {it.draft.bank ? `${it.draft.bank} · ` : ""}{formatDate(it.draft.occurredAt)} · {it.draft.kind === "income" ? t("inbox.income") : t("inbox.expense")} · {formatRupiah(it.draft.amount)}
                  </p>
                  {it.draft.uncertain && it.status === "pending" && <p className="text-xs text-warning">{t("inbox.uncertain")}</p>}
                </div>
                {it.status === "pending" ? (
                  <div className="flex gap-2">
                    <Button variant="secondary" onClick={() => dismiss(it)}>{t("inbox.dismiss")}</Button>
                    <Button onClick={() => startReview(it)} disabled={accounts.length === 0}>{t("inbox.review")}</Button>
                  </div>
                ) : <span className="text-xs text-muted">{t("inbox.accepted")}</span>}
              </li>
            ))}
          </ul>
        )}
      </Card>
      <ReviewModal open={open} initial={review} accounts={accounts} categories={categories} heading={t("inbox.heading")} onClose={() => { setOpen(false); load(); }} />
    </div>
  );
}
