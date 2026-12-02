import { WifiOff } from "lucide-react";
import { OfflineActions } from "./offline-actions";

export const metadata = { title: "Offline" };

export default function OfflinePage() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-6 text-center">
      <div className="mb-4 rounded-full bg-slate-100 p-4 text-slate-500 dark:bg-slate-800"><WifiOff className="h-8 w-8" /></div>
      <h1 className="text-lg font-bold">Anda sedang offline</h1>
      <p className="mt-2 max-w-sm text-sm text-slate-500">
        Halaman ini belum bisa dimuat tanpa internet. Transaksi yang Anda catat saat offline tetap tersimpan di perangkat dan
        akan disinkronkan otomatis ketika koneksi kembali.
      </p>
      <OfflineActions />
    </main>
  );
}
