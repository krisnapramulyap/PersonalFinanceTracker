"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { ICONS, IconBadge } from "@/components/category-icon";
import { Button, Card, ConfirmDialog, EmptyState, Field, Input, Modal, Select, Skeleton } from "@/components/ui";
import { sortWithChildren } from "@/lib/category-keys";
import { emitDataChanged } from "@/lib/events";
import { api } from "@/lib/api";
import { useT } from "@/i18n/provider";
import type { Category } from "@/lib/types";
import { cn, friendlyError } from "@/lib/utils";

const COLORS = ["#ef4444", "#f97316", "#f59e0b", "#eab308", "#84cc16", "#22c55e", "#059669", "#14b8a6", "#06b6d4", "#0ea5e9", "#3b82f6", "#6366f1", "#8b5cf6", "#d946ef", "#ec4899", "#64748b"];

export function CategoriesView() {
  const t = useT();
  const [kind, setKind] = useState<"expense" | "income">("expense");
  const [cats, setCats] = useState<Category[] | null>(null);
  const [editing, setEditing] = useState<Partial<Category> | null>(null);
  const [deleting, setDeleting] = useState<Category | null>(null);
  const [usage, setUsage] = useState(0);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setCats((await api<{ categories: Category[] }>("/api/ref")).categories);
    } catch (error) {
      toast.error(friendlyError(error));
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  async function askDelete(c: Category) {
    try {
      setUsage((await api<{ count: number }>(`/api/categories/${c.id}`)).count);
    } catch { setUsage(0); }
    setDeleting(c);
  }

  async function confirmDelete() {
    if (!deleting) return;
    setBusy(true);
    try {
      await api(`/api/categories/${deleting.id}`, { method: "DELETE" });
    } catch (error) {
      setBusy(false);
      return toast.error(friendlyError(error));
    }
    setBusy(false);
    toast.success(t("cat.deleted"));
    setDeleting(null);
    load();
    emitDataChanged();
  }

  const list = sortWithChildren((cats ?? []).filter((c) => c.kind === kind));

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="flex items-center gap-2">
        <Link href="/pengaturan" className="rounded-full p-2 hover:bg-slate-100 dark:hover:bg-slate-800" aria-label={t("common.back")}><ArrowLeft className="h-5 w-5" /></Link>
        <h1 className="flex-1 text-xl font-bold">{t("cat.title")}</h1>
        <Button onClick={() => setEditing({ kind, icon: "circle", color: COLORS[6] })}><Plus className="h-4 w-4" /> {t("common.add")}</Button>
      </div>

      <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800" role="tablist">
        {(["expense", "income"] as const).map((k) => (
          <button key={k} role="tab" aria-selected={kind === k} onClick={() => setKind(k)}
            className={cn("rounded-lg py-2 text-sm font-semibold", kind === k ? "bg-white shadow-sm dark:bg-slate-700" : "text-slate-600 dark:text-slate-400")}>
            {k === "expense" ? t("cat.expense") : t("cat.income")}
          </button>
        ))}
      </div>

      {cats === null ? <Skeleton className="h-64" /> : (
        <Card className="p-0 sm:p-0">
          {list.length === 0 ? <EmptyState icon={<Plus className="h-5 w-5" />} title={t("cat.empty")} /> : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {list.map((c) => (
                <li key={c.id} className={cn("flex items-center gap-3 px-4 py-3", c.parent_id && "pl-10")} data-testid={c.parent_id ? "cat-child" : "cat-top"}>
                  <IconBadge icon={c.icon} color={c.color} />
                  <span className="min-w-0 flex-1 truncate text-sm font-medium">{c.name}</span>
                  <button onClick={() => setEditing(c)} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800" aria-label={t("cat.edit", { name: c.name })}><Pencil className="h-4 w-4" /></button>
                  <button onClick={() => askDelete(c)} className="rounded-lg p-2 text-red-500 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40" aria-label={t("cat.delete", { name: c.name })}><Trash2 className="h-4 w-4" /></button>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}

      <CategoryForm cats={cats ?? []} value={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load(); emitDataChanged(); }} />
      <ConfirmDialog
        open={!!deleting} danger loading={busy} title={t("cat.deleteTitle", { name: deleting?.name ?? "" })} confirmLabel={t("common.delete")}
        message={usage > 0 ? t("cat.deleteUsed", { n: usage }) : t("cat.deleteUnused")}
        onConfirm={confirmDelete} onCancel={() => setDeleting(null)}
      />
    </div>
  );
}

function CategoryForm({ cats, value, onClose, onSaved }: { cats: Category[]; value: Partial<Category> | null; onClose: () => void; onSaved: () => void }) {
  const t = useT();
  const [name, setName] = useState("");
  const [icon, setIcon] = useState("circle");
  const [color, setColor] = useState(COLORS[6]);
  const [parentId, setParentId] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!value) return;
    setParentId(value.parent_id ?? "");
    setName(value.name ?? "");
    setIcon(value.icon ?? "circle");
    setColor(value.color ?? COLORS[6]);
  }, [value]);

  // induk yang sah: kategori tingkat atas, jenis sama, bukan dirinya; kategori yang sudah punya anak tidak bisa menjadi anak
  const hasChildren = !!value?.id && cats.some((c) => c.parent_id === value.id);
  const parentOptions = hasChildren ? [] : cats.filter((c) => c.kind === value?.kind && !c.parent_id && c.id !== value?.id);

  async function save() {
    if (!value) return;
    const clean = name.trim();
    if (!clean) return toast.error(t("cat.nameRequired"));
    setSaving(true);
    try {
      if (value.id) await api(`/api/categories/${value.id}`, { method: "PATCH", body: { name: clean, icon, color, parent_id: parentId || null } });
      else await api("/api/categories", { body: { name: clean, kind: value.kind, icon, color, parent_id: parentId || null } });
    } catch (error) {
      setSaving(false);
      return toast.error(friendlyError(error));
    }
    setSaving(false);
    toast.success(t("cat.saved"));
    onSaved();
  }

  return (
    <Modal open={!!value} onClose={onClose} title={value?.id ? t("cat.formEdit") : t("cat.formNew")}>
      <div className="space-y-4">
        <div className="flex justify-center"><IconBadge icon={icon} color={color} size="lg" /></div>
        <Field label={t("common.name")} htmlFor="cat-name"><Input id="cat-name" maxLength={50} value={name} onChange={(e) => setName(e.target.value)} autoFocus /></Field>
        {parentOptions.length > 0 && (
          <Field label={t("cat.parent")} htmlFor="cat-parent">
            <Select id="cat-parent" value={parentId} onChange={(e) => setParentId(e.target.value)}>
              <option value="">{t("cat.noParent")}</option>
              {parentOptions.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          </Field>
        )}
        <div>
          <p className="mb-2 text-sm font-medium">{t("cat.color")}</p>
          <div className="grid grid-cols-8 gap-2">
            {COLORS.map((c) => (
              <button key={c} onClick={() => setColor(c)} aria-label={t("cat.colorAria", { c })} aria-pressed={color === c}
                className={cn("h-8 w-8 rounded-full ring-offset-2 dark:ring-offset-slate-900", color === c && "ring-2 ring-slate-900 dark:ring-white")} style={{ backgroundColor: c }} />
            ))}
          </div>
        </div>
        <div>
          <p className="mb-2 text-sm font-medium">{t("cat.icon")}</p>
          <div className="grid max-h-44 grid-cols-7 gap-1.5 overflow-y-auto">
            {Object.keys(ICONS).map((k) => (
              <button key={k} onClick={() => setIcon(k)} aria-label={t("cat.iconAria", { k })} aria-pressed={icon === k}
                className={cn("flex h-10 items-center justify-center rounded-lg border", icon === k ? "border-brand-500 bg-brand-50 dark:bg-brand-950/50" : "border-transparent hover:bg-slate-100 dark:hover:bg-slate-800")}>
                <IconBadge icon={k} color={icon === k ? color : "#64748b"} size="sm" plain />
              </button>
            ))}
          </div>
        </div>
        <Button onClick={save} loading={saving} className="w-full">{t("common.save")}</Button>
      </div>
    </Modal>
  );
}
