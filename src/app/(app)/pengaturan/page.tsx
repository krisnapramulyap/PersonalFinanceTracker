import { getT } from "@/i18n/server";
import type { Metadata } from "next";
import { getSessionUser } from "@/server/auth";
import { SettingsView } from "./settings-view";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT()).t("settings.title") };
}

export default async function SettingsPage() {
  const user = await getSessionUser();
  return <SettingsView lockId={user?.dataId ?? ""} />;
}
