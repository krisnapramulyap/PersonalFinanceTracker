import { getT } from "@/i18n/server";
import type { Metadata } from "next";
import { BackupView } from "./backup-view";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT()).t("backup.title") };
}

export default function BackupPage() {
  return <BackupView />;
}
