import { getT } from "@/i18n/server";
import type { Metadata } from "next";
import { DebtsView } from "./debts-view";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT()).t("dt.title") };
}

export default function DebtsPage() {
  return <DebtsView />;
}
