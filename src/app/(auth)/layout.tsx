import { ShieldCheck } from "lucide-react";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-4 py-10">
      <div className="mb-8 flex flex-col items-center text-center">
        <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-600 shadow-lg shadow-brand-600/30">
          <svg viewBox="0 0 64 64" className="h-9 w-9" aria-hidden>
            <path d="M14 42l11-12 8 7 15-17" fill="none" stroke="#fff" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
        <h1 className="text-xl font-bold">Smart Finance Tracker</h1>
        <p className="mt-1 text-sm text-slate-500">Catat keuangan cukup dengan mengetik, bicara, atau foto struk.</p>
      </div>
      <div className="w-full max-w-sm rounded-2xl border border-slate-200/70 bg-white p-6 shadow-card dark:border-slate-800 dark:bg-slate-900">
        {children}
      </div>
      <p className="mt-6 flex items-center gap-1.5 text-xs text-slate-500">
        <ShieldCheck className="h-3.5 w-3.5" /> Data Anda hanya dapat diakses oleh akun Anda.
      </p>
    </main>
  );
}
