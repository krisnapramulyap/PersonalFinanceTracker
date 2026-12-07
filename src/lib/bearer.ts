/** Token dari header `Authorization: Bearer <token>` (klien native), atau null bila tidak ada/bentuknya salah. */
export function bearerToken(header: string | null | undefined): string | null {
  const m = /^Bearer\s+([A-Za-z0-9_-]{20,200})$/.exec((header ?? "").trim());
  return m ? m[1] : null;
}
