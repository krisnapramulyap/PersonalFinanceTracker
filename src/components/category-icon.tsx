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
  cash: "banknote", bank: "landmark", ewallet: "smartphone", savings: "piggy-bank", credit: "credit-card", other: "wallet",
};

/** Ikon bulat berwarna untuk kategori / rekening. */
export function IconBadge({
  icon, color, size = "md", className,
}: { icon?: string | null; color?: string | null; size?: "sm" | "md" | "lg"; className?: string }) {
  const Icon = ICONS[icon ?? ""] ?? Circle;
  const c = color ?? "#64748b";
  const box = size === "sm" ? "h-8 w-8" : size === "lg" ? "h-12 w-12" : "h-10 w-10";
  const ic = size === "sm" ? "h-4 w-4" : size === "lg" ? "h-6 w-6" : "h-5 w-5";
  return (
    <span
      className={cn("inline-flex shrink-0 items-center justify-center rounded-full", box, className)}
      style={{ backgroundColor: `${c}1f`, color: c }}
      aria-hidden
    >
      <Icon className={ic} />
    </span>
  );
}
