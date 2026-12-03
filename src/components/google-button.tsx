"use client";
import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { useT } from "@/i18n/provider";

const ERROR_KEYS = { google_failed: "auth.err.google_failed", google_denied: "auth.err.google_denied", google_off: "auth.err.google_off" } as const;

/** Tombol "Lanjutkan dengan Google" + pemisah. Tidak tampil bila Google tidak dikonfigurasi. Menampilkan galat dari ?error=. */
export function GoogleButton({ label }: { label?: string }) {
  const t = useT();
  const params = useSearchParams();
  const [enabled, setEnabled] = useState(false);
  useEffect(() => { fetch("/api/auth/providers").then((r) => r.json()).then((j) => setEnabled(!!j.google)).catch(() => {}); }, []);
  const err = params.get("error");
  useEffect(() => { if (err && err in ERROR_KEYS) toast.error(t(ERROR_KEYS[err as keyof typeof ERROR_KEYS])); }, [err, t]);
  if (!enabled) return null;
  const next = params.get("next");
  return (
    <div className="space-y-4">
      <a href={`/api/auth/google${next ? `?next=${encodeURIComponent(next)}` : ""}`}
         className="flex h-11 w-full items-center justify-center gap-3 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800">
        <svg viewBox="0 0 48 48" className="h-5 w-5" aria-hidden>
          <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z" />
          <path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.6 5.9c4.4-4.1 7-10.1 7-17.6z" />
          <path fill="#FBBC05" d="M10.5 28.7a14.5 14.5 0 0 1 0-9.4l-7.9-6.1a24 24 0 0 0 0 21.6l7.9-6.1z" />
          <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.6-5.9c-2.1 1.4-4.9 2.3-8.3 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z" />
        </svg>
        {label ?? t("auth.google.continue")}
      </a>
      <div className="flex items-center gap-3 text-xs text-slate-400"><span className="h-px flex-1 bg-slate-200 dark:bg-slate-700" />{t("auth.or")}<span className="h-px flex-1 bg-slate-200 dark:bg-slate-700" /></div>
    </div>
  );
}
