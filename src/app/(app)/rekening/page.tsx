import type { Metadata } from "next";
import { AccountsView } from "./accounts-view";

export const metadata: Metadata = { title: "Rekening" };

export default function AccountsPage() {
  return <AccountsView />;
}
