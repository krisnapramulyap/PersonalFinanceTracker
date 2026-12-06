import { getT } from "@/i18n/server";
import type { Metadata } from "next";
import { WorkspacesView } from "./workspaces-view";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT()).t("ws.manage") };
}

export default function WorkspacesPage() {
  return <WorkspacesView />;
}
