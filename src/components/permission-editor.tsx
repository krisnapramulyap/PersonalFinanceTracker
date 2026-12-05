"use client";
import { Eye, Pencil } from "lucide-react";
import { Button } from "@/components/ui";
import { ALL_EDIT, AREAS, type Mode, type Permissions } from "@/lib/permissions";
import { useT } from "@/i18n/provider";
import type { MsgKey } from "@/i18n/messages";
import { cn } from "@/lib/utils";

/** Pengaturan izin pasangan: tiap bagian "Bisa ubah" atau "Hanya lihat". Tanpa `onChange` = hanya menampilkan. */
export function PermissionEditor({ value, onChange, busy }: { value: Permissions; onChange?: (next: Permissions) => void; busy?: boolean }) {
  const t = useT();
  const set = (a: (typeof AREAS)[number], m: Mode) => onChange?.({ ...value, [a]: m });
  return (
    <div data-testid="permissions" className="space-y-2">
      {onChange && (
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="secondary" disabled={busy} onClick={() => onChange(ALL_EDIT)}><Pencil className="h-4 w-4" /> {t("perm.allEdit")}</Button>
          <Button type="button" variant="secondary" disabled={busy} onClick={() => onChange(Object.fromEntries(AREAS.map((a) => [a, "view"])) as Permissions)}><Eye className="h-4 w-4" /> {t("perm.allView")}</Button>
        </div>
      )}
      <ul className="divide-y divide-slate-100 rounded-xl border border-slate-100 dark:divide-slate-800 dark:border-slate-800">
        {AREAS.map((a) => (
          <li key={a} className="flex items-center justify-between gap-3 px-3 py-2.5" data-area={a}>
            <span className="text-sm font-medium">{t(`perm.area.${a}` as MsgKey)}</span>
            {onChange ? (
              <div role="group" aria-label={t(`perm.area.${a}` as MsgKey)} className="flex shrink-0 rounded-full bg-slate-100 p-0.5 dark:bg-slate-800">
                {(["edit", "view"] as Mode[]).map((m) => (
                  <button key={m} type="button" disabled={busy} aria-pressed={value[a] === m} data-mode={m} onClick={() => set(a, m)}
                    className={cn("min-h-9 rounded-full px-3 text-xs font-semibold transition", value[a] === m ? (m === "edit" ? "bg-brand-700 text-white" : "bg-slate-700 text-white") : "text-slate-600 dark:text-slate-300")}>
                    {m === "edit" ? t("perm.edit") : t("perm.view")}
                  </button>
                ))}
              </div>
            ) : (
              <span className={cn("rounded-full px-3 py-1 text-xs font-semibold", value[a] === "edit" ? "bg-brand-50 text-brand-800 dark:bg-brand-950/60 dark:text-brand-300" : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300")}>
                {value[a] === "edit" ? t("perm.edit") : t("perm.view")}
              </span>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
