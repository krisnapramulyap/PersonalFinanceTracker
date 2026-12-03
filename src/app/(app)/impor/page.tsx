import type { Metadata } from "next";
import { ImportView } from "./import-view";

export const metadata: Metadata = { title: "Import Mutasi" };

export default function ImportPage() {
  return <ImportView />;
}
