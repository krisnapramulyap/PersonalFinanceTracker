"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Inbox } from "lucide-react";
import { toast } from "sonner";
import { ReviewModal } from "@/components/review-modal";
import { useRef2 } from "@/components/forms";
import { Button, Card, CardTitle, ConfirmDialog, EmptyState, Field, Skeleton, Textarea } from "@/components/ui";
import { formatDateTime } from "@/lib/format";
import { useT } from "@/i18n/provider";
import { api } from "@/lib/api";
import { useDataChanged } from "@/lib/events";
import { formatDate, formatRupiah } from "@/lib/format";
import { findCategoryId } from "@/lib/category-keys";
import { toDateInput, toTimeInput } from "@/lib/periods";
import type { Draft } from "@/lib/drafts";
import type { Suggestion } from "@/lib/rules";
import { friendlyError } from "@/lib/utils";

interface DraftJson {
  kind: "expense" | "income"; amount: number; merchant: string | null; description: string; occurredAt: string;
  bank: string | null; reference: string | null; uncertain: boolean;
}
interface MailStatus { available: boolean; connected: boolean; email: string | null; status: string | null; last_sync_at: string | null; last_error: string | null }
interface Item {
  id: string; sender: string | null; subject: string | null; snippet: string | null; received_at: string;
  draft: DraftJson; status: "pending" | "accepted" | "dismissed";
  suggestion?: Suggestion | null;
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

  const [mail, setMail] = useState<MailStatus | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [disc, setDisc] = useState(false);
  const loadMail = useCallback(() => { api<{ gmail: MailStatus }>("/api/inbox/connect").then((r) => setMail(r.gmail)).catch(() => {}); }, []);
  useEffect(() => { loadMail(); }, [loadMail]);
  useEffect(() => {
    const f = new URLSearchParams(window.location.search).get("gmail");
    if (!f) return;
    const m: Record<string, "gm.ok" | "gm.denied" | "gm.failed" | "gm.off"> = { ok: "gm.ok", denied: "gm.denied", failed: "gm.failed", off: "gm.off" };
    if (m[f]) (f === "ok" ? toast.success : toast.error)(t(m[f]));
    window.history.replaceState(null, "", "/kotak-masuk");
  }, [t]);

  async function syncMail(quiet = false) {
    setSyncing(true);
    try {
      const r = await api<{ scanned: number; created: number }>("/api/inbox/sync", { method: "POST", body: {} });
      if (!quiet || r.created > 0) toast.success(t("gm.synced", { n: r.created, m: r.scanned }));
      load(); loadMail();
    } catch (e) { if (!quiet) toast.error(friendlyError(e)); loadMail(); } finally { setSyncing(false); }
  }
  // sinkron otomatis saat halaman dibuka bila sudah lama (>15 menit)
  useEffect(() => {
    if (mail?.connected && mail.status === "active" && (!mail.last_sync_at || Date.now() - new Date(mail.last_sync_at).getTime() > 15 * 60_000)) void syncMail(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mail?.connected, mail?.status]);
  async function disconnect() {
    setDisc(false);
    try { await api("/api/inbox/connect/gmail", { method: "DELETE" }); toast.success(t("gm.disconnected")); loadMail(); } catch (e) { toast.error(friendlyError(e)); }
  }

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
      kind: it.draft.kind, amount: it.draft.amount, description: it.suggestion?.note ?? it.draft.description,
      categoryId: it.suggestion?.category_id ?? findCategoryId(categories, null, it.draft.kind), accountId: it.suggestion?.account_id ?? accounts[0]?.id ?? "", toAccountId: "", person: "",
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
          <p className="text-xs text-slate-600 dark:text-slate-400">{t("inbox.connect")}</p>
          <Button onClick={add} loading={busy} disabled={text.trim().length < 10}>{t("inbox.add")}</Button>
        </div>
      </Card>
      <Card>
        <CardTitle>{t("gm.title")}</CardTitle>
        <p className="mb-3 text-sm text-slate-600 dark:text-slate-300">{t("gm.desc")}</p>
        {mail && !mail.available && !mail.connected && <p className="text-sm text-slate-600 dark:text-slate-400" data-testid="gm-unavailable">{t("gm.unavailable")}</p>}
        {mail?.available && !mail.connected && <a href="/api/inbox/connect/gmail" data-testid="gm-connect"><Button type="button">{t("gm.connect")}</Button></a>}
        {mail?.connected && (
          <div className="space-y-3" data-testid="gm-connected">
            <p className="text-sm font-medium">{t("gm.connected", { email: mail.email ?? "Gmail" })}</p>
            {mail.last_sync_at && <p className="text-xs text-slate-600 dark:text-slate-400">{t("gm.last", { when: formatDateTime(mail.last_sync_at) })}</p>}
            {mail.status === "needs_reauth" && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{t("gm.reauth")}</p>}
            <div className="flex flex-wrap gap-2">
              {mail.status === "needs_reauth" ? <a href="/api/inbox/connect/gmail"><Button type="button">{t("gm.reconnect")}</Button></a>
                : <Button onClick={() => syncMail()} loading={syncing} data-testid="gm-sync">{t("gm.sync")}</Button>}
              <Button variant="secondary" onClick={() => setDisc(true)} data-testid="gm-disconnect">{t("gm.disconnect")}</Button>
            </div>
          </div>
        )}
      </Card>
      <ConfirmDialog open={disc} danger title={t("gm.disconnect")} message={t("gm.confirmDisc")} confirmLabel={t("gm.disconnect")} onConfirm={disconnect} onCancel={() => setDisc(false)} />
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
                  {it.suggestion && it.status === "pending" && <p className="text-xs text-brand-700 dark:text-brand-300" data-testid="inbox-suggestion">{t("rl.suggested", { names: it.suggestion.rule_names.join(", ") })}</p>}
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
