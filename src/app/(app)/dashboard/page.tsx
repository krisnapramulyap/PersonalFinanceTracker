import { getT } from "@/i18n/server";
import type { Metadata } from "next";
import { DashboardView } from "./dashboard-view";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT()).t("dash.title") };
}

export default function DashboardPage() {
  return <DashboardView />;
}
