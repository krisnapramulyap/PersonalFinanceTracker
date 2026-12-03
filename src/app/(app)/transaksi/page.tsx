import { getT } from "@/i18n/server";
import type { Metadata } from "next";
import { TransactionsView } from "./transactions-view";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT()).t("tx.title") };
}

export default function TransactionsPage() {
  return <TransactionsView />;
}
