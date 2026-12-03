"use client";
import Link from "next/link";
import { useState } from "react";
import { MailCheck } from "lucide-react";
import { toast } from "sonner";
import { Button, Field, Input } from "@/components/ui";
import { api } from "@/lib/api";
import { friendlyError } from "@/lib/utils";

export function ForgotForm() {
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
        <h2 className="text-lg font-semibold">Periksa email Anda</h2>
        <p className="text-sm text-slate-600 dark:text-slate-300">Jika <strong>{email}</strong> terdaftar, kami telah mengirim tautan untuk mengatur ulang kata sandi. Tautan berlaku 1 jam. Periksa juga folder spam.</p>
        <Link href="/login" className="block text-sm font-semibold text-brand-700 hover:underline dark:text-brand-400">Kembali ke halaman masuk</Link>
      </div>
    );
  }
  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <h2 className="text-lg font-semibold">Lupa kata sandi</h2>
      <p className="text-sm text-slate-500">Masukkan email akun Anda. Kami kirim tautan untuk membuat kata sandi baru.</p>
      <Field label="Email" htmlFor="email">
        <Input id="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="nama@email.com" />
      </Field>
      <Button type="submit" loading={loading} className="w-full">Kirim tautan</Button>
      <p className="text-center text-sm"><Link href="/login" className="font-semibold text-brand-700 hover:underline dark:text-brand-400">Kembali ke halaman masuk</Link></p>
    </form>
  );
}
