"use client";
import { useState } from "react";
import { Button } from "@/components/ui";
import { useT } from "@/i18n/provider";
import { api } from "@/lib/api";
import { friendlyError } from "@/lib/utils";

interface P { client_id: string; redirect_uri: string; code_challenge: string; code_challenge_method: "S256"; state?: string }

export function Consent({ p }: { p: P }) {
  const t = useT();
  const [busy, setBusy] = useState<"allow" | "deny" | null>(null);
  const [err, setErr] = useState("");
  async function decide(decision: "allow" | "deny") {
    setBusy(decision); setErr("");
    try {
      const r = await api<{ redirect_url: string }>("/api/oauth/authorize", { method: "POST", body: { ...p, decision } });
      window.location.href = r.redirect_url;
    } catch (e) { setErr(friendlyError(e)); setBusy(null); }
  }
  return (
    <div className="space-y-4" data-testid="oauth-consent">
      <h2 className="text-lg font-semibold">{t("oauth.title")}</h2>
      <p className="text-sm text-slate-600 dark:text-slate-300">{t("oauth.desc")}</p>
      <ul className="list-disc space-y-1 pl-5 text-sm text-slate-600 dark:text-slate-300">
        <li>{t("oauth.s1")}</li><li>{t("oauth.s2")}</li>
      </ul>
      {err && <p role="alert" className="text-sm text-red-600">{err}</p>}
      <div className="flex gap-2">
        <Button variant="secondary" className="flex-1" onClick={() => decide("deny")} loading={busy === "deny"} disabled={!!busy}>{t("oauth.deny")}</Button>
        <Button className="flex-1" onClick={() => decide("allow")} loading={busy === "allow"} disabled={!!busy}>{t("oauth.allow")}</Button>
      </div>
    </div>
  );
}
