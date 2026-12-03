import { getT } from "@/i18n/server";
import type { Metadata } from "next";
import { SavingsView } from "./savings-view";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT()).t("sv.title") };
}

export default function SavingsPage() {
  return <SavingsView />;
}
