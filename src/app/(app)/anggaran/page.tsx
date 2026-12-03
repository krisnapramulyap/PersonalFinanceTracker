import { getT } from "@/i18n/server";
import type { Metadata } from "next";
import { BudgetsView } from "./budgets-view";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT()).t("bg.title") };
}

export default function BudgetsPage() {
  return <BudgetsView />;
}
