import { getT } from "@/i18n/server";
import type { Metadata } from "next";
import { BillsView } from "./bills-view";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT()).t("bl.title") };
}

export default function BillsPage() {
  return <BillsView />;
}
