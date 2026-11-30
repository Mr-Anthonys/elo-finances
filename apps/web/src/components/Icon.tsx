import {
  LayoutGrid, List, Wallet, CalendarDays, ReceiptText, Target, Sparkles, Settings, Users, ChevronRight, ChevronDown, Plus, X, Eye, EyeOff,
  ArrowDownToLine, ArrowUpFromLine, Bell, Lock, House, Plane, ShieldCheck, Car, ShoppingBag, Utensils, Heart, Smartphone, Tv, ChartColumn,
  TrendingUp, Search, Download, Pencil, Trash2, Check, Info, Menu, LogOut, Sun, Infinity as InfinityIcon, BookOpen, CircleDollarSign, Pause, Play,
  Briefcase, CircleHelp, Undo2, ArrowLeftRight, RefreshCw, TriangleAlert, Landmark, PiggyBank, Mail, KeyRound, CalendarClock, Archive,
  type LucideIcon,
} from 'lucide-react';

/** Nomes do protótipo → ícones Lucide. */
const MAP: Record<string, LucideIcon> = {
  grid: LayoutGrid, list: List, wallet: Wallet, calendar: CalendarDays, salary: ReceiptText, target: Target, spark: Sparkles,
  settings: Settings, people: Users, chevron: ChevronRight, down: ChevronDown, plus: Plus, close: X, eye: Eye, eyeoff: EyeOff,
  income: ArrowDownToLine, expense: ArrowUpFromLine, bell: Bell, lock: Lock, home: House, plane: Plane, shield: ShieldCheck,
  car: Car, shopping: ShoppingBag, food: Utensils, heart: Heart, phone: Smartphone, screen: Tv, chart: ChartColumn, trend: TrendingUp,
  search: Search, download: Download, edit: Pencil, trash: Trash2, check: Check, info: Info, menu: Menu, logout: LogOut, sun: Sun,
  infinity: InfinityIcon, book: BookOpen, coin: CircleDollarSign, pause: Pause, play: Play, briefcase: Briefcase, help: CircleHelp,
  undo: Undo2, transfer: ArrowLeftRight, refresh: RefreshCw, alert: TriangleAlert, bank: Landmark, piggy: PiggyBank, mail: Mail,
  key: KeyRound, clock: CalendarClock, archive: Archive,
};

export function Icon({ name, className = '', label }: { name: string; className?: string; label?: string }) {
  const C = MAP[name] ?? CircleDollarSign;
  return <C className={`icon ${className}`} strokeWidth={1.7} aria-hidden={label ? undefined : true} aria-label={label} role={label ? 'img' : undefined} />;
}

export const GOAL_ICON: Record<string, string> = { emergency: 'shield', home: 'home', car: 'car', travel: 'plane', debt: 'wallet', custom: 'target' };
export const GOAL_TONE: Record<string, string> = { emergency: 'peach', home: 'green', car: 'peach', travel: '', debt: '', custom: '' };
