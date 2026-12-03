import { getT } from "@/i18n/server";
import type { Metadata } from "next";
import { SubscriptionsView } from "./subscriptions-view";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT()).t("sb.title") };
}

export default function SubscriptionsPage() {
  return <SubscriptionsView />;
}
