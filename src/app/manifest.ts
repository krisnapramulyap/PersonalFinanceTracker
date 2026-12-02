import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Smart Finance Tracker",
    short_name: "Smart Finance",
    description: "Catat dan kelola keuangan pribadi — ketik, bicara, atau foto struk.",
    lang: "id",
    start_url: "/dashboard",
    scope: "/",
    display: "standalone",
    orientation: "any",
    background_color: "#ecfdf5", // warna splash screen
    theme_color: "#059669",
    categories: ["finance", "productivity"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Catat transaksi", url: "/dashboard?add=1", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Transaksi", url: "/transaksi", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
