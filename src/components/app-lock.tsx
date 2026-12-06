"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Lock } from "lucide-react";
import { Button } from "@/components/ui";
import { useT } from "@/i18n/provider";
import { getAutoLock, hasPin, lockoutRemaining, recordFail, removePin, resetFails, verifyPin } from "@/lib/app-lock";

/** Peristiwa untuk Pengaturan: PIN diubah / kunci sekarang. */
export const LOCK_CHANGED = "sft-lock-changed";
export const LOCK_NOW = "sft-lock-now";

const setAttr = (on: boolean) => { if (on) document.documentElement.dataset.lock = "1"; else delete document.documentElement.dataset.lock; };

/** Layar kunci PIN. Konten aplikasi disembunyikan lewat CSS (`html[data-lock]`) sejak sebelum hidrasi, jadi tidak berkedip. */
export function AppLock({ userId, onForgot }: { userId: string; onForgot: () => void }) {
  const t = useT();
  const [locked, setLocked] = useState(false);
  const [pin, setPin] = useState("");
  const [err, setErr] = useState(false);
  const [wait, setWait] = useState(0);
  const [busy, setBusy] = useState(false);
  const hiddenAt = useRef<number | null>(null);
  const input = useRef<HTMLInputElement>(null);

  const lock = useCallback(() => { if (hasPin(userId)) { setPin(""); setErr(false); setLocked(true); setAttr(true); } }, [userId]);

  useEffect(() => {
    // setelah berpindah ruang halaman dimuat ulang oleh aplikasi sendiri: jangan minta PIN lagi
    let skip = false;
    try { skip = sessionStorage.getItem("sft-skip-lock") === "1"; sessionStorage.removeItem("sft-skip-lock"); } catch { /* abaikan */ }
    if (hasPin(userId) && !skip) lock(); else setAttr(false);
    const onVis = () => {
      if (document.visibilityState === "hidden") { hiddenAt.current = Date.now(); return; }
      const at = hiddenAt.current; hiddenAt.current = null;
      if (at !== null && hasPin(userId) && Date.now() - at >= getAutoLock(userId) * 60_000) lock();
    };
    const onChanged = () => { if (!hasPin(userId)) { setLocked(false); setAttr(false); } };
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener(LOCK_CHANGED, onChanged);
    window.addEventListener(LOCK_NOW, lock);
    return () => { document.removeEventListener("visibilitychange", onVis); window.removeEventListener(LOCK_CHANGED, onChanged); window.removeEventListener(LOCK_NOW, lock); };
  }, [userId, lock]);

  // hitung mundur saat terkena jeda percobaan salah
  useEffect(() => {
    if (!locked) return;
    const tick = () => setWait(lockoutRemaining(userId));
    tick();
    const id = setInterval(tick, 500);
    return () => clearInterval(id);
  }, [locked, userId]);

  useEffect(() => { if (locked && wait === 0) input.current?.focus(); }, [locked, wait]);

  async function submit(value: string) {
    if (busy || wait > 0) return;
    setBusy(true);
    const good = await verifyPin(userId, value);
    setBusy(false);
    if (good) { resetFails(userId); setLocked(false); setAttr(false); setPin(""); return; }
    recordFail(userId);
    setWait(lockoutRemaining(userId)); setErr(true); setPin("");
  }

  if (!locked) return null;
  return (
    <div role="dialog" aria-modal="true" aria-label={t("lock.title")} data-testid="app-lock"
      className="fixed inset-0 z-[100] flex flex-col items-center justify-center gap-5 bg-slate-50 px-6 text-center dark:bg-slate-950">
      <span className="flex h-14 w-14 items-center justify-center rounded-full bg-brand-100 text-brand-700 dark:bg-brand-900 dark:text-brand-200"><Lock className="h-7 w-7" /></span>
      <div>
        <h1 className="text-lg font-bold">{t("lock.title")}</h1>
        <p className="mt-1 text-sm text-slate-500">{t("lock.hint")}</p>
      </div>
      <form className="flex w-full max-w-xs flex-col gap-3" onSubmit={(e) => { e.preventDefault(); void submit(pin); }}>
        <input
          ref={input} type="password" inputMode="numeric" autoComplete="off" maxLength={6} value={pin} disabled={wait > 0}
          onChange={(e) => { const v = e.target.value.replace(/\D/g, "").slice(0, 6); setPin(v); setErr(false); }}
          aria-label={t("lock.pin")} data-testid="lock-input"
          className="h-14 w-full rounded-xl border border-slate-300 bg-white text-center text-2xl tracking-[0.5em] dark:border-slate-700 dark:bg-slate-900"
        />
        <p role="alert" className="min-h-5 text-sm text-red-600">
          {wait > 0 ? t("lock.wait", { s: Math.ceil(wait / 1000) }) : err ? t("lock.wrong") : ""}
        </p>
        <Button type="submit" loading={busy} disabled={pin.length < 4 || wait > 0} className="w-full">{t("lock.unlock")}</Button>
      </form>
      <button type="button" onClick={() => { if (confirm(t("lock.forgotConfirm"))) { removePin(userId); setAttr(false); onForgot(); } }} className="text-sm text-slate-500 underline">
        {t("lock.forgot")}
      </button>
    </div>
  );
}
