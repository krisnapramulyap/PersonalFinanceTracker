import { ShieldCheck } from "lucide-react";
import { LanguageSwitcher } from "@/components/language-switcher";
import { getT } from "@/i18n/server";

export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  const { t } = await getT();
  return (
    <main className="min-h-dvh lg:grid lg:grid-cols-2">
      <div className="absolute right-4 top-4 z-10 rounded-full bg-white p-0.5 dark:bg-slate-900"><LanguageSwitcher compact /></div>
      <header data-testid="auth-hero" className="flex flex-col items-center rounded-b-[2.5rem] bg-brand-700 px-6 pb-20 pt-16 text-center text-white lg:justify-center lg:rounded-none lg:py-10">
        <div className="mb-4 flex h-20 w-20 items-center justify-center rounded-3xl bg-white/15 ring-1 ring-white/25">
          <svg viewBox="0 0 64 64" className="h-12 w-12" aria-hidden>
            <path d="M42 18H25a6 6 0 0 0-6 6v2a6 6 0 0 0 6 6h14a6 6 0 0 1 6 6v2a6 6 0 0 1-6 6H20" fill="none" stroke="#fff" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" /><circle cx="47" cy="18" r="4.5" fill="#fff" />
          </svg>
        </div>
        <h1 className="text-2xl font-bold">Smart Finance Tracker</h1>
        <p className="mt-2 max-w-xs text-sm text-brand-100">{t("auth.tagline")}</p>
      </header>
      <div className="flex flex-col items-center px-4 pb-10 lg:justify-center lg:py-10">
        <div data-testid="auth-panel" className="-mt-12 w-full max-w-sm rounded-3xl bg-white p-6 shadow-xl ring-1 ring-slate-200/70 lg:mt-0 dark:bg-slate-900 dark:ring-slate-800">
          {children}
        </div>
        <p className="mt-6 flex items-center gap-1.5 text-xs text-slate-500">
          <ShieldCheck className="h-3.5 w-3.5" /> {t("auth.privacy")}
        </p>
      </div>
    </main>
  );
}
