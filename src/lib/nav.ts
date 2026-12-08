import {
  ArrowLeftRight, Bell, BookOpen, Bot, ChartColumn, CreditCard, FileUp, HandCoins, Inbox, LayoutDashboard, PiggyBank, Receipt, Repeat, Settings, Target, TrendingUp, Wallet,
  type LucideIcon,
} from "lucide-react";
import type { MsgKey } from "@/i18n/messages";

export interface NavItem {
  href: string;
  label: MsgKey;
  short?: MsgKey;
  icon: LucideIcon;
}

export const NAV_ITEMS: NavItem[] = [
  { href: "/dashboard", label: "nav.dashboard", short: "nav.dashboard.short", icon: LayoutDashboard },
  { href: "/transaksi", label: "nav.transactions", icon: ArrowLeftRight },
  { href: "/rekening", label: "nav.accounts", icon: Wallet },
  { href: "/anggaran", label: "nav.budgets", icon: Target },
  { href: "/utang-piutang", label: "nav.debts", icon: HandCoins },
  { href: "/tagihan", label: "nav.bills", icon: Receipt },
  { href: "/langganan", label: "nav.subscriptions", icon: Repeat },
  { href: "/tabungan", label: "nav.savings", icon: PiggyBank },
  { href: "/investasi", label: "nav.investments", icon: TrendingUp },
  { href: "/laporan", label: "nav.reports", icon: ChartColumn },
  { href: "/kartu-kredit", label: "nav.cards", icon: CreditCard },
  { href: "/kotak-masuk", label: "nav.inbox", icon: Inbox },
  { href: "/impor", label: "nav.import", icon: FileUp },
  { href: "/asisten", label: "nav.assistant", icon: Bot },
  { href: "/panduan", label: "nav.guide", icon: BookOpen },
  { href: "/notifikasi", label: "nav.notifications", icon: Bell },
  { href: "/pengaturan", label: "nav.settings", icon: Settings },
];

/** Menu utama di bottom navigation HP (sisanya di "Lainnya"). */
export const MOBILE_PRIMARY = ["/dashboard", "/transaksi", "/rekening"];

/** Pengelompokan menu "Lainnya" di HP. Setiap menu di luar MOBILE_PRIMARY harus ada tepat di satu kelompok (dijaga tes). */
export const MORE_GROUPS: { title: MsgKey; hrefs: string[] }[] = [
  { title: "nav.group.finance", hrefs: ["/anggaran", "/utang-piutang", "/tagihan", "/langganan", "/tabungan", "/investasi", "/kartu-kredit"] },
  { title: "nav.group.tools", hrefs: ["/laporan", "/kotak-masuk", "/impor", "/asisten"] },
  { title: "nav.group.account", hrefs: ["/panduan", "/notifikasi", "/pengaturan"] },
];
