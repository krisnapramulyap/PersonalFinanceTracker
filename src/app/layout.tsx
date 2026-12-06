import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import { Toaster } from "sonner";
import "./globals.css";
import { I18nProvider } from "@/i18n/provider";
import { getT } from "@/i18n/server";

const font = Plus_Jakarta_Sans({ subsets: ["latin"], variable: "--font-sans", display: "swap" });

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getT();
  return {
  title: { default: "Smart Finance Tracker", template: "%s · Smart Finance" },
  description: t("meta.description"),
  applicationName: "Smart Finance Tracker",
  appleWebApp: { capable: true, title: "Smart Finance", statusBarStyle: "default" },
  icons: { apple: "/icons/apple-touch-icon.png" },
  formatDetection: { telephone: false },
  };
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f8fafc" },
    { media: "(prefers-color-scheme: dark)", color: "#020617" },
  ],
};

// Pasang kelas tema sebelum render agar tidak berkedip
const themeScript = `(function(){try{var t=localStorage.getItem('sft-theme')||'system';var d=t==='dark'||(t==='system'&&matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.classList.toggle('dark',d)}catch(e){}try{if(sessionStorage.getItem('sft-skip-lock')!=='1')for(var k in localStorage){if(k.indexOf('sft-pin:')===0){document.documentElement.dataset.lock='1';break}}}catch(e){}})()`;

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const { locale } = await getT();
  return (
    <html lang={locale} className={font.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="font-sans">
        <I18nProvider locale={locale}>{children}</I18nProvider>
        <Toaster position="top-center" closeButton toastOptions={{ classNames: {
          // warna sendiri (kontras WCAG AA) menggantikan richColors bawaan yang kontrasnya kurang
          toast: "!border !border-slate-200 !bg-white !text-slate-900 dark:!border-slate-700 dark:!bg-slate-800 dark:!text-slate-100",
          success: "[&_[data-icon]]:!text-emerald-700 dark:[&_[data-icon]]:!text-emerald-400",
          error: "[&_[data-icon]]:!text-red-600 dark:[&_[data-icon]]:!text-red-400",
        } }} />
      </body>
    </html>
  );
}
