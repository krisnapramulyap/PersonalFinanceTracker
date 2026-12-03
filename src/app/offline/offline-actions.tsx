"use client";
import { useEffect } from "react";
import { useT } from "@/i18n/provider";
import { Button } from "@/components/ui";

export function OfflineActions() {
  const t = useT();
  useEffect(() => {
    const back = () => window.location.assign("/dashboard");
    window.addEventListener("online", back);
    return () => window.removeEventListener("online", back);
  }, []);
  return <Button className="mt-6" onClick={() => window.location.reload()}>{t("off.retry")}</Button>;
}
