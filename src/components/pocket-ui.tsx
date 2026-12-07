"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { ArrowLeftRight, Minus, Pencil, Plus, SlidersHorizontal, Trash2 } from "lucide-react";
import { AmountField } from "@/components/forms";
import { ICONS, IconBadge } from "@/components/category-icon";
import { Button, ConfirmDialog, Field, Input, Modal, Select } from "@/components/ui";
import { useT } from "@/i18n/provider";
import type { MsgKey } from "@/i18n/messages";
import { api } from "@/lib/api";
import { emitDataChanged, useDataChanged } from "@/lib/events";
import { formatDate, formatDateTime, formatRupiah } from "@/lib/format";
import { toDateInput } from "@/lib/periods";
import { ccFunding } from "@/lib/credit";
import type { AccountBalance, AllocMethod, CcReservation, Pocket } from "@/lib/types";
import { cn, friendlyError } from "@/lib/utils";

const METHODS: { key: AllocMethod; short: MsgKey; label: MsgKey; desc: MsgKey }[] = [
  { key: "direct", short: "pk.m.directShort", label: "pk.m.direct", desc: "pk.m.directDesc" },
  { key: "manual", short: "pk.m.manualShort", label: "pk.m.manual", desc: "pk.m.manualDesc" },
  { key: "unallocated", short: "pk.m.unallocatedShort", label: "pk.m.unallocated", desc: "pk.m.unallocatedDesc" },
];
export const methodLabel = (m: AllocMethod): MsgKey => METHODS.find((x) => x.key === m)!.label;

const COLORS = ["#059669", "#0ea5e9", "#3b82f6", "#6366f1", "#8b5cf6", "#ec4899", "#ef4444", "#f97316", "#eab308", "#64748b"];
const POCKET_ICONS = ["wallet", "piggy-bank", "house", "plane", "car", "gift", "heart-pulse", "graduation-cap", "shopping-bag", "coffee", "gamepad", "star"];
const num = (v: unknown) => Number(v ?? 0);
/** Deskripsi riwayat: penanda sistem "auto:schedule" diterjemahkan sesuai bahasa. */
const descText = (d: string | null, tx: string | null, t: ReturnType<typeof useT>) => (d === "auto:schedule" ? t("pk.sch.auto") : d || tx || "");

/** Pemilih metode pengurangan alokasi pada pengeluaran dari rekening non-kartu-kredit. Ringkas, tombol segmen + satu baris keterangan. */
export function AllocationPicker({ account, pockets, amount, method, onMethod, pocketId, onPocket, overdraw, onOverdraw }: {
  account: AccountBalance; pockets: Pocket[]; amount: number; method: AllocMethod; onMethod: (m: AllocMethod) => void;
  pocketId: string; onPocket: (id: string) => void; overdraw: boolean; onOverdraw: (v: boolean) => void;
}) {
  const t = useT();
  const own = pockets.filter((p) => p.account_id === account.id);
  const sel = own.find((p) => p.id === pocketId);
  const unalloc = num(account.unallocated);
  const cur = METHODS.find((m) => m.key === method)!;
  return (
    <div className="space-y-2 rounded-xl border border-slate-200 p-3 dark:border-slate-700" data-testid="alloc-picker">
      <p className="text-sm font-medium text-slate-700 dark:text-slate-300">{t("pk.method.title")}</p>
      <div className="grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800" role="tablist">
        {METHODS.map((m) => (
          <button key={m.key} type="button" role="tab" aria-selected={method === m.key} data-testid={`alloc-${m.key}`} title={t(m.label)}
            onClick={() => onMethod(m.key)}
            className={cn("rounded-lg px-1 py-1.5 text-xs font-semibold", method === m.key ? "bg-white shadow-sm dark:bg-slate-700" : "text-slate-500")}>
            {t(m.short)}
          </button>
        ))}
      </div>
      <p className="text-xs text-slate-500">{t(cur.desc)}</p>
      {method === "direct" && (
        <Field label={t("pk.sourcePocket")} htmlFor="alloc-pocket"
          hint={sel ? t("pk.pocketBal", { amt: formatRupiah(sel.balance) }) : undefined}>
          <Select id="alloc-pocket" value={pocketId} onChange={(e) => onPocket(e.target.value)}>
            <option value="">{t("pk.pickPocket")}</option>
            {own.map((p) => <option key={p.id} value={p.id}>{p.name} · {formatRupiah(p.balance)}</option>)}
          </Select>
        </Field>
      )}
      {method === "direct" && sel && amount > num(sel.balance) && (
        <p className="text-xs font-medium text-warning" role="alert">{t("pk.pocketShort", { amt: formatRupiah(sel.balance) })}</p>
      )}
      {method === "unallocated" && (
        <>
          <p className="text-xs text-slate-500">{t("pk.unallocAvail", { amt: formatRupiah(unalloc) })}</p>
          {amount > unalloc && (
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-warning" role="alert">{t("pk.unallocShort", { amt: formatRupiah(Math.max(unalloc, 0)) })}</p>
              <label className="flex items-start gap-2 text-xs text-slate-600 dark:text-slate-300">
                <input type="checkbox" className="mt-0.5" checked={overdraw} onChange={(e) => onOverdraw(e.target.checked)} data-testid="alloc-overdraw" />
                <span>{t("pk.allowOver")}</span>
              </label>
            </div>
          )}
        </>
      )}
    </div>
  );
}

export interface ReserveLine { source_account_id: string; source_pocket_id: string | null; amount: number }

