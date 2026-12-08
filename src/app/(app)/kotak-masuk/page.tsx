import { getT } from "@/i18n/server";
import type { Metadata } from "next";
import { InboxView } from "./inbox-view";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT()).t("inbox.title") };
}

export default function InboxPage() {
  return <InboxView />;
}
