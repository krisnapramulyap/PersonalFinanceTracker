import { ShieldCheck } from "lucide-react";
import { LanguageSwitcher } from "@/components/language-switcher";
import { getT } from "@/i18n/server";

export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  const { t } = await getT();
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-4 py-10">
      <div className="absolute right-4 top-4"><LanguageSwitcher compact /></div>
      <div className="mb-8 flex flex-col items-center text-center">
        <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-600 shadow-sm">
          <svg viewBox="0 0 64 64" className="h-9 w-9" aria-hidden>
            <path d="M42 18H25a6 6 0 0 0-6 6v2a6 6 0 0 0 6 6h14a6 6 0 0 1 6 6v2a6 6 0 0 1-6 6H20" fill="none" stroke="#fff" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" /><circle cx="47" cy="18" r="4.5" fill="#fff" />
          </svg>
        </div>
        <h1 className="text-xl font-bold">Smart Finance Tracker</h1>
        <p className="mt-1 text-sm text-slate-500">{t("auth.tagline")}</p>
      </div>
      <div className="w-full max-w-sm rounded-2xl border border-slate-200/70 bg-white p-6 shadow-card dark:border-slate-800 dark:bg-slate-900">
        {children}
      </div>
      <p className="mt-6 flex items-center gap-1.5 text-xs text-slate-500">
        <ShieldCheck className="h-3.5 w-3.5" /> {t("auth.privacy")}
      </p>
    </main>
  );
}
