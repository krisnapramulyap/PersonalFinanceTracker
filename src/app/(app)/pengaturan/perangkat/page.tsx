import { getT } from "@/i18n/server";
import type { Metadata } from "next";
import { DevicesView } from "./devices-view";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT()).t("dev.title") };
}

export default function DevicesPage() {
  return <DevicesView />;
}
