import type React from "react";
import {
  Banknote, Briefcase, CalendarClock, Car, Circle, CircleEllipsis, Clapperboard, CreditCard, Gift,
  GraduationCap, HeartPulse, House, Landmark, Laptop, PiggyBank, Plane, Receipt, ShoppingBag,
  Smartphone, Sparkles, Store, TrendingUp, Utensils, Wallet, Coffee, Fuel, Zap, Wifi, Phone,
  Droplets, Repeat, Dumbbell, Baby, Shirt, Gamepad2, Music, Book, Bus, Heart, Star, type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";

export const ICONS: Record<string, LucideIcon> = {
  utensils: Utensils, car: Car, "shopping-bag": ShoppingBag, receipt: Receipt, "heart-pulse": HeartPulse,
  clapperboard: Clapperboard, "graduation-cap": GraduationCap, house: House, "calendar-clock": CalendarClock,
  "trending-up": TrendingUp, plane: Plane, landmark: Landmark, "circle-ellipsis": CircleEllipsis,
  briefcase: Briefcase, sparkles: Sparkles, laptop: Laptop, store: Store, gift: Gift, wallet: Wallet,
  banknote: Banknote, "piggy-bank": PiggyBank, "credit-card": CreditCard, smartphone: Smartphone,
  coffee: Coffee, fuel: Fuel, zap: Zap, wifi: Wifi, phone: Phone, droplets: Droplets, dumbbell: Dumbbell,
  baby: Baby, shirt: Shirt, gamepad: Gamepad2, music: Music, book: Book, bus: Bus, heart: Heart, star: Star,
  repeat: Repeat, circle: Circle,
};

export const ACCOUNT_TYPE_ICON: Record<string, string> = {
  cash: "banknote", bank: "landmark", ewallet: "smartphone", savings: "piggy-bank", credit: "credit-card", investment: "trending-up", other: "wallet",
};

/**
 * Lencana ikon untuk kategori / rekening. Warna dasar dari data (bebas), tetapi warna ikon disesuaikan per tema
 * agar kontrasnya cukup: lebih gelap di mode terang, lebih terang di mode gelap. Latar berupa tint lembut + cincin tipis.
 */
export function IconBadge({
  icon, color, size = "md", className, plain,
}: { icon?: string | null; color?: string | null; size?: "sm" | "md" | "lg"; className?: string; plain?: boolean }) {
  const Icon = ICONS[icon ?? ""] ?? Circle;
  const c = /^#[0-9a-f]{6}$/i.test(color ?? "") ? (color as string) : "#64748b";
  const box = size === "sm" ? "h-8 w-8 rounded-[10px]" : size === "lg" ? "h-12 w-12 rounded-2xl" : "h-10 w-10 rounded-xl";
  const ic = size === "sm" ? "h-4 w-4" : size === "lg" ? "h-6 w-6" : "h-5 w-5";
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center justify-center text-[color-mix(in_srgb,var(--ic)_68%,black)] dark:text-[color-mix(in_srgb,var(--ic)_55%,white)]",
        !plain && "bg-[color-mix(in_srgb,var(--ic)_13%,white)] ring-1 ring-inset ring-[color-mix(in_srgb,var(--ic)_22%,transparent)] dark:bg-[color-mix(in_srgb,var(--ic)_20%,#0f172a)] dark:ring-[color-mix(in_srgb,var(--ic)_30%,transparent)]",
        box, className,
      )}
      style={{ "--ic": c } as React.CSSProperties}
      aria-hidden
    >
      <Icon className={ic} strokeWidth={2} />
    </span>
  );
}
