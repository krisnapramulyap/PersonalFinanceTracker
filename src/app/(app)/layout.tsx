import { redirect } from "next/navigation";
import { AppShell } from "@/components/app-shell";
import { createClient } from "@/lib/supabase/server";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: profile } = await supabase.from("profiles").select("full_name").eq("id", user.id).maybeSingle();

  return (
    <AppShell aiEnabled={!!process.env.GEMINI_API_KEY} userId={user.id} userName={profile?.full_name || user.email?.split("@")[0] || "Pengguna"} email={user.email ?? ""}>
      {children}
    </AppShell>
  );
}
