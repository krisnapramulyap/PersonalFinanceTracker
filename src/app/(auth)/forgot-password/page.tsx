import type { Metadata } from "next";
import { getT } from "@/i18n/server";
import { ForgotForm } from "./forgot-form";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT()).t("auth.forgot.title") };
}

export default function ForgotPage() {
  return <ForgotForm />;
}
