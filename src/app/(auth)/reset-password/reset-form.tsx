"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button, Field } from "@/components/ui";
import { PasswordInput } from "@/components/password-input";
import { api } from "@/lib/api";
import { friendlyError } from "@/lib/utils";

export function ResetForm() {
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
    if (password !== confirm) return toast.error("Konfirmasi kata sandi tidak sama.");
    setLoading(true);
    try {
      await api("/api/auth/reset", { body: { token, password } });
      toast.success("Kata sandi diperbarui. Silakan masuk.");
      router.replace("/login");
    } catch (err) {
      setLoading(false);
      const msg = friendlyError(err);
      if (/tidak valid atau sudah kedaluwarsa/.test(msg)) setExpired(true); else toast.error(msg);
    }
  }

  if (!token || expired) {
    return (
      <div className="space-y-4 text-center">
        <h2 className="text-lg font-semibold">Tautan tidak berlaku</h2>
        <p className="text-sm text-slate-600 dark:text-slate-300">Tautan reset ini tidak valid, sudah dipakai, atau sudah kedaluwarsa.</p>
        <Link href="/forgot-password" className="block text-sm font-semibold text-brand-700 hover:underline dark:text-brand-400">Minta tautan baru</Link>
      </div>
    );
  }
  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <h2 className="text-lg font-semibold">Buat kata sandi baru</h2>
      <Field label="Kata sandi baru" htmlFor="password" hint="Minimal 8 karakter">
        <PasswordInput id="password" autoComplete="new-password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} />
      </Field>
      <Field label="Ulangi kata sandi" htmlFor="confirm">
        <PasswordInput id="confirm" autoComplete="new-password" required minLength={8} value={confirm} onChange={(e) => setConfirm(e.target.value)} />
      </Field>
      <Button type="submit" loading={loading} className="w-full">Simpan kata sandi</Button>
    </form>
  );
}
