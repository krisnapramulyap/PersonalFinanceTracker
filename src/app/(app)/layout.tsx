import { redirect } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { getSessionUser } from "@/server/auth";
import { keyStatus, vaultAvailable } from "@/server/ai-vault";
import { withUser } from "@/server/db";
import type { ModuleOverrides, TrackingMode } from "@/lib/tracking";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await getSessionUser();
  if (!user) redirect("/login");

  const storedKey = vaultAvailable() ? (await keyStatus(user.id).catch(() => null))?.stored === true : false;
  // preferensi tampilan (mode pelacakan); gagal membaca → semua menu tampil (perilaku lama)
  const tracking = await withUser(user.dataId, (q) => q<{ tracking_mode: TrackingMode; enabled_modules: ModuleOverrides }>("select tracking_mode, enabled_modules from profiles limit 1"), user.id)
    .then((r) => r[0] ?? null).catch(() => null);
  return (
    <AppShell tracking={tracking} aiEnabled={storedKey} userId={user.dataId} accountId={user.id} userName={user.name} email={user.email} workspace={user.workspace}>
      {children}
    </AppShell>
  );
}
