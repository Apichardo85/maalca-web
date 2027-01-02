// Icono de cada módulo del catálogo (lib/module-catalog.ts) en el set de Lucide (docs/design/biblia.md §2).
// El campo `icon` (emoji) del catálogo queda solo para textos que van por correo o mensaje; en pantalla se usa esto.
import type { LucideIcon } from 'lucide-react';
import {
  Armchair, BellRing, Blocks, BookOpen, Calculator, CalendarDays, Car, ChartColumn, ChefHat, ClipboardList,
  Clock, Droplets, FilePen, FileText, Globe, ListPlus, Mail, Monitor, NotebookText, Package, PenLine,
  ReceiptText, Ship, Tags, Truck, Users, UtensilsCrossed, Wallet, Wrench, Scissors, ShoppingBag, HandHeart,
} from 'lucide-react';
import { cn } from '@/lib/utils';

const MODULE_ICONS: Record<string, LucideIcon> = {
  catalog: Package,
  vehicles: Car,
  works: BookOpen,
  readers: Mail,
  page: Globe,
  orders: ReceiptText,
  kitchen: ChefHat,
  station: BellRing,
  pos: Calculator,
  board: Monitor,
  queue: Armchair,
  invoices: FileText,
  reservations: UtensilsCrossed,
  shipping: Package,
  contracts: FilePen,
  routes: Truck,
  expenses: Wallet,
  fiscal: ReceiptText,
  quality: Droplets,
  equipment: Wrench,
  pricelists: Tags,
  inventory: ClipboardList,
  proposals: PenLine,
  staff: Users,
  workforce: Clock,
  modifiers: ListPlus,
  appointments: CalendarDays,
  servicelog: NotebookText,
  embarques: Ship,
  metrics: ChartColumn,
};

export function moduleIcon(token: string): LucideIcon {
  return MODULE_ICONS[token] ?? Blocks;
}

/** Icono de un módulo dentro de un recuadro suave con el color del negocio. */
export function ModuleIcon({ token, size = 'md', className }: { token: string; size?: 'sm' | 'md'; className?: string }) {
  const Icon = moduleIcon(token);
  return (
    <span
      className={cn(
        'inline-flex flex-shrink-0 items-center justify-center rounded-lg bg-brand-primary/10 text-brand-primary',
        size === 'sm' ? 'h-8 w-8' : 'h-10 w-10',
        className,
      )}
      aria-hidden="true"
    >
      <Icon className={size === 'sm' ? 'h-4 w-4' : 'h-5 w-5'} strokeWidth={1.75} />
    </span>
  );
}

// Icono por tipo de negocio (lib/templates/registry.ts). BUSINESS_TYPE_ICONS (emoji) queda para la tarjeta pública.
const BUSINESS_TYPE_LUCIDE: Record<string, LucideIcon> = {
  restaurant: UtensilsCrossed,
  barber: Scissors,
  service: Wrench,
  retail: ShoppingBag,
  community: HandHeart,
  dealer: Car,
  creator: PenLine,
  publisher: BookOpen,
  embarque: Ship,
};

export function businessTypeIcon(type: string | null | undefined): LucideIcon {
  return (type && BUSINESS_TYPE_LUCIDE[type]) || Blocks;
}
