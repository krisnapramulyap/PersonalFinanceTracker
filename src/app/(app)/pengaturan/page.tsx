import { getT } from "@/i18n/server";
import type { Metadata } from "next";
import { SettingsView } from "./settings-view";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT()).t("settings.title") };
}

export default function SettingsPage() {
  return <SettingsView />;
}
