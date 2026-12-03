import { getT } from "@/i18n/server";
import type { Metadata } from "next";
import { AccountDetailView } from "./account-detail-view";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT()).t("acc.detailTitle") };
}

export default async function AccountDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <AccountDetailView id={id} />;
}
