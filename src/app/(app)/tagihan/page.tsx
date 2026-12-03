import type { Metadata } from "next";
import { BillsView } from "./bills-view";

export const metadata: Metadata = { title: "Tagihan & Cicilan" };

export default function BillsPage() {
  return <BillsView />;
}
