import { getT } from "@/i18n/server";
import type { Metadata } from "next";
import { InvestmentsView } from "./investments-view";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT()).t("inv.title") };
}

export default function InvestmentsPage() {
  return <InvestmentsView />;
}
