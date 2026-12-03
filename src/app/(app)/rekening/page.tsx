import { getT } from "@/i18n/server";
import type { Metadata } from "next";
import { AccountsView } from "./accounts-view";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT()).t("acc.title") };
}

export default function AccountsPage() {
  return <AccountsView />;
}
