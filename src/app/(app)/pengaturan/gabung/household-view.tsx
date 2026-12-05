"use client";
import Link from "next/link";
import { useState } from "react";
import { ArrowLeft, Check, Clock, LogOut, Users, X } from "lucide-react";
import { toast } from "sonner";
import { Button, Card, CardTitle, Input } from "@/components/ui";
import { useT } from "@/i18n/provider";
import { api } from "@/lib/api";
import { PermissionEditor } from "@/components/permission-editor";
import { ALL_EDIT, type Permissions } from "@/lib/permissions";
import { useHousehold, type HouseholdState } from "@/lib/household";
import { friendlyError } from "@/lib/utils";

export function HouseholdView() {
  const t = useT();
  const { data, setData } = useHousehold();
  const [email, setEmail] = useState("");
  const [invitePerms, setInvitePerms] = useState<Permissions>(ALL_EDIT);
  const [busy, setBusy] = useState(false);

  // setelah gabung/putus, data yang ditampilkan berganti (data pemilik / data sendiri): muat ulang seluruh aplikasi
  async function act(fn: () => Promise<HouseholdState>, okMsg: string, reload = false) {
    setBusy(true);
    try {
      const next = await fn();
      setData(next); toast.success(okMsg);
      if (reload) setTimeout(() => window.location.assign("/pengaturan/gabung"), 600);
    } catch (e) { toast.error(friendlyError(e)); }
    setBusy(false);
  }
  const leave = (msg: string, confirmMsg: string) => {
    if (window.confirm(confirmMsg)) void act(() => api<HouseholdState>("/api/household", { method: "DELETE" }), msg, true);
  };

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="flex items-center gap-2">
        <Link href="/pengaturan" aria-label={t("common.back")} className="rounded-full p-2 hover:bg-slate-100 dark:hover:bg-slate-800"><ArrowLeft className="h-5 w-5" /></Link>
        <Users className="h-6 w-6 text-brand-600" />
        <h1 className="text-xl font-bold">{t("hh.title")}</h1>
      </div>

      <Card><p className="text-sm text-slate-600 dark:text-slate-300">{t("hh.intro")}</p></Card>

      {!data && <p className="py-6 text-center text-sm text-slate-500">{t("common.loading")}</p>}

      {data?.state === "none" && data.incoming && (
        <Card data-testid="hh-incoming" className="border-amber-300 dark:border-amber-800">
          <CardTitle>{t("hh.incomingTitle")}</CardTitle>
          <p className="mt-1 text-sm">{t("hh.incoming", { name: data.incoming.fromName, email: data.incoming.fromEmail })}</p>
          <p className="mt-2 text-xs text-slate-500">{t("hh.joinNote")}</p>
          <p className="mt-3 text-sm font-semibold">{t("perm.yourAccess")}</p>
          <div className="mt-1"><PermissionEditor value={data.incoming.permissions} /></div>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <Button variant="secondary" loading={busy} onClick={() => void act(() => api<HouseholdState>("/api/household", { method: "PATCH", body: { action: "decline" } }), t("hh.declined"))}><X className="h-4 w-4" /> {t("hh.decline")}</Button>
            <Button loading={busy} onClick={() => void act(() => api<HouseholdState>("/api/household", { method: "PATCH", body: { action: "accept" } }), t("hh.accepted"), true)}><Check className="h-4 w-4" /> {t("hh.accept")}</Button>
          </div>
        </Card>
      )}

      {data?.state === "none" && !data.incoming && (
        <Card>
          <CardTitle>{t("hh.inviteTitle")}</CardTitle>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{t("hh.inviteDesc")}</p>
          <p className="mt-3 text-sm font-semibold">{t("perm.title")}</p>
          <p className="mb-2 text-xs text-slate-500">{t("perm.invitedNote")}</p>
          <PermissionEditor value={invitePerms} onChange={setInvitePerms} />
          <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); void act(() => api<HouseholdState>("/api/household", { method: "POST", body: { email: email.trim(), permissions: invitePerms } }), t("hh.sent")); }}>
            <Input type="email" aria-label={t("hh.emailAria")} placeholder="pasangan@email.com" value={email} onChange={(e) => setEmail(e.target.value)} />
            <Button type="submit" loading={busy} disabled={!email.includes("@")}>{t("hh.invite")}</Button>
          </form>
        </Card>
      )}

      {data?.state === "invited" && (
        <Card data-testid="hh-invited">
          <p className="flex items-center gap-2 text-sm font-semibold"><Clock className="h-5 w-5 text-amber-600" /> {t("hh.waiting", { email: data.partnerEmail })}</p>
          <p className="mt-1 text-xs text-slate-500">{t("hh.waitingNote")}</p>
          <p className="mt-3 text-sm font-semibold">{t("perm.title")}</p>
          <div className="mt-1"><PermissionEditor value={data.permissions} busy={busy} onChange={(permissions) => void act(() => api<HouseholdState>("/api/household", { method: "PATCH", body: { action: "permissions", permissions } }), t("perm.saved"))} /></div>
          <Button className="mt-3" variant="secondary" loading={busy} onClick={() => void act(() => api<HouseholdState>("/api/household", { method: "DELETE" }), t("hh.cancelled"))}>{t("hh.cancel")}</Button>
        </Card>
      )}

      {data?.state === "active" && (
        <Card data-testid="hh-active">
          <p className="text-sm font-semibold">{data.role === "owner" ? t("hh.activeOwner", { name: data.partnerName }) : t("hh.activeMember", { name: data.partnerName })}</p>
          <p className="mt-1 text-xs text-slate-500">{data.role === "owner" ? t("hh.activeOwnerNote") : t("hh.activeMemberNote")}</p>
          <p className="mt-3 text-sm font-semibold">{data.role === "owner" ? t("perm.title") : t("perm.yourAccess")}</p>
          {data.role === "owner" && <p className="mb-2 text-xs text-slate-500">{t("perm.ownerNote")}</p>}
          <div className="mt-1">
            {data.role === "owner"
              ? <PermissionEditor value={data.permissions} busy={busy} onChange={(permissions) => void act(() => api<HouseholdState>("/api/household", { method: "PATCH", body: { action: "permissions", permissions } }), t("perm.saved"))} />
              : <PermissionEditor value={data.permissions} />}
          </div>
          <Button className="mt-3" variant="danger" loading={busy} onClick={() => leave(t("hh.left"), data.role === "owner" ? t("hh.confirmOwner") : t("hh.confirmMember"))}><LogOut className="h-4 w-4" /> {data.role === "owner" ? t("hh.disconnect") : t("hh.leave")}</Button>
        </Card>
      )}
    </div>
  );
}
