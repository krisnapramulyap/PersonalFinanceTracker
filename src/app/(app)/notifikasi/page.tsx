import { getT } from "@/i18n/server";
import type { Metadata } from "next";
import { NotificationsView } from "./notifications-view";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT()).t("notif.title") };
}

export default function NotificationsPage() {
  return <NotificationsView />;
}
