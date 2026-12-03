"use client";
import { useEffect, useState } from "react";
import { Download, Share, SquarePlus } from "lucide-react";
import { rich } from "@/i18n/rich";
import { useT } from "@/i18n/provider";
import { Button, Modal } from "@/components/ui";

interface BIPEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export type InstallState = "installed" | "available" | "ios" | "unsupported";

/** Registrasi service worker + status instalasi PWA. */
export function usePwa() {
  const [deferred, setDeferred] = useState<BIPEvent | null>(null);
  const [state, setState] = useState<InstallState>("unsupported");

  useEffect(() => {
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    if (standalone) setState("installed");
    else if (ios) setState("ios");

    const onPrompt = (e: Event) => {
      e.preventDefault();
      setDeferred(e as BIPEvent);
      setState("available");
    };
    const onInstalled = () => { setDeferred(null); setState("installed"); };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  const install = async () => {
    if (!deferred) return;
    await deferred.prompt();
    const { outcome } = await deferred.userChoice;
    if (outcome === "accepted") setState("installed");
    setDeferred(null);
  };
  return { state, install };
}

/** Tombol "Pasang aplikasi": otomatis (Android/Chrome/Edge) atau petunjuk (iPhone/iPad Safari). */
export function InstallButton({ className }: { className?: string }) {
  const t = useT();
  const { state, install } = usePwa();
  const [help, setHelp] = useState(false);
  if (state === "installed" || state === "unsupported") return null;
  return (
    <>
      <Button variant="secondary" className={className} onClick={state === "available" ? install : () => setHelp(true)}>
        <Download className="h-4 w-4" /> {t("pwa.install")}
      </Button>
      <Modal open={help} onClose={() => setHelp(false)} title={t("pwa.ios.title")}>
        <ol className="space-y-4 text-sm">
          <li className="flex gap-3"><Share className="mt-0.5 h-5 w-5 shrink-0 text-transfer" /> <span>{rich(t("pwa.ios.1"))}</span></li>
          <li className="flex gap-3"><SquarePlus className="mt-0.5 h-5 w-5 shrink-0 text-brand-600" /> <span>{rich(t("pwa.ios.2"))}</span></li>
          <li className="flex gap-3"><Download className="mt-0.5 h-5 w-5 shrink-0 text-slate-500" /> <span>{rich(t("pwa.ios.3"))}</span></li>
        </ol>
      </Modal>
    </>
  );
}

/** Mendaftarkan service worker saat aplikasi dibuka. */
export function PwaBoot() {
  usePwa();
  return null;
}
