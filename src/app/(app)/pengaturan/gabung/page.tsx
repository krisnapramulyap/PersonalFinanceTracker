import { getT } from "@/i18n/server";
import type { Metadata } from "next";
import { HouseholdView } from "./household-view";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT()).t("hh.title") };
}

export default function HouseholdPage() {
  return <HouseholdView />;
}
