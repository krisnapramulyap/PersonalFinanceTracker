import { getT } from "@/i18n/server";
import type { Metadata } from "next";
import { TrackingView } from "./tracking-view";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT()).t("tr.title") };
}

export default function TrackingPage() {
  return <TrackingView />;
}
