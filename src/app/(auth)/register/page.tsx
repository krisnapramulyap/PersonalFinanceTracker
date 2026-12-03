"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Suspense, useState } from "react";
import { toast } from "sonner";
import { Button, Field, Input } from "@/components/ui";
import { GoogleButton } from "@/components/google-button";
import { PasswordInput } from "@/components/password-input";
import { api } from "@/lib/api";
import { useT } from "@/i18n/provider";
import { friendlyError } from "@/lib/utils";

export default function RegisterPage() {
  const router = useRouter();
  const t = useT();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (password.length < 8) {
      toast.error(t("auth.register.pwShort"));
      return;
    }
    setLoading(true);
    try {
      await api("/api/auth/register", { body: { name: name.trim(), email: email.trim(), password } });
    } catch (err) {
      setLoading(false);
      toast.error(friendlyError(err));
      return;
    }
    toast.success(t("auth.register.welcome"));
    router.replace("/dashboard");
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <h2 className="text-lg font-semibold">{t("auth.register.title")}</h2>
      <Suspense><GoogleButton label={t("auth.register.google")} /></Suspense>
      <Field label={t("common.name")} htmlFor="name">
        <Input id="name" autoComplete="name" required maxLength={100} value={name} onChange={(e) => setName(e.target.value)} placeholder={t("auth.register.namePh")} />
      </Field>
      <Field label={t("auth.email")} htmlFor="email">
        <Input id="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder={t("auth.emailPh")} />
      </Field>
      <Field label={t("auth.password")} htmlFor="password" hint={t("auth.register.pwHint")}>
        <PasswordInput id="password" autoComplete="new-password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} />
      </Field>
      <Button type="submit" loading={loading} className="w-full">{t("auth.register.submit")}</Button>
      <p className="text-center text-sm text-slate-500">
        {t("auth.register.hasAccount")}{" "}
        <Link href="/login" className="font-semibold text-brand-700 hover:underline dark:text-brand-400">{t("auth.register.signIn")}</Link>
      </p>
    </form>
  );
}
