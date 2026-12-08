import { getT } from "@/i18n/server";
import type { Metadata } from "next";
import { CardsView } from "./cards-view";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT()).t("cards.title") };
}

export default function CardsPage() {
  return <CardsView />;
}
