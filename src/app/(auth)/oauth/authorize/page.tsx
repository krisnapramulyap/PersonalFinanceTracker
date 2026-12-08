import { getT } from "@/i18n/server";
import { CLIENT_ID, redirectAllowed } from "@/server/oauth";
import { Consent } from "./consent";

export const dynamic = "force-dynamic";

/** Persetujuan masuk untuk aplikasi native (OAuth Authorization Code + PKCE). Parameter yang tidak sah TIDAK pernah dialihkan ke redirect_uri. */
export default async function AuthorizePage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { t } = await getT();
  const s = await searchParams;
  const valid =
    s.response_type === "code" && s.client_id === CLIENT_ID && !!s.redirect_uri && redirectAllowed(s.redirect_uri) &&
    s.code_challenge_method === "S256" && /^[A-Za-z0-9_-]{43}$/.test(s.code_challenge ?? "");
  if (!valid) return <p role="alert" className="text-sm text-red-600">{t("oauth.invalid")}</p>;
  return <Consent p={{ client_id: s.client_id!, redirect_uri: s.redirect_uri!, code_challenge: s.code_challenge!, code_challenge_method: "S256", state: s.state }} />;
}