/** Penyisihan dana untuk pengeluaran kartu kredit: tidak / sebagian / seluruh / nanti. Menyisihkan BUKAN membayar kartu. */
export function ReservePicker({ amount, accounts, pockets, onChange }: {
  amount: number; accounts: AccountBalance[]; pockets: Pocket[]; onChange: (lines: ReserveLine[] | null, error: string | null) => void;
}) {
  const t = useT();
  const sources = accounts.filter((a) => a.type !== "credit" && a.is_active);
  const [mode, setMode] = useState<"none" | "partial" | "full" | "later">("none");
  const [part, setPart] = useState(0);
  const [accId, setAccId] = useState("");
  const [pocketId, setPocketId] = useState("");
  const acc = sources.find((a) => a.id === accId) ?? sources[0];
  const own = pockets.filter((p) => p.account_id === acc?.id);
  const sel = own.find((p) => p.id === pocketId);
  const take = mode === "full" ? amount : mode === "partial" ? part : 0;
  const avail = sel ? num(sel.balance) : num(acc?.unallocated);

  const error = useMemo(() => {
    if (take <= 0) return null;
    if (take > amount) return t("pk.cc.over");
    if (take > avail) return t("pk.cc.noFunds", { amt: formatRupiah(Math.max(avail, 0)) });
    return null;
  }, [take, amount, avail, t]);

  useEffect(() => {
    onChange(take > 0 && acc ? [{ source_account_id: acc.id, source_pocket_id: pocketId || null, amount: take }] : null, error);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [take, acc?.id, pocketId, error]);

  const modes = [["none", "pk.cc.none"], ["partial", "pk.cc.partial"], ["full", "pk.cc.full"], ["later", "pk.cc.later"]] as const;
  return (
    <div className="space-y-2 rounded-xl border border-slate-200 p-3 dark:border-slate-700" data-testid="reserve-picker">
      <p className="text-sm font-medium text-slate-700 dark:text-slate-300">{t("pk.cc.title")}</p>
      <div className="grid grid-cols-4 gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800" role="tablist">
        {modes.map(([k, l]) => (
          <button key={k} type="button" role="tab" aria-selected={mode === k} data-testid={`reserve-${k}`} onClick={() => setMode(k)}
            className={cn("rounded-lg px-1 py-1.5 text-xs font-semibold", mode === k ? "bg-white shadow-sm dark:bg-slate-700" : "text-slate-500")}>{t(l)}</button>
        ))}
      </div>
      <p className="text-xs text-slate-500">{mode === "later" ? t("pk.cc.laterHint") : t("pk.cc.hint")}</p>
      {(mode === "partial" || mode === "full") && (
        sources.length === 0 ? <p className="text-xs text-warning">{t("pk.cc.noSource")}</p> : (
          <div className="space-y-2">
            {mode === "partial" && <AmountField id="reserve-amount" label={t("pk.cc.amount")} value={part} onChange={setPart} />}
            <Field label={t("pk.cc.fromAcc")} htmlFor="reserve-acc">
              <Select id="reserve-acc" value={acc?.id ?? ""} onChange={(e) => { setAccId(e.target.value); setPocketId(""); }}>
                {sources.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </Select>
            </Field>
            <Field label={t("pk.cc.fromPocket")} htmlFor="reserve-pocket">
              <Select id="reserve-pocket" value={pocketId} onChange={(e) => setPocketId(e.target.value)}>
                <option value="">{t("pk.cc.fromUnalloc")} · {formatRupiah(Math.max(num(acc?.unallocated), 0))}</option>
                {own.map((p) => <option key={p.id} value={p.id}>{p.name} · {formatRupiah(p.balance)}</option>)}
              </Select>
            </Field>
            {error && <p className="text-xs font-medium text-warning" role="alert">{error}</p>}
          </div>
        )
      )}
    </div>
  );
}

/** Opsi tambahan pada transfer: alokasi ke Pocket tujuan, atau memakai dana yang disisihkan saat membayar kartu kredit. */
export function TransferExtras({ from, to, amount, accounts, pockets, destPocket, onDestPocket, reservationIds, onReservationIds }: {
  from: string; to: string; amount: number; accounts: AccountBalance[]; pockets: Pocket[];
  destPocket: string; onDestPocket: (id: string) => void; reservationIds: string[]; onReservationIds: (ids: string[]) => void;
}) {
  const t = useT();
  const dest = accounts.find((a) => a.id === to);
  const [held, setHeld] = useState<CcReservation[]>([]);
  const isCredit = dest?.type === "credit";
  useEffect(() => {
    onReservationIds([]);
    setHeld([]);
    if (!isCredit || !to) return;
    api<{ reservations: CcReservation[] }>("/api/reservations", { query: { credit: to, source: from, status: "held" } })
      .then((r) => setHeld(r.reservations)).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isCredit, to, from]);
  const own = pockets.filter((p) => p.account_id === to);
  const chosen = held.filter((r) => reservationIds.includes(r.id)).reduce((s, r) => s + num(r.amount), 0);

  if (isCredit) {
    if (!held.length) return null;
    return (
      <div className="space-y-2 rounded-xl border border-slate-200 p-3 dark:border-slate-700" data-testid="use-reservations">
        <p className="text-sm font-medium">{t("pk.tf.useRes")}</p>
        <p className="text-xs text-slate-500">{t("pk.tf.useResHint")}</p>
        {held.map((r) => (
          <label key={r.id} className="flex items-start gap-2 text-sm">
            <input type="checkbox" className="mt-1" checked={reservationIds.includes(r.id)}
              onChange={(e) => onReservationIds(e.target.checked ? [...reservationIds, r.id] : reservationIds.filter((x) => x !== r.id))} />
            <span className="min-w-0 flex-1">
              <span className="block font-medium tabular">{formatRupiah(r.amount)}</span>
              <span className="block truncate text-xs text-slate-500">{t("pk.cc.fromLine", { acc: r.source_account_name, src: r.source_pocket_name ?? t("pk.cc.fromUnalloc") })}</span>
            </span>
          </label>
        ))}
        {chosen > 0 && <p className="text-xs text-slate-500">{t("pk.tf.resTotal", { amt: formatRupiah(chosen) })}</p>}
        {chosen > amount && amount > 0 && <p className="text-xs font-medium text-warning" role="alert">{t("pk.tf.resOver")}</p>}
      </div>
    );
  }
  if (!to || own.length === 0) return null;
  return (
    <Field label={t("pk.tf.destPocket")} htmlFor="tf-dest-pocket">
      <Select id="tf-dest-pocket" value={destPocket} onChange={(e) => onDestPocket(e.target.value)}>
        <option value="">{t("pk.tf.destNone")}</option>
        {own.map((p) => <option key={p.id} value={p.id}>{p.name} · {formatRupiah(p.balance)}</option>)}
      </Select>
    </Field>
  );
}

/** Tambah / ubah Pocket. */
export function PocketForm({ accountId, value, onClose, onSaved }: {
  accountId: string; value: Partial<Pocket> | null; onClose: () => void; onSaved: () => void;
}) {
  const t = useT();
  const [name, setName] = useState("");
  const [icon, setIcon] = useState("wallet");
  const [color, setColor] = useState(COLORS[0]);
  const [target, setTarget] = useState(0);
  const [initial, setInitial] = useState(0);
  const [saving, setSaving] = useState(false);
  const editing = !!value?.id;
  useEffect(() => {
    if (!value) return;
    setName(value.name ?? ""); setIcon(value.icon ?? "wallet"); setColor(value.color ?? COLORS[0]);
    setTarget(num(value.target_amount)); setInitial(0);
  }, [value]);

  async function save() {
    if (!name.trim()) return toast.error(t("pk.nameRequired"));
    setSaving(true);
    try {
      if (editing) await api(`/api/pockets/${value!.id}`, { method: "PATCH", body: { name: name.trim(), icon, color, target_amount: target > 0 ? target : null } });
      else await api("/api/pockets", { body: { account_id: accountId, name: name.trim(), icon, color, target_amount: target > 0 ? target : null, initial_amount: initial } });
    } catch (e) { setSaving(false); return toast.error(friendlyError(e)); }
    setSaving(false);
    toast.success(t("pk.saved"));
    emitDataChanged();
    onSaved();
  }
  return (
    <Modal open={!!value} onClose={onClose} title={editing ? t("pk.form.edit") : t("pk.form.new")}>
      <div className="space-y-4">
        <Field label={t("pk.name")} htmlFor="pk-name"><Input id="pk-name" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} placeholder={t("pk.namePh")} autoFocus /></Field>
        <AmountField id="pk-target" label={t("pk.target")} value={target} onChange={setTarget} />
        {!editing && <AmountField id="pk-initial" label={t("pk.initial")} value={initial} onChange={setInitial} hint={t("pk.initialHint")} />}
        <div>
          <p className="mb-2 text-sm font-medium">{t("pk.icon")}</p>
          <div className="flex flex-wrap gap-2">
            {POCKET_ICONS.filter((i) => ICONS[i]).map((i) => (
              <button key={i} type="button" onClick={() => setIcon(i)} aria-label={i} aria-pressed={icon === i}
                className={cn("rounded-xl p-0.5", icon === i && "ring-2 ring-brand-500")}><IconBadge icon={i} color={color} size="sm" /></button>
            ))}
          </div>
        </div>
        <div>
          <p className="mb-2 text-sm font-medium">{t("pk.color")}</p>
          <div className="flex flex-wrap gap-2">
            {COLORS.map((c) => (
              <button key={c} type="button" onClick={() => setColor(c)} aria-label={c} aria-pressed={color === c}
                className={cn("h-8 w-8 rounded-full border-2", color === c ? "border-slate-900 dark:border-white" : "border-transparent")} style={{ background: c }} />
            ))}
          </div>
        </div>
        <Button className="w-full" onClick={save} loading={saving}>{t("common.save")}</Button>
      </div>
    </Modal>
  );
}

interface Movement { id: string; movement_type: string; amount: number; description: string | null; created_at: string; tx_description: string | null }

/** Detail Pocket: saldo, progres target, tambah/kurangi/pindah alokasi, riwayat, ubah, hapus. */
export function PocketDetail({ pocket, siblings, unallocated, onClose, onEdit }: {
  pocket: Pocket | null; siblings: Pocket[]; unallocated: number; onClose: () => void; onEdit: (p: Pocket) => void;
}) {
  const t = useT();
  const [mode, setMode] = useState<"in" | "out" | "move" | null>(null);
  const [amount, setAmount] = useState(0);
  const [note, setNote] = useState("");
  const [toId, setToId] = useState("");
  const [busy, setBusy] = useState(false);
  const [moves, setMoves] = useState<Movement[]>([]);
  const [confirmDel, setConfirmDel] = useState(false);
  const id = pocket?.id;
  const others = siblings.filter((p) => p.id !== id);

  const loadMoves = useCallback(() => {
    if (!id) return;
    api<{ movements: Movement[] }>(`/api/pockets/${id}`).then((r) => setMoves(r.movements)).catch(() => {});
  }, [id]);
  useEffect(() => { setMode(null); setAmount(0); setNote(""); setToId(""); loadMoves(); }, [id, loadMoves, pocket?.balance]);

  if (!pocket) return null;
  const bal = num(pocket.balance);
  const target = num(pocket.target_amount);
  const pct = target > 0 ? Math.min(100, Math.round((bal / target) * 100)) : 0;

  async function submit() {
    if (!pocket || amount <= 0) return;
    setBusy(true);
    try {
      if (mode === "move") await api("/api/pockets/move", { body: { from_pocket_id: pocket.id, to_pocket_id: toId, amount, description: note.trim() || null } });
      else await api(`/api/pockets/${pocket.id}/allocate`, { body: { direction: mode, amount, description: note.trim() || null } });
    } catch (e) { setBusy(false); return toast.error(friendlyError(e)); }
    setBusy(false);
    toast.success(mode === "move" ? t("pk.moved") : t("pk.done"));
    setMode(null); setAmount(0); setNote("");
    emitDataChanged();
  }
  async function remove() {
    if (!pocket) return;
    setBusy(true);
    try {
      const r = await api<{ result: string }>(`/api/pockets/${pocket.id}`, { method: "DELETE", query: { release: 1 } });
      toast.success(r.result === "archived" ? t("pk.archived") : t("pk.deleted"));
    } catch (e) { setBusy(false); setConfirmDel(false); return toast.error(friendlyError(e)); }
    setBusy(false); setConfirmDel(false);
    emitDataChanged();
    onClose();
  }

  return (
    <>
      <Modal open onClose={onClose} title={t("pk.detail")}>
        <div className="space-y-4" data-testid="pocket-detail">
          <div className="flex items-center gap-3">
            <IconBadge icon={pocket.icon} color={pocket.color} size="lg" />
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold">{pocket.name}</p>
              <p className="text-xs text-slate-500">{t("pk.balance")}</p>
              <p className="tabular text-2xl font-bold" data-testid="pocket-balance">{formatRupiah(bal)}</p>
            </div>
            <button onClick={() => onEdit(pocket)} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800" aria-label={t("pk.edit")}><Pencil className="h-4 w-4" /></button>
          </div>
          {target > 0 && (
            <div>
              <div className="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"><div className="h-full rounded-full bg-brand-600" style={{ width: `${pct}%` }} /></div>
              <p className="mt-1 text-xs text-slate-500">{t("pk.progress", { pct, amt: formatRupiah(target) })}</p>
            </div>
          )}
          <div className="grid grid-cols-3 gap-2">
            <Button variant="secondary" className="px-2" onClick={() => setMode("in")} data-testid="pk-in"><Plus className="h-4 w-4" /><span className="truncate text-xs">{t("pk.addFunds")}</span></Button>
            <Button variant="secondary" className="px-2" onClick={() => setMode("out")} disabled={bal <= 0} data-testid="pk-out"><Minus className="h-4 w-4" /><span className="truncate text-xs">{t("pk.removeFunds")}</span></Button>
            <Button variant="secondary" className="px-2" onClick={() => setMode("move")} disabled={bal <= 0 || others.length === 0} data-testid="pk-move"><ArrowLeftRight className="h-4 w-4" /><span className="truncate text-xs">{t("pk.moveFunds")}</span></Button>
          </div>
          {mode && (
            <div className="space-y-3 rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60">
              {mode === "move" && (
                <Field label={t("pk.moveTo")} htmlFor="pk-move-to">
                  <Select id="pk-move-to" value={toId} onChange={(e) => setToId(e.target.value)}>
                    <option value="">{t("pk.pickPocket")}</option>
                    {others.map((p) => <option key={p.id} value={p.id}>{p.name} · {formatRupiah(p.balance)}</option>)}
                  </Select>
                </Field>
              )}
              <AmountField id="pk-amount" label={t("pk.allocAmount")} value={amount} onChange={setAmount}
                hint={mode === "in" ? t("pk.allocInHint", { amt: formatRupiah(Math.max(unallocated, 0)) }) : mode === "out" ? t("pk.allocOutHint") : undefined} />
              <Field label={t("pk.allocNote")} htmlFor="pk-note"><Input id="pk-note" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
              <div className="grid grid-cols-2 gap-2">
                <Button variant="secondary" onClick={() => setMode(null)}>{t("common.cancel")}</Button>
                <Button onClick={submit} loading={busy} disabled={amount <= 0 || (mode === "move" && !toId)} data-testid="pk-submit">{t("common.save")}</Button>
              </div>
            </div>
          )}
          <div>
            <p className="mb-1.5 text-sm font-semibold">{t("pk.history")}</p>
            {moves.length === 0 ? <p className="text-xs text-slate-500">{t("pk.noHistory")}</p> : (
              <ul className="divide-y divide-slate-100 rounded-xl border border-slate-100 text-sm dark:divide-slate-800 dark:border-slate-800">
                {moves.map((m) => (
                  <li key={m.id} className="flex items-center justify-between gap-3 px-3 py-2">
                    <div className="min-w-0">
                      <p className="truncate font-medium">{t(`pk.mv.${m.movement_type}` as MsgKey)}</p>
                      <p className="truncate text-xs text-slate-500">{formatDateTime(m.created_at)}{(m.description || m.tx_description) && ` · ${descText(m.description, m.tx_description, t)}`}</p>
                    </div>
                    <p className={cn("tabular shrink-0 font-semibold", num(m.amount) > 0 ? "text-income dark:text-income-dark" : "text-expense dark:text-expense-dark")}>
                      {num(m.amount) > 0 ? "+" : "−"}{formatRupiah(Math.abs(num(m.amount)))}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <Button variant="secondary" className="w-full text-red-600" onClick={() => setConfirmDel(true)} data-testid="pk-delete"><Trash2 className="h-4 w-4" /> {t("pk.delete")}</Button>
        </div>
      </Modal>
      <ConfirmDialog open={confirmDel} danger loading={busy} title={t("pk.delTitle", { name: pocket.name })} confirmLabel={t("pk.delete")}
        message={bal > 0 ? t("pk.delBal", { amt: formatRupiah(bal) }) : t("pk.delEmpty")} onConfirm={remove} onCancel={() => setConfirmDel(false)} />
    </>
  );
}

/** Ringkasan alokasi satu rekening + banner kelebihan alokasi. */
export function AllocationSummary({ account }: { account: AccountBalance }) {
  const t = useT();
  const over = num(account.overallocated);
  return (
    <div className="space-y-3" data-testid="alloc-summary">
      {over > 0 && (
        <div className="rounded-xl border border-orange-200 bg-orange-50 p-3 text-sm text-orange-800 dark:border-orange-900 dark:bg-orange-950/40 dark:text-orange-200" role="alert" data-testid="over-banner">
          <p className="font-semibold">{t("pk.over.title")}</p>
          <p className="mt-0.5 text-xs">{t("pk.over.desc", { amt: formatRupiah(over) })}</p>
        </div>
      )}
      <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
        <Mini label={t("pk.actual")} value={account.balance} />
        <Mini label={t("pk.allocated")} value={account.pockets_total} testid="sum-allocated" />
        <Mini label={t("pk.unallocated")} value={account.unallocated} testid="sum-unallocated" tone={num(account.unallocated) < 0 ? "text-expense dark:text-expense-dark" : undefined} />
        <Mini label={t("pk.reserved")} value={account.reserved_total} />
      </dl>
      <div>
        <div className="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"><div className="h-full rounded-full bg-brand-600" style={{ width: `${Math.min(100, Math.max(0, num(account.allocated_pct)))}%` }} /></div>
        <p className="mt-1 text-xs text-slate-500">{t("pk.count", { n: account.pocket_count })} · {t("pk.pct", { pct: Math.round(num(account.allocated_pct)) })}</p>
      </div>
    </div>
  );
}

function Mini({ label, value, tone, testid }: { label: string; value: number; tone?: string; testid?: string }) {
  return (
    <div className="min-w-0">
      <dt className="truncate text-xs text-slate-500">{label}</dt>
      <dd className={cn("tabular truncate font-semibold", tone)} data-testid={testid}>{formatRupiah(value)}</dd>
    </div>
  );
}

/** Daftar Pocket satu rekening, tombol Tambah, metode bawaan, dan riwayat alokasi. */
export function PocketsSection({ account, pockets, onChanged }: { account: AccountBalance; pockets: Pocket[]; onChanged: () => void }) {
  const t = useT();
  const [form, setForm] = useState<Partial<Pocket> | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [editor, setEditor] = useState(false);
  const open = pockets.find((p) => p.id === openId) ?? null;

  async function setDefault(m: AllocMethod) {
    try {
      await api(`/api/accounts/${account.id}`, { method: "PATCH", body: { default_alloc_method: m } });
      toast.success(t("pk.defaultSaved"));
      emitDataChanged(); onChanged();
    } catch (e) { toast.error(friendlyError(e)); }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="px-1 text-sm font-semibold text-slate-600 dark:text-slate-300">{t("pk.title")}</h2>
        <div className="flex gap-2">
          {pockets.length > 0 && <Button variant="secondary" className="h-9 px-3" onClick={() => setEditor(true)} data-testid="set-alloc"><SlidersHorizontal className="h-4 w-4" /> {t("pk.set.btn")}</Button>}
          <Button className="h-9 px-3" onClick={() => setForm({})} data-testid="add-pocket"><Plus className="h-4 w-4" /> {t("pk.add")}</Button>
        </div>
      </div>
      {pockets.length === 0 ? (
        <p className="rounded-xl bg-slate-50 p-4 text-center text-xs text-slate-500 dark:bg-slate-800/60">{t("pk.emptyDesc")}</p>
      ) : (
        <ul className="grid gap-2 sm:grid-cols-2">
          {pockets.map((p) => {
            const target = num(p.target_amount);
            return (
              <li key={p.id}>
                <button onClick={() => setOpenId(p.id)} data-testid="pocket-card"
                  className="flex w-full items-center gap-3 rounded-xl border border-slate-200 p-3 text-left hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800/50">
                  <IconBadge icon={p.icon} color={p.color} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{p.name}</p>
                    {target > 0 && <p className="truncate text-xs text-slate-500">{t("pk.progress", { pct: Math.min(100, Math.round((num(p.balance) / target) * 100)), amt: formatRupiah(target) })}</p>}
                  </div>
                  <p className="tabular shrink-0 text-sm font-semibold">{formatRupiah(p.balance)}</p>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <Field label={t("pk.defaultMethod")} htmlFor="default-method" hint={t("pk.defaultMethodHint")}>
        <Select id="default-method" value={account.default_alloc_method} onChange={(e) => setDefault(e.target.value as AllocMethod)}>
          {METHODS.map((m) => <option key={m.key} value={m.key}>{t(m.label)}</option>)}
        </Select>
      </Field>
      <AllocationHistory accountId={account.id} />
      <SchedulesSection account={account} pockets={pockets} />
      <AllocationEditor open={editor} account={account} pockets={pockets} onClose={() => setEditor(false)} />
      <PocketForm accountId={account.id} value={form} onClose={() => setForm(null)} onSaved={() => { setForm(null); onChanged(); }} />
      <PocketDetail pocket={open} siblings={pockets} unallocated={num(account.unallocated)} onClose={() => setOpenId(null)} onEdit={(p) => { setForm(p); }} />
    </div>
  );
}

interface HistRow { id: string; movement_type: string; amount: number; description: string | null; created_at: string; pocket_name: string; tx_description: string | null }

/** Riwayat penyesuaian alokasi, terpisah dari riwayat transaksi. */
export function AllocationHistory({ accountId }: { accountId: string }) {
  const t = useT();
  const [scope, setScope] = useState<"all" | "manual" | "transaction" | "reservation">("all");
  const [rows, setRows] = useState<HistRow[]>([]);
  const [total, setTotal] = useState(0);
  const load = useCallback((offset = 0) => {
    api<{ rows: HistRow[]; total: number }>("/api/allocations/history", { query: { account: accountId, scope, limit: 20, offset } })
      .then((r) => { setRows((cur) => (offset ? [...cur, ...r.rows] : r.rows)); setTotal(r.total); }).catch(() => {});
  }, [accountId, scope]);
  useEffect(() => { load(); }, [load]);
  useDataChanged(() => load());
  const scopes = ["all", "manual", "transaction", "reservation"] as const;
  return (
    <div className="space-y-2" data-testid="alloc-history">
      <h3 className="px-1 text-sm font-semibold text-slate-600 dark:text-slate-300">{t("pk.histTitle")}</h3>
      <div className="flex flex-wrap gap-1.5">
        {scopes.map((s) => (
          <button key={s} onClick={() => setScope(s)} aria-pressed={scope === s}
            className={cn("rounded-full px-3 py-1 text-xs font-semibold", scope === s ? "bg-brand-700 text-white" : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300")}>{t(`pk.scope.${s}` as MsgKey)}</button>
        ))}
      </div>
      {rows.length === 0 ? <p className="text-xs text-slate-500">{t("pk.histEmpty")}</p> : (
        <ul className="divide-y divide-slate-100 rounded-xl border border-slate-100 text-sm dark:divide-slate-800 dark:border-slate-800">
          {rows.map((m) => (
            <li key={m.id} className="flex items-center justify-between gap-3 px-3 py-2">
              <div className="min-w-0">
                <p className="truncate font-medium">{t(`pk.mv.${m.movement_type}` as MsgKey)} · {m.pocket_name}</p>
                <p className="truncate text-xs text-slate-500">{formatDateTime(m.created_at)}{(m.description || m.tx_description) && ` · ${descText(m.description, m.tx_description, t)}`}</p>
              </div>
              <p className={cn("tabular shrink-0 font-semibold", num(m.amount) > 0 ? "text-income dark:text-income-dark" : "text-expense dark:text-expense-dark")}>
                {num(m.amount) > 0 ? "+" : "−"}{formatRupiah(Math.abs(num(m.amount)))}
              </p>
            </li>
          ))}
        </ul>
      )}
      {rows.length < total && <Button variant="secondary" className="w-full" onClick={() => load(rows.length)}>{t("pk.loadMore")}</Button>}
    </div>
  );
}

/** Detail kartu kredit: dana yang disisihkan + tombol Sisihkan dana. */
export function ReservationsSection({ account, accounts, pockets }: { account: AccountBalance; accounts: AccountBalance[]; pockets: Pocket[] }) {
  const t = useT();
  const [all, setAll] = useState<CcReservation[]>([]);
  const [adding, setAdding] = useState(false);
  const load = useCallback(() => {
    api<{ reservations: CcReservation[] }>("/api/reservations", { query: { credit: account.id, status: "all" } })
      .then((r) => setAll(r.reservations)).catch(() => {});
  }, [account.id]);
  const held = all.filter((r) => r.status === "held");
  const past = all.filter((r) => r.status !== "held");
  useEffect(() => { load(); }, [load]);
  useDataChanged(() => load());
  const total = held.reduce((s, r) => s + num(r.amount), 0);
  const f = ccFunding(num(account.balance), total);

  async function release(id: string) {
    try { await api(`/api/reservations/${id}`, { method: "DELETE" }); } catch (e) { return toast.error(friendlyError(e)); }
    toast.success(t("pk.cc.released")); emitDataChanged(); load();
  }
  return (
    <div className="space-y-3" data-testid="reservations">
      <div className="flex items-center justify-between gap-2">
        <h2 className="px-1 text-sm font-semibold text-slate-600 dark:text-slate-300">{t("pk.cc.heldTitle")}</h2>
        <Button className="h-9 px-3" onClick={() => setAdding(true)} data-testid="add-reservation"><Plus className="h-4 w-4" /> {t("pk.cc.add")}</Button>
      </div>
      <div data-testid="cc-funding" className="grid grid-cols-3 gap-3 border-b border-slate-100 pb-3 text-sm dark:border-slate-800">
        <div className="min-w-0"><p className="truncate text-xs text-slate-500">{t("pk.cc.outstanding")}</p><p data-testid="cc-outstanding" className="tabular truncate font-semibold">{formatRupiah(f.outstanding)}</p></div>
        <div className="min-w-0"><p className="truncate text-xs text-slate-500">{t("pk.cc.reserved")}</p><p data-testid="cc-reserved" className="tabular truncate font-semibold">{formatRupiah(f.reserved)}</p></div>
        <div className="min-w-0"><p className="truncate text-xs text-slate-500">{t("pk.cc.unreserved")}</p><p data-testid="cc-unreserved" className="tabular truncate font-semibold">{formatRupiah(f.unreserved)}</p></div>
        <div className="col-span-3">
          <div role="progressbar" aria-label={t("pk.cc.coverage", { pct: f.coveragePct })} aria-valuemin={0} aria-valuemax={100} aria-valuenow={f.coveragePct} className="h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"><div className="h-full rounded-full bg-brand-500" style={{ width: `${f.coveragePct}%` }} /></div>
          <p data-testid="cc-coverage" className="mt-1.5 text-xs text-slate-500">{t("pk.cc.coverage", { pct: f.coveragePct })}{f.excess > 0 ? ` · ${t("pk.cc.excess", { amt: formatRupiah(f.excess) })}` : ""}</p>
        </div>
      </div>
      <p className="text-xs text-slate-500">{t("pk.cc.hint")}</p>
      {held.length === 0 ? <p className="text-xs text-slate-500">{t("pk.cc.noneHeld")}</p> : (
        <>
          <p className="text-sm font-semibold tabular">{t("pk.cc.heldTotal", { amt: formatRupiah(total) })}</p>
          <ul className="divide-y divide-slate-100 rounded-xl border border-slate-100 text-sm dark:divide-slate-800 dark:border-slate-800">
            {held.map((r) => (
              <li key={r.id} className="flex items-center gap-3 px-3 py-2">
                <div className="min-w-0 flex-1">
                  <p className="tabular font-semibold">{formatRupiah(r.amount)}</p>
                  <p className="truncate text-xs text-slate-500">{t("pk.cc.fromLine", { acc: r.source_account_name, src: r.source_pocket_name ?? t("pk.cc.fromUnalloc") })}{r.tx_description && ` · ${t("pk.cc.forTx", { tx: r.tx_description })}`}</p>
                </div>
                <Button variant="secondary" className="h-9 px-3 text-xs" onClick={() => release(r.id)}>{t("pk.cc.release")}</Button>
              </li>
            ))}
          </ul>
        </>
      )}
      {past.length > 0 && (
        <div data-testid="cc-history">
          <h3 className="mt-2 text-xs font-semibold uppercase tracking-wide text-slate-500">{t("pk.cc.history")}</h3>
          <ul className="divide-y divide-slate-100 text-sm dark:divide-slate-800">
            {past.slice(0, 20).map((r) => (
              <li key={r.id} className="flex items-center gap-3 py-2">
                <div className="min-w-0 flex-1">
                  <p className="tabular font-medium">{formatRupiah(r.amount)}</p>
                  <p className="truncate text-xs text-slate-500">{formatDate(r.created_at)} · {t("pk.cc.fromLine", { acc: r.source_account_name, src: r.source_pocket_name ?? t("pk.cc.fromUnalloc") })}</p>
                </div>
                <span className="text-xs text-slate-500">{r.status === "used" ? t("pk.cc.st.used") : t("pk.cc.st.released")}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <ReservationForm open={adding} credit={account} accounts={accounts} pockets={pockets} onClose={() => setAdding(false)} onSaved={() => { setAdding(false); load(); }} />
    </div>
  );
}

function ReservationForm({ open, credit, accounts, pockets, onClose, onSaved }: {
  open: boolean; credit: AccountBalance; accounts: AccountBalance[]; pockets: Pocket[]; onClose: () => void; onSaved: () => void;
}) {
  const t = useT();
  const sources = accounts.filter((a) => a.type !== "credit" && a.is_active);
  const [accId, setAccId] = useState("");
  const [pocketId, setPocketId] = useState("");
  const [amount, setAmount] = useState(0);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) { setAccId(sources[0]?.id ?? ""); setPocketId(""); setAmount(0); setNote(""); } /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [open]);
  const own = pockets.filter((p) => p.account_id === accId);
  async function save() {
    if (!accId || amount <= 0) return;
    setBusy(true);
    try {
      await api("/api/reservations", { body: { credit_account_id: credit.id, source_account_id: accId, source_pocket_id: pocketId || null, amount, note: note.trim() || null } });
    } catch (e) { setBusy(false); return toast.error(friendlyError(e)); }
    setBusy(false);
    toast.success(t("pk.cc.created")); emitDataChanged(); onSaved();
  }
  return (
    <Modal open={open} onClose={onClose} title={t("pk.cc.add")}>
      <div className="space-y-4">
        <p className="text-xs text-slate-500">{t("pk.cc.hint")}</p>
        <Field label={t("pk.cc.fromAcc")} htmlFor="rf-acc">
          <Select id="rf-acc" value={accId} onChange={(e) => { setAccId(e.target.value); setPocketId(""); }}>
            {sources.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </Select>
        </Field>
        <Field label={t("pk.cc.fromPocket")} htmlFor="rf-pocket">
          <Select id="rf-pocket" value={pocketId} onChange={(e) => setPocketId(e.target.value)}>
            <option value="">{t("pk.cc.fromUnalloc")} · {formatRupiah(Math.max(num(accounts.find((a) => a.id === accId)?.unallocated), 0))}</option>
            {own.map((p) => <option key={p.id} value={p.id}>{p.name} · {formatRupiah(p.balance)}</option>)}
          </Select>
        </Field>
        <AmountField id="rf-amount" label={t("pk.cc.amount")} value={amount} onChange={setAmount} />
        <Field label={t("pk.cc.note")} htmlFor="rf-note"><Input id="rf-note" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
        <Button className="w-full" onClick={save} loading={busy} disabled={amount <= 0 || !accId} data-testid="rf-save">{t("common.save")}</Button>
      </div>
    </Modal>
  );
}

/** Atur alokasi semua Pocket satu rekening sekaligus: pindahkan dari saldo utama (belum dialokasikan) atau atur manual. */
export function AllocationEditor({ open, account, pockets, onClose }: { open: boolean; account: AccountBalance; pockets: Pocket[]; onClose: () => void }) {
  const t = useT();
  const [vals, setVals] = useState<Record<string, number>>({});
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (open) { setVals(Object.fromEntries(pockets.map((p) => [p.id, num(p.balance)]))); setNote(""); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  const delta = pockets.reduce((s, p) => s + ((vals[p.id] ?? num(p.balance)) - num(p.balance)), 0);
  const remaining = Math.round((num(account.unallocated) - delta) * 100) / 100;
  const changed = pockets.filter((p) => (vals[p.id] ?? num(p.balance)) !== num(p.balance));
  const over = remaining < 0;

  async function save() {
    if (!changed.length) return toast.info(t("pk.set.none"));
    setBusy(true);
    try {
      await api("/api/pockets/set", { body: { account_id: account.id, items: changed.map((p) => ({ pocket_id: p.id, balance: vals[p.id] })), description: note.trim() || null } });
    } catch (e) { setBusy(false); return toast.error(friendlyError(e)); }
    setBusy(false);
    toast.success(t("pk.set.saved", { n: changed.length }));
    emitDataChanged();
    onClose();
  }
  return (
    <Modal open={open} onClose={onClose} title={t("pk.set.title")}>
      <div className="space-y-4" data-testid="alloc-editor">
        <p className="text-xs text-slate-500">{t("pk.set.hint")}</p>
        <div className={cn("flex items-center justify-between rounded-xl px-3 py-2 text-sm font-semibold", over ? "bg-orange-50 text-orange-800 dark:bg-orange-950/40 dark:text-orange-200" : "bg-slate-50 dark:bg-slate-800/60")}>
          <span>{t("pk.set.remaining")}</span>
          <span className="tabular" data-testid="editor-remaining">{formatRupiah(remaining)}</span>
        </div>
        {pockets.map((p) => {
          const v = vals[p.id] ?? num(p.balance);
          return (
            <div key={p.id} className="space-y-1.5">
              <div className="flex items-center gap-2">
                <IconBadge icon={p.icon} color={p.color} size="sm" />
                <p className="min-w-0 flex-1 truncate text-sm font-medium">{p.name}</p>
                <p className="shrink-0 text-xs text-slate-500">{t("pk.set.current", { amt: formatRupiah(p.balance) })}</p>
              </div>
              <div className="flex items-end gap-2">
                <div className="min-w-0 flex-1"><AmountField id={`ed-${p.id}`} label={t("pk.set.newBal")} value={v} onChange={(n) => setVals((c) => ({ ...c, [p.id]: n }))} /></div>
                <Button variant="secondary" className="h-11 px-3 text-xs" disabled={remaining <= 0} onClick={() => setVals((c) => ({ ...c, [p.id]: v + Math.max(remaining, 0) }))} data-testid={`fill-${p.name}`}>{t("pk.set.all")}</Button>
                <Button variant="ghost" className="h-11 px-3 text-xs" disabled={v === num(p.balance)} onClick={() => setVals((c) => ({ ...c, [p.id]: num(p.balance) }))}>{t("pk.set.reset")}</Button>
              </div>
            </div>
          );
        })}
        {over && <p className="text-xs font-medium text-warning" role="alert">{t("pk.set.over")}</p>}
        <Field label={t("pk.set.note")} htmlFor="ed-note"><Input id="ed-note" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
        <Button className="w-full" onClick={save} loading={busy} disabled={over || !changed.length} data-testid="editor-save">{t("common.save")}</Button>
      </div>
    </Modal>
  );
}

interface Schedule {
  id: string; pocket_id: string; pocket_name: string; pocket_color: string; pocket_icon: string; amount: number; period: "weekly" | "monthly";
  next_run_date: string; on_short: "wait" | "skip"; is_active: boolean; last_status: "done" | "waiting" | "skipped" | "failed" | null;
}

/** Jadwal alokasi otomatis: pindahkan saldo utama ke Pocket pada tanggal tertentu bila dananya cukup. */
export function SchedulesSection({ account, pockets }: { account: AccountBalance; pockets: Pocket[] }) {
  const t = useT();
  const [rows, setRows] = useState<Schedule[]>([]);
  const [adding, setAdding] = useState(false);
  const load = useCallback(() => {
    api<{ schedules: Schedule[] }>("/api/pocket-schedules", { query: { account: account.id } }).then((r) => setRows(r.schedules)).catch(() => {});
  }, [account.id]);
  useEffect(() => { load(); }, [load]);
  useDataChanged(() => load());

  async function toggle(x: Schedule) {
    try { await api(`/api/pocket-schedules/${x.id}`, { method: "PATCH", body: { is_active: !x.is_active } }); } catch (e) { return toast.error(friendlyError(e)); }
    load();
  }
  async function remove(x: Schedule) {
    try { await api(`/api/pocket-schedules/${x.id}`, { method: "DELETE" }); } catch (e) { return toast.error(friendlyError(e)); }
    toast.success(t("pk.sch.deleted")); load();
  }
  async function runNow() {
    try {
      const r = await api<{ allocated: number }>("/api/pocket-schedules/run", { method: "POST" });
      if (r.allocated > 0) toast.success(t("pk.sch.ran", { n: r.allocated })); else toast.info(t("pk.sch.ranNone"));
      emitDataChanged();
    } catch (e) { toast.error(friendlyError(e)); }
  }
  return (
    <div className="space-y-3" data-testid="schedules">
      <div className="flex items-center justify-between gap-2">
        <h3 className="px-1 text-sm font-semibold text-slate-600 dark:text-slate-300">{t("pk.sch.title")}</h3>
        <div className="flex gap-2">
          {rows.length > 0 && <Button variant="secondary" className="h-9 px-3 text-xs" onClick={runNow} data-testid="run-schedules">{t("pk.sch.runNow")}</Button>}
          <Button className="h-9 px-3" onClick={() => setAdding(true)} disabled={pockets.length === 0} data-testid="add-schedule"><Plus className="h-4 w-4" /> {t("pk.sch.add")}</Button>
        </div>
      </div>
      <p className="text-xs text-slate-500">{pockets.length === 0 ? t("pk.sch.noPocket") : t("pk.sch.hint")}</p>
      {rows.length > 0 && (
        <ul className="divide-y divide-slate-100 rounded-xl border border-slate-100 text-sm dark:divide-slate-800 dark:border-slate-800">
          {rows.map((x) => (
            <li key={x.id} className={cn("flex items-center gap-3 px-3 py-2.5", !x.is_active && "opacity-60")} data-testid="schedule-row">
              <IconBadge icon={x.pocket_icon} color={x.pocket_color} size="sm" />
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{x.pocket_name} · <span className="tabular">{formatRupiah(x.amount)}</span></p>
                <p className="truncate text-xs text-slate-500">
                  {t(x.period === "weekly" ? "pk.sch.weekly" : "pk.sch.monthly")} · {x.is_active ? t("pk.sch.next", { date: formatDate(x.next_run_date) }) : t("pk.sch.paused")}
                  {x.is_active && x.last_status && x.last_status !== "done" && ` · ${t(`pk.sch.st.${x.last_status}` as MsgKey)}`}
                </p>
              </div>
              <button onClick={() => toggle(x)} className="rounded-lg px-2 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800">{x.is_active ? t("pk.sch.pause") : t("pk.sch.resume")}</button>
              <button onClick={() => remove(x)} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800" aria-label={t("pk.sch.delete")}><Trash2 className="h-4 w-4" /></button>
            </li>
          ))}
        </ul>
      )}
      {rows.length === 0 && pockets.length > 0 && <p className="text-xs text-slate-500">{t("pk.sch.none")}</p>}
      <ScheduleForm open={adding} pockets={pockets} onClose={() => setAdding(false)} onSaved={() => { setAdding(false); load(); }} />
    </div>
  );
}

function ScheduleForm({ open, pockets, onClose, onSaved }: { open: boolean; pockets: Pocket[]; onClose: () => void; onSaved: () => void }) {
  const t = useT();
  const [pocketId, setPocketId] = useState("");
  const [amount, setAmount] = useState(0);
  const [period, setPeriod] = useState<"weekly" | "monthly">("monthly");
  const [start, setStart] = useState(toDateInput(new Date()));
  const [onShort, setOnShort] = useState<"wait" | "skip">("wait");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (open) { setPocketId(pockets[0]?.id ?? ""); setAmount(0); setPeriod("monthly"); setStart(toDateInput(new Date())); setOnShort("wait"); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  async function save() {
    if (!pocketId || amount <= 0) return;
    setBusy(true);
    try { await api("/api/pocket-schedules", { body: { pocket_id: pocketId, amount, period, start_date: start, on_short: onShort } }); }
    catch (e) { setBusy(false); return toast.error(friendlyError(e)); }
    setBusy(false);
    toast.success(t("pk.sch.saved")); onSaved();
  }
  return (
    <Modal open={open} onClose={onClose} title={t("pk.sch.add")}>
      <div className="space-y-4">
        <p className="text-xs text-slate-500">{t("pk.sch.hint")}</p>
        <Field label={t("pk.sch.pocket")} htmlFor="sch-pocket">
          <Select id="sch-pocket" value={pocketId} onChange={(e) => setPocketId(e.target.value)}>
            {pockets.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </Select>
        </Field>
        <AmountField id="sch-amount" label={t("pk.sch.amount")} value={amount} onChange={setAmount} />
        <div className="grid grid-cols-2 gap-3">
          <Field label={t("pk.sch.period")} htmlFor="sch-period">
            <Select id="sch-period" value={period} onChange={(e) => setPeriod(e.target.value as "weekly" | "monthly")}>
              <option value="monthly">{t("pk.sch.monthly")}</option><option value="weekly">{t("pk.sch.weekly")}</option>
            </Select>
          </Field>
          <Field label={t("pk.sch.start")} htmlFor="sch-start"><Input id="sch-start" type="date" value={start} onChange={(e) => setStart(e.target.value)} /></Field>
        </div>
        <Field label={t("pk.sch.short")} htmlFor="sch-short">
          <Select id="sch-short" value={onShort} onChange={(e) => setOnShort(e.target.value as "wait" | "skip")}>
            <option value="wait">{t("pk.sch.wait")}</option><option value="skip">{t("pk.sch.skip")}</option>
          </Select>
        </Field>
        <Button className="w-full" onClick={save} loading={busy} disabled={amount <= 0 || !pocketId} data-testid="sch-save">{t("common.save")}</Button>
      </div>
    </Modal>
  );
}
