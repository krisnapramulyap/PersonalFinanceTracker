import type { Metadata } from "next";
import { getT } from "@/i18n/server";
import { WifiOff } from "lucide-react";
import { OfflineActions } from "./offline-actions";
import { OfflineSnapshot } from "./offline-snapshot";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT()).t("off.title") };
}

export default async function OfflinePage() {
  const { t } = await getT();
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-6 py-10 text-center">
      <div className="mb-4 rounded-full bg-slate-100 p-4 text-slate-500 dark:bg-slate-800"><WifiOff className="h-8 w-8" /></div>
      <h1 className="text-lg font-bold">{t("off.heading")}</h1>
      <p className="mt-2 max-w-sm text-sm text-slate-500">
        {t("off.body")}
      </p>
      <OfflineActions />
      <OfflineSnapshot />
    </main>
  );
}
