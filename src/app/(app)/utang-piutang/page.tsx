import type { Metadata } from "next";
import { DebtsView } from "./debts-view";

export const metadata: Metadata = { title: "Utang & Piutang" };

export default function DebtsPage() {
  return <DebtsView />;
}
