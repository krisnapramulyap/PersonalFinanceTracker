"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { MailCheck } from "lucide-react";
import { toast } from "sonner";
import { Button, Field, Input } from "@/components/ui";
import { PasswordInput } from "@/components/password-input";
import { getSupabase } from "@/lib/supabase/client";
import { friendlyError } from "@/lib/utils";

export default function RegisterPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (password.length < 8) {
      toast.error("Kata sandi minimal 8 karakter.");
      return;
    }
    setLoading(true);
    const { data, error } = await getSupabase().auth.signUp({
      email: email.trim(),
      password,
      options: {
        data: { full_name: name.trim() },
        emailRedirectTo: `${window.location.origin}/auth/callback`,
      },
    });
    setLoading(false);
    if (error) {
      toast.error(friendlyError(error));
      return;
    }
    if (data.session) {
      toast.success("Akun berhasil dibuat. Selamat datang!");
      router.replace("/dashboard");
      router.refresh();
    } else {
      // Supabase mewajibkan konfirmasi email
      setSentTo(email.trim());
    }
  }

  if (sentTo) {
    return (
      <div className="space-y-3 text-center">
        <MailCheck className="mx-auto h-10 w-10 text-brand-600" />
        <h2 className="text-lg font-semibold">Cek email Anda</h2>
        <p className="text-sm text-slate-500">Kami mengirim tautan konfirmasi ke <b>{sentTo}</b>. Klik tautan tersebut untuk mengaktifkan akun.</p>
        <Link href="/login" className="inline-block text-sm font-semibold text-brand-700 hover:underline">Kembali ke halaman masuk</Link>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <h2 className="text-lg font-semibold">Buat akun</h2>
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
