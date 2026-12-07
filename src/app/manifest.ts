import type { MetadataRoute } from "next";
import { getT } from "@/i18n/server";

export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const { locale, t } = await getT();
  return {
    id: "/",
    name: "Smart Finance Tracker",
    short_name: "Smart Finance",
    description: t("meta.description"),
    lang: locale,
    start_url: "/dashboard",
    scope: "/",
    display: "standalone",
    orientation: "any",
    background_color: "#F7F7F4", // warna splash screen
    theme_color: "#47745D",
    categories: ["finance", "productivity"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: t("app.shortcutAdd"), url: "/dashboard?add=1", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: t("app.shortcutVoice"), url: "/dashboard?add=voice", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: t("app.shortcutScan"), url: "/dashboard?add=scan", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: t("tx.title"), url: "/transaksi", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
