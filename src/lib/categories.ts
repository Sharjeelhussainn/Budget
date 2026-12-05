// Colour and icon for each category (colours are CSS variables, so they follow light / dark mode).
import {
  ArrowDownLeft, ArrowUpRight, Car, Fuel, Gamepad2, Gift, GraduationCap, HandHeart, HeartPulse, House, Landmark,
  Plane, Receipt, Shapes, ShoppingBag, TrendingUp, Tv, User, Users, UtensilsCrossed, Wrench, type LucideIcon,
} from 'lucide-react'

const ICONS: Record<string, LucideIcon> = {
  'home-family': House, fuel: Fuel, 'food-eating-out': UtensilsCrossed, subscriptions: Tv, 'gifts-occasions': Gift,
  'personal-expenses': User, 'car-maintenance': Wrench, bills: Receipt, shopping: ShoppingBag, travel: Plane,
  'sports-gaming': Gamepad2, education: GraduationCap, 'charity-fitrana': HandHeart, 'health-medical': HeartPulse,
  'ride-hailing': Car, 'taxes-fees': Landmark, misc: Shapes, investments: TrendingUp, kameti: Users, lent: ArrowUpRight,
  'repaid-by-me': ArrowDownLeft,
}

export interface CatStyle {
  swatch: string
  tint: string
  fg: string
  Icon: LucideIcon
}

export function catStyle(id: string): CatStyle {
  const key = ICONS[id] ? id : 'misc'
  return { swatch: `var(--cat-${key})`, tint: `var(--cat-${key}-tint)`, fg: `var(--cat-${key}-fg)`, Icon: ICONS[key] }
}

/** Short display name for tight places (tiles, legends). */
export function shortName(name: string): string {
  const map: Record<string, string> = {
    'Food & Eating Out': 'Food', 'Home & Family': 'Home', 'Personal Expenses': 'Personal', 'Car Maintenance': 'Car',
    'Gifts & Occasions': 'Gifts', 'Sports & Gaming': 'Sports', 'Charity & Fitrana': 'Charity', 'Health & Medical': 'Health',
    'Taxes & Fees': 'Taxes', 'Repaid (by me)': 'Repaid', Subscriptions: 'Subs', 'Ride-hailing': 'Rides',
  }
  return map[name] ?? name
}
