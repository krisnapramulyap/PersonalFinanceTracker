import type { Metadata } from "next";
import { getT } from "@/i18n/server";
import { Suspense } from "react";
import { ResetForm } from "./reset-form";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT()).t("auth.reset.title") };
}

export default function ResetPage() {
  return (
    <Suspense>
      <ResetForm />
    </Suspense>
  );
}
