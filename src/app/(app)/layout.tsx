import { redirect } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { getSessionUser } from "@/server/auth";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await getSessionUser();
  if (!user) redirect("/login");

  return (
    <AppShell aiEnabled={!!process.env.GEMINI_API_KEY} userId={user.dataId} accountId={user.id} userName={user.name} email={user.email} workspace={user.workspace}>
      {children}
    </AppShell>
  );
}
