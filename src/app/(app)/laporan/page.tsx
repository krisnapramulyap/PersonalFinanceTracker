import { getT } from "@/i18n/server";
import type { Metadata } from "next";
import { ReportsView } from "./reports-view";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT()).t("rp.title") };
}

export default function ReportsPage() {
  return <ReportsView />;
}
