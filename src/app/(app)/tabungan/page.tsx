import type { Metadata } from "next";
import { SavingsView } from "./savings-view";

export const metadata: Metadata = { title: "Target Tabungan" };

export default function SavingsPage() {
  return <SavingsView />;
}
