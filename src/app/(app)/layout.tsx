import { redirect } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { getSessionUser } from "@/server/auth";
import { keyStatus, vaultAvailable } from "@/server/ai-vault";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await getSessionUser();
  if (!user) redirect("/login");

  const storedKey = vaultAvailable() ? (await keyStatus(user.id).catch(() => null))?.stored === true : false;
  return (
    <AppShell aiEnabled={!!process.env.GEMINI_API_KEY || storedKey} userId={user.dataId} accountId={user.id} userName={user.name} email={user.email} workspace={user.workspace}>
      {children}
    </AppShell>
  );
}
