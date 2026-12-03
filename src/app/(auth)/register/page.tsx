"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Suspense, useState } from "react";
import { toast } from "sonner";
import { Button, Field, Input } from "@/components/ui";
import { GoogleButton } from "@/components/google-button";
import { PasswordInput } from "@/components/password-input";
import { api } from "@/lib/api";
import { friendlyError } from "@/lib/utils";

export default function RegisterPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (password.length < 8) {
      toast.error("Kata sandi minimal 8 karakter.");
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
    toast.success("Akun berhasil dibuat. Selamat datang!");
    router.replace("/dashboard");
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <h2 className="text-lg font-semibold">Buat akun</h2>
      <Suspense><GoogleButton label="Daftar dengan Google" /></Suspense>
      <Field label="Nama" htmlFor="name">
        <Input id="name" autoComplete="name" required maxLength={100} value={name} onChange={(e) => setName(e.target.value)} placeholder="Nama panggilan" />
      </Field>
      <Field label="Email" htmlFor="email">
        <Input id="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="nama@email.com" />
      </Field>
      <Field label="Kata sandi" htmlFor="password" hint="Minimal 8 karakter.">
        <PasswordInput id="password" autoComplete="new-password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} />
      </Field>
      <Button type="submit" loading={loading} className="w-full">Daftar</Button>
      <p className="text-center text-sm text-slate-500">
        Sudah punya akun?{" "}
        <Link href="/login" className="font-semibold text-brand-700 hover:underline dark:text-brand-400">Masuk</Link>
      </p>
    </form>
  );
}
