"use client";
import { aiHeaders } from "@/lib/ai-key";

export class ApiError extends Error {
  constructor(message: string, public status: number, public code?: string) { super(message); }
}

type Opts = { method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE"; body?: unknown; query?: Record<string, string | number | boolean | undefined | null> };

/**
 * Memanggil API aplikasi. Gagal jaringan dilempar sebagai TypeError("Failed to fetch") apa adanya
 * agar logika offline (antrean lokal) dapat membedakannya dari error server.
 */
export async function api<T = unknown>(path: string, opts: Opts = {}): Promise<T> {
  const qs = opts.query
    ? "?" + new URLSearchParams(Object.entries(opts.query).filter(([, v]) => v !== undefined && v !== null && v !== "").map(([k, v]) => [k, String(v)])).toString()
    : "";
  const res = await fetch(path + (qs === "?" ? "" : qs), {
    method: opts.method ?? (opts.body !== undefined ? "POST" : "GET"),
    headers: { ...(opts.body !== undefined ? { "content-type": "application/json" } : {}), ...(path.startsWith("/api/ai/") ? aiHeaders() : {}) },
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    credentials: "same-origin",
  });
  if (res.status === 401 && !path.startsWith("/api/auth/")) {
    window.location.assign("/login");
    throw new ApiError("Sesi berakhir. Silakan masuk kembali.", 401);
  }
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError((json as { error?: string }).error ?? `Permintaan gagal (${res.status})`, res.status, (json as { code?: string }).code);
  return json as T;
}

/** Unggah berkas mentah (mis. foto struk) sebagai lampiran transaksi. */
export async function uploadAttachment(blob: Blob, params: { ref: string; kind: "transaction" | "transfer"; name: string }): Promise<{ id: string }> {
  const qs = new URLSearchParams(params).toString();
  const res = await fetch(`/api/attachments?${qs}`, { method: "POST", headers: { "content-type": blob.type || "image/jpeg" }, body: blob, credentials: "same-origin" });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError((json as { error?: string }).error ?? "Unggah gagal", res.status);
  return json as { id: string };
}
