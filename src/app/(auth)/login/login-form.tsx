"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Button, Field, Input } from "@/components/ui";
import { GoogleButton } from "@/components/google-button";
import { PasswordInput } from "@/components/password-input";
import { api } from "@/lib/api";
import { useT } from "@/i18n/provider";
import { friendlyError } from "@/lib/utils";

export function LoginForm() {
  const router = useRouter();
  const t = useT();
  const params = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      await api("/api/auth/login", { body: { email: email.trim(), password } });
    } catch (err) {
      setLoading(false);
      toast.error(friendlyError(err));
      return;
    }
    const next = params.get("next");
    router.replace(next && next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard");
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <h2 className="text-lg font-semibold">{t("auth.login.title")}</h2>
      <GoogleButton label={t("auth.login.google")} />
      <Field label={t("auth.email")} htmlFor="email">
        <Input id="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder={t("auth.emailPh")} />
      </Field>
      <Field label={t("auth.password")} htmlFor="password">
        <PasswordInput id="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
      </Field>
      <div className="-mt-2 text-right"><Link href="/forgot-password" className="text-sm font-medium text-brand-700 hover:underline dark:text-brand-400">{t("auth.login.forgot")}</Link></div>
      <Button type="submit" loading={loading} className="w-full">{t("auth.login.submit")}</Button>
      <p className="text-center text-sm text-slate-500">
        {t("auth.login.noAccount")}{" "}
        <Link href="/register" className="font-semibold text-brand-700 hover:underline dark:text-brand-400">{t("auth.login.signUp")}</Link>
      </p>
    </form>
  );
}
