import { getT } from "@/i18n/server";
import type { Metadata } from "next";
import { GuideView } from "./guide-view";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT()).t("guide.title") };
}

export default function GuidePage() {
  return <GuideView />;
}
