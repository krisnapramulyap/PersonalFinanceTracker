import { getT } from "@/i18n/server";
import type { Metadata } from "next";
import { AssistantView } from "./assistant-view";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT()).t("ai.title") };
}

export default function AssistantPage() {
  return <AssistantView />;
}
