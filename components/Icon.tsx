import {
  Activity, Baby, Bath, Calendar, Coins, Footprints, Heart, HeartHandshake, House, Leaf, Luggage, Moon,
  MountainSnow, Palette, Smile, Sofa, Sparkles, Sun, SunMedium, Sunrise, Timer, TrainFront, TramFront, TreePine,
  Trees, User, Users, Utensils, Wallet, Wine, Zap, type LucideIcon,
} from "lucide-react";
import type { IconName } from "@/lib/plan/options";

const ICONS: Record<IconName, LucideIcon> = {
  users: Users, "heart-handshake": HeartHandshake, house: House, baby: Baby, heart: Heart, user: User,
  leaf: Leaf, coins: Coins, wallet: Wallet, sparkles: Sparkles,
  timer: Timer, "sun-medium": SunMedium, sunrise: Sunrise, sun: Sun, luggage: Luggage, calendar: Calendar, moon: Moon,
  footprints: Footprints, "tram-front": TramFront, "train-front": TrainFront,
  utensils: Utensils, wine: Wine, palette: Palette, trees: Trees, "mountain-snow": MountainSnow, bath: Bath,
  activity: Activity, "tree-pine": TreePine, sofa: Sofa, smile: Smile, zap: Zap,
};

interface IconProps {
  name: IconName;
  size?: number;
  className?: string;
}

/** Pictograms only, never emojis: Lucide at stroke 1.5. */
export function Icon({ name, size = 24, className }: IconProps) {
  const Component = ICONS[name];
  return <Component size={size} strokeWidth={1.5} className={className} aria-hidden="true" />;
}
