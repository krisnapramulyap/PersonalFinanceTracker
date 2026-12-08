import { ChartColumn, HandCoins, Inbox, Plus, Receipt, ShieldCheck, Sparkles, Target, Wallet, type LucideIcon } from "lucide-react";
import type { MsgKey } from "@/i18n/messages";

export interface GuideStep {
  id: "welcome" | "accounts" | "record" | "budget" | "reminders" | "debts" | "reports" | "inbox" | "safe";
  icon: LucideIcon;
  /** halaman untuk dicoba; "add" = buka pencatatan transaksi */
  href: string | "add" | null;
}

export const GUIDE_STEPS: GuideStep[] = [
  { id: "welcome", icon: Sparkles, href: null },
  { id: "accounts", icon: Wallet, href: "/rekening" },
  { id: "record", icon: Plus, href: "add" },
  { id: "budget", icon: Target, href: "/anggaran" },
  { id: "reminders", icon: Receipt, href: "/tagihan" },
  { id: "debts", icon: HandCoins, href: "/utang-piutang" },
  { id: "reports", icon: ChartColumn, href: "/laporan" },
  { id: "inbox", icon: Inbox, href: "/kotak-masuk" },
  { id: "safe", icon: ShieldCheck, href: "/pengaturan/cadangan" },
];

export const stepKey = (id: GuideStep["id"], part: "title" | "desc" | "t1" | "t2" | "t3") => `guide.s.${id}.${part}` as MsgKey;
