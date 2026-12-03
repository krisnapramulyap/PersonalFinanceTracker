import { getT } from "@/i18n/server";
import type { Metadata } from "next";
import { CategoriesView } from "./categories-view";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT()).t("cat.title") };
}

export default function CategoriesPage() {
  return <CategoriesView />;
}
