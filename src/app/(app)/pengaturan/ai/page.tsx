import { getT } from "@/i18n/server";
import type { Metadata } from "next";
import { AiSettingsView } from "./ai-settings-view";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT()).t("aiset.title") };
}

export default function AiSettingsPage() {
  return <AiSettingsView />;
}
