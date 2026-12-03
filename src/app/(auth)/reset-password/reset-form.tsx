"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button, Field } from "@/components/ui";
import { PasswordInput } from "@/components/password-input";
import { api, ApiError } from "@/lib/api";
import { useT } from "@/i18n/provider";
import { friendlyError } from "@/lib/utils";

export function ResetForm() {
  const t = useT();
  const router = useRouter();
  const token = useSearchParams().get("token") ?? "";
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);
  const [expired, setExpired] = useState(false);
  useEffect(() => {
    if (token) api<{ valid: boolean }>("/api/auth/reset", { query: { token } }).then((r) => !r.valid && setExpired(true)).catch(() => {});
  }, [token]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (password !== confirm) return toast.error(t("auth.reset.mismatch"));
    setLoading(true);
    try {
      await api("/api/auth/reset", { body: { token, password } });
      toast.success(t("auth.reset.done"));
      router.replace("/login");
    } catch (err) {
      setLoading(false);
      if (err instanceof ApiError && err.code === "token_invalid") setExpired(true); else toast.error(friendlyError(err));
    }
  }

  if (!token || expired) {
    return (
      <div className="space-y-4 text-center">
        <h2 className="text-lg font-semibold">{t("auth.reset.invalidTitle")}</h2>
        <p className="text-sm text-slate-600 dark:text-slate-300">{t("auth.reset.invalidBody")}</p>
        <Link href="/forgot-password" className="block text-sm font-semibold text-brand-700 hover:underline dark:text-brand-400">{t("auth.reset.requestNew")}</Link>
      </div>
    );
  }
  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <h2 className="text-lg font-semibold">{t("auth.reset.title")}</h2>
      <Field label={t("auth.reset.newPw")} htmlFor="password" hint={t("auth.register.pwHint")}>
        <PasswordInput id="password" autoComplete="new-password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} />
      </Field>
      <Field label={t("auth.reset.repeat")} htmlFor="confirm">
        <PasswordInput id="confirm" autoComplete="new-password" required minLength={8} value={confirm} onChange={(e) => setConfirm(e.target.value)} />
      </Field>
      <Button type="submit" loading={loading} className="w-full">{t("auth.reset.submit")}</Button>
    </form>
  );
}
