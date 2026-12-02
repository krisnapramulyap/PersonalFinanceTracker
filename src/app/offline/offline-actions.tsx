"use client";
import { useEffect } from "react";
import { Button } from "@/components/ui";

export function OfflineActions() {
  useEffect(() => {
    const back = () => window.location.assign("/dashboard");
    window.addEventListener("online", back);
    return () => window.removeEventListener("online", back);
  }, []);
  return <Button className="mt-6" onClick={() => window.location.reload()}>Coba lagi</Button>;
}
