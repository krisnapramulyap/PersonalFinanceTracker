import { getT } from "@/i18n/server";
import type { Metadata } from "next";
import { ImportView } from "./import-view";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT()).t("im.title") };
}

export default function ImportPage() {
  return <ImportView />;
}
