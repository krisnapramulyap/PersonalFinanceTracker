import { getT } from "@/i18n/server";
import type { Metadata } from "next";
import { AiKeyView } from "./ai-key-view";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT()).t("aik.title") };
}

export default function AiKeyPage() {
  return <AiKeyView />;
}
