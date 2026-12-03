"use client";
import Link from "next/link";
import { useState } from "react";
import { MailCheck } from "lucide-react";
import { toast } from "sonner";
import { Button, Field, Input } from "@/components/ui";
import { api } from "@/lib/api";
import { useT } from "@/i18n/provider";
import { friendlyError } from "@/lib/utils";

export function ForgotForm() {
  const t = useT();
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try { await api("/api/auth/forgot", { body: { email: email.trim() } }); setSent(true); }
    catch (err) { toast.error(friendlyError(err)); }
    setLoading(false);
  }

  if (sent) {
    return (
      <div className="space-y-4 text-center">
        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-brand-50 text-brand-700 dark:bg-brand-950/50"><MailCheck className="h-6 w-6" /></span>
        <h2 className="text-lg font-semibold">{t("auth.forgot.sentTitle")}</h2>
        <p className="text-sm text-slate-600 dark:text-slate-300">{t("auth.forgot.sentBody", { email })}</p>
        <Link href="/login" className="block text-sm font-semibold text-brand-700 hover:underline dark:text-brand-400">{t("auth.forgot.back")}</Link>
      </div>
    );
  }
  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <h2 className="text-lg font-semibold">{t("auth.forgot.title")}</h2>
      <p className="text-sm text-slate-500">{t("auth.forgot.desc")}</p>
      <Field label={t("auth.email")} htmlFor="email">
        <Input id="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder={t("auth.emailPh")} />
      </Field>
      <Button type="submit" loading={loading} className="w-full">{t("auth.forgot.submit")}</Button>
      <p className="text-center text-sm"><Link href="/login" className="font-semibold text-brand-700 hover:underline dark:text-brand-400">{t("auth.forgot.back")}</Link></p>
    </form>
  );
}
