import {
  ArrowLeftRight, Bell, Bot, ChartColumn, FileUp, HandCoins, LayoutDashboard, PiggyBank, Receipt, Repeat, Settings, Target, Wallet,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  href: string;
  label: string;
  short?: string;
  icon: LucideIcon;
}

export const NAV_ITEMS: NavItem[] = [
  { href: "/dashboard", label: "Dashboard", short: "Home", icon: LayoutDashboard },
  { href: "/transaksi", label: "Transaksi", icon: ArrowLeftRight },
  { href: "/rekening", label: "Rekening", icon: Wallet },
  { href: "/anggaran", label: "Anggaran", icon: Target },
  { href: "/utang-piutang", label: "Utang & Piutang", icon: HandCoins },
  { href: "/tagihan", label: "Tagihan & Cicilan", icon: Receipt },
  { href: "/langganan", label: "Langganan", icon: Repeat },
  { href: "/tabungan", label: "Target Tabungan", icon: PiggyBank },
  { href: "/laporan", label: "Laporan", icon: ChartColumn },
  { href: "/impor", label: "Import Mutasi", icon: FileUp },
  { href: "/asisten", label: "AI Assistant", icon: Bot },
  { href: "/notifikasi", label: "Notifikasi", icon: Bell },
  { href: "/pengaturan", label: "Pengaturan", icon: Settings },
];

/** Menu utama di bottom navigation HP (sisanya di "Lainnya"). */
export const MOBILE_PRIMARY = ["/dashboard", "/transaksi", "/laporan"];
