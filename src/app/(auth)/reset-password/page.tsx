import { Suspense } from "react";
import { ResetForm } from "./reset-form";

export const metadata = { title: "Atur ulang kata sandi" };

export default function ResetPage() {
  return (
    <Suspense>
      <ResetForm />
    </Suspense>
  );
}
