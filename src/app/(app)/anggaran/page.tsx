import type { Metadata } from "next";
import { BudgetsView } from "./budgets-view";

export const metadata: Metadata = { title: "Anggaran" };

export default function BudgetsPage() {
  return <BudgetsView />;
}
