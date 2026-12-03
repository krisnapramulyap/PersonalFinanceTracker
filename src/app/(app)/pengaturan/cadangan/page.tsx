import type { Metadata } from "next";
import { BackupView } from "./backup-view";

export const metadata: Metadata = { title: "Cadangan & Pemulihan" };

export default function BackupPage() {
  return <BackupView />;
}
