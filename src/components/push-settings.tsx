"use client";
import { useCallback, useEffect, useState } from "react";
import { BellRing } from "lucide-react";
import { toast } from "sonner";
import { Button, Card, CardTitle } from "@/components/ui";
import { api } from "@/lib/api";
import { useT } from "@/i18n/provider";
import { friendlyError } from "@/lib/utils";

type State = "loading" | "unsupported" | "ios" | "not-configured" | "denied" | "off" | "on";

const b64ToBytes = (b64: string) => {
  const pad = "=".repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
};

async function registration() {
  if (!("serviceWorker" in navigator)) return null;
  return (await navigator.serviceWorker.getRegistration()) ?? null;
}

/** Kartu pengaturan notifikasi push untuk perangkat ini. */
export function PushSettings() {
  const t = useT();
  const [state, setState] = useState<State>("loading");
  const [key, setKey] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
    const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
    const reg = await registration();
    if (!reg || !("PushManager" in window) || !("Notification" in window)) return setState(ios && !standalone ? "ios" : "unsupported");
    const info = await api<{ configured: boolean; publicKey: string | null }>("/api/push").catch(() => null);
    if (!info?.configured || !info.publicKey) return setState("not-configured");
    setKey(info.publicKey);
    if (Notification.permission === "denied") return setState("denied");
    const sub = await reg.pushManager.getSubscription();
    setState(sub && Notification.permission === "granted" ? "on" : "off");
  }, []);
  useEffect(() => { refresh(); }, [refresh]);

  async function enable() {
    if (!key) return;
    setBusy(true);
    try {
      const perm = await Notification.requestPermission();
      if (perm !== "granted") { setState(perm === "denied" ? "denied" : "off"); return; }
      const reg = await registration();
      if (!reg) throw new Error("no sw");
      const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(key) }));
      await api("/api/push", { body: JSON.parse(JSON.stringify(sub)) });
      setState("on");
      toast.success(t("push.enabled"));
    } catch (e) {
      toast.error(e instanceof Error && e.message === "no sw" ? t("push.failed") : friendlyError(e));
    } finally { setBusy(false); }
  }

  async function disable() {
    setBusy(true);
    try {
      const sub = await (await registration())?.pushManager.getSubscription();
      if (sub) {
        await api("/api/push", { method: "DELETE", body: { endpoint: sub.endpoint } }).catch(() => {});
        await sub.unsubscribe();
      }
      setState("off");
      toast.success(t("push.disabled"));
    } finally { setBusy(false); }
  }

  async function test() {
    setBusy(true);
    try { await api("/api/push/test", { method: "POST", body: {} }); toast.success(t("push.testSent")); }
    catch (e) { toast.error(friendlyError(e)); }
    finally { setBusy(false); }
  }

  const note: Partial<Record<State, string>> = {
    unsupported: t("push.unsupported"), ios: t("push.ios"), "not-configured": t("push.notConfigured"), denied: t("push.denied"),
  };

  return (
    <Card>
      <CardTitle>{t("push.title")}</CardTitle>
      <p className="mb-3 flex items-start gap-2 text-sm text-slate-500"><BellRing className="mt-0.5 h-4 w-4 shrink-0" /> {t("push.desc")}</p>
      {note[state] ? <p className="text-sm text-slate-500" data-testid="push-note">{note[state]}</p> : state === "loading" ? null : (
        <div className="space-y-2">
          <p className="text-xs font-medium text-slate-500" data-testid="push-status">{state === "on" ? t("push.on") : t("push.off")}</p>
          {state === "on" ? (
            <div className="grid grid-cols-2 gap-2">
              <Button variant="secondary" onClick={test} disabled={busy}>{t("push.test")}</Button>
              <Button variant="secondary" onClick={disable} disabled={busy}>{t("push.disable")}</Button>
            </div>
          ) : <Button onClick={enable} loading={busy} className="w-full">{t("push.enable")}</Button>}
        </div>
      )}
    </Card>
  );
}
