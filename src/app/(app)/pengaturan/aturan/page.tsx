import { getT } from "@/i18n/server";
import type { Metadata } from "next";
import { RulesView } from "./rules-view";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT()).t("rl.title") };
}

export default function RulesPage() {
  return <RulesView />;
}
