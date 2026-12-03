import type { Metadata } from "next";
import { SubscriptionsView } from "./subscriptions-view";

export const metadata: Metadata = { title: "Langganan" };

export default function SubscriptionsPage() {
  return <SubscriptionsView />;
}
