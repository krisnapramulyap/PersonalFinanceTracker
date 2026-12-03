"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Button, Field, Input } from "@/components/ui";
import { GoogleButton } from "@/components/google-button";
import { PasswordInput } from "@/components/password-input";
import { api } from "@/lib/api";
import { friendlyError } from "@/lib/utils";

export function LoginForm() {
  const router = useRouter();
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
      <h2 className="text-lg font-semibold">Masuk</h2>
      <GoogleButton label="Masuk dengan Google" />
      <Field label="Email" htmlFor="email">
        <Input id="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="nama@email.com" />
      </Field>
      <Field label="Kata sandi" htmlFor="password">
        <PasswordInput id="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
      </Field>
      <div className="-mt-2 text-right"><Link href="/forgot-password" className="text-sm font-medium text-brand-700 hover:underline dark:text-brand-400">Lupa kata sandi?</Link></div>
      <Button type="submit" loading={loading} className="w-full">Masuk</Button>
      <p className="text-center text-sm text-slate-500">
        Belum punya akun?{" "}
        <Link href="/register" className="font-semibold text-brand-700 hover:underline dark:text-brand-400">Daftar gratis</Link>
      </p>
    </form>
  );
}
