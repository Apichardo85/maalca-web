'use client';

import { buttonClasses } from '@/components/ds/Button';
import type { LucideIcon } from 'lucide-react';
import { Banknote, CreditCard, Landmark, BookOpen, Receipt, Monitor, ShoppingCart, Tag, CircleCheck, ChevronDown, Info } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSimpleLanguage } from '@/hooks/useSimpleLanguage';
import { ModuleIntro } from '@/components/space/ModuleIntro';
import { useToast } from '@/hooks/useToast';
import { CustomerPicker } from '@/components/ui/CustomerPicker';
import { useOrdersRealtime } from '@/hooks/useOrdersRealtime';
import { Toast } from '@/components/ui/Toast';
import { useBarcodeScanner } from '@/hooks/useBarcodeScanner';
import { findByBarcode, normalizeBarcode } from '@/lib/barcode';
import type { BrandInfo } from '@/lib/pdf/document';
import { printReceipt, type ReceiptData } from '@/lib/pos-receipt';

export interface PosItem {
  id: string;
  name: string;
  price: number;
  category?: string | null;
  imageUrl?: string | null;
  barcode?: string | null;
  description?: string | null;
  status?: string | null;
  isDemo?: boolean;
}

interface CartLine {
  itemId: string;
  name: string;
  price: number;
  qty: number;
}

export interface CustomerOption {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
}

interface Props {
  slug: string;
  affiliateId: string;
  currency: 'USD' | 'DOP';
  items: PosItem[];
  businessType: string;
  customers: CustomerOption[];
  brand: BrandInfo;
}

// Mismo criterio que Propuestas/Reservas (tareas #330/#352): un sentinel para "cliente nuevo"
// en vez de un string vacío, así el <select> puede distinguir "no elegí nada todavía" de
// "elegí escribir uno nuevo a mano".
const NEW_CUSTOMER = '__new__';

// "Tarjeta" ya no es solo una etiqueta — genera un cobro real de Stripe (Checkout Session
// contra la cuenta Connect del negocio) que el cliente paga con su propio teléfono via QR/link.
// Efectivo/Otro se quedan igual que antes: el cobro ya pasó por fuera, esto solo lo registra.
const PAYMENT_METHODS: { value: string; es: string; en: string; icon: LucideIcon }[] = [
  { value: 'Cash', es: 'Efectivo', en: 'Cash', icon: Banknote },
  { value: 'Card', es: 'Tarjeta (QR)', en: 'Card (QR)', icon: CreditCard },
  { value: 'Transfer', es: 'Transferencia', en: 'Bank transfer', icon: Landmark },
  { value: 'Credit', es: 'A crédito', en: 'On credit', icon: BookOpen },
  { value: 'Other', es: 'Otro', en: 'Other', icon: Receipt },
];

const ALL_TAB = '__all__';

interface CheckoutModalState {
  orderId: string;
  url: string;
}

export function PosContent({ slug, affiliateId, currency, items, businessType, customers, brand }: Props) {
  const { language } = useSimpleLanguage();
  const getText = (es: string, en: string) => (language === 'es' ? es : en);
  const toast = useToast();

  const [cart, setCart] = useState<CartLine[]>([]);
  const [category, setCategory] = useState(ALL_TAB);
  const [productQuery, setProductQuery] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<string | null>(null);
  const [charging, setCharging] = useState(false);
  // Propina — solo Restaurante (ver businessType prop). null = sin propina, number = % del
  // preset elegido, 'custom' = usa customTip.
  const [tipMode, setTipMode] = useState<number | 'custom' | null>(null);
  const [customTip, setCustomTip] = useState('');
  // Split de cuenta — solo Restaurante. Es una CALCULADORA, no un sistema de cobros parciales:
  // el pedido sigue siendo UNO solo (un solo descuento de stock, un solo ticket en Cocina) sin
  // importar el método de pago elegido — dividir en N cobros reales de Stripe o N registros de
  // efectivo duplicaría el descuento de inventario y generaría N tickets fantasma en el Kitchen
  // Display para la misma mesa. En vez de eso, el mesero ve cuánto le toca a cada persona y
  // cobra el total como siempre (efectivo mixto, una sola tarjeta, etc.) — la división queda
  // anotada en Notes para referencia.
  const [splitCount, setSplitCount] = useState<number | null>(null);
  // Solo informativo para el personal (nombre/foto/descripción) — no agrega al carrito.
  const [infoItem, setInfoItem] = useState<PosItem | null>(null);
  // Cliente del pedido — antes el POS ni pedía ni dejaba seleccionar nombre, y las órdenes
  // llegaban sin identificar a Cocina/panel de Pedidos. Mismo patrón de selector-con-autofill
  // que Reservas/Propuestas.
  const [selectedCustomerId, setSelectedCustomerId] = useState(NEW_CUSTOMER);
  const [customerName, setCustomerName] = useState('');

  // Lista de precios del cliente elegido (mayorista, etc.): el POS cobra con ese precio, igual que la tienda.
  const [memberList, setMemberList] = useState<{ name: string; prices: Map<string, number> } | null>(null);
  const basePrice = (itemId: string, fallback: number) => items.find((i) => i.id === itemId)?.price ?? fallback;
  function applyList(list: { name: string; prices: Map<string, number> } | null) {
    setMemberList(list);
    setCart((prev) => prev.map((l) => ({ ...l, price: list?.prices.get(l.itemId) ?? basePrice(l.itemId, l.price) })));
  }

  function selectCustomer(id: string) {
    setSelectedCustomerId(id);
    if (id === NEW_CUSTOMER) {
      setCustomerName('');
      applyList(null);
      return;
    }
    const found = customers.find((c) => c.id === id);
    if (found) setCustomerName(found.name);
    fetch(`/api/space/${slug}/customers/${id}/price-list`, { cache: 'no-store' })
      .then((r) => (r.status === 200 ? r.json() : null))
      .then((d: { name: string; prices: { itemId: string; price: number }[] } | null) =>
        applyList(d ? { name: d.name, prices: new Map(d.prices.map((p) => [p.itemId, p.price])) } : null),
      )
      .catch(() => applyList(null));
  }

  // "Vender en el POS a su nombre" desde la ficha del cliente: llega como ?customer=<id>.
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get('customer');
    if (id && customers.some((c) => c.id === id)) selectCustomer(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Cobro real con Stripe (QR) — mientras esto no sea null, el pedido está Pending esperando
  // que el cliente pague desde su teléfono. Se cierra solo cuando llega el evento de SignalR.
  const [checkoutModal, setCheckoutModal] = useState<CheckoutModalState | null>(null);

  // Recibo de la última venta cobrada: se ofrece imprimir justo después de cobrar. `draftRef` guarda
  // la cuenta actual para poder armarlo cuando el carrito ya se limpió (p. ej. pago por QR vía SignalR).
  const [lastSale, setLastSale] = useState<ReceiptData | null>(null);
  const draftRef = useRef<Omit<ReceiptData, 'paymentLabel' | 'reference' | 'date'> | null>(null);

  // OrdersHub — mismo canal que usa Kitchen Display. Cuando el pedido Pending de este QR pasa
  // a Paid (confirmado por el webhook de Stripe Connect, no por esta pestaña), cerramos el
  // modal y limpiamos el carrito automáticamente — el mostrador no tiene que estar pendiente
  // de refrescar nada.
  const handleOrderUpdated = useCallback((raw: unknown) => {
    const order = raw as { id?: string; status?: string } | null;
    if (!order?.id) return;
    setCheckoutModal((prev) => {
      if (!prev || prev.orderId !== order.id) return prev;
      if (order.status !== 'Paid') return prev;
      toast.success(getText('Pago recibido.', 'Payment received.'));
      if (draftRef.current) setLastSale({ ...draftRef.current, paymentLabel: getText('Tarjeta', 'Card'), date: new Date() });
      setCart([]);
      setPaymentMethod(null);
      setTipMode(null);
      setCustomTip('');
      setSplitCount(null);
      return null;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useOrdersRealtime(affiliateId, handleOrderUpdated);

  const categories = useMemo(() => {
    const set = new Set<string>();
    items.forEach((i) => i.category && set.add(i.category));
    return Array.from(set);
  }, [items]);

  const pq = productQuery.trim().toLowerCase();
  const pqDigits = normalizeBarcode(productQuery);
  const searchedItems = pq
    ? items.filter((i) =>
        [i.name, i.description, i.category].some((v) => (v ?? '').toLowerCase().includes(pq)) ||
        (pqDigits.length >= 4 && normalizeBarcode(i.barcode).includes(pqDigits)))
    : items;
  const visibleItems = category === ALL_TAB ? searchedItems : searchedItems.filter((i) => i.category === category);
  const categoryCount = (c: string) => searchedItems.filter((i) => i.category === c).length;

  // Defensa extra por si currency llega vacío/inválido desde algún otro caller — Intl.NumberFormat
  // revienta con "Invalid currency code" en vez de degradar con gracia.
  const safeCurrency = currency === 'DOP' ? 'DOP' : 'USD';
  const fmt = (n: number) => new Intl.NumberFormat(safeCurrency === 'DOP' ? 'es-DO' : 'en-US', { style: 'currency', currency: safeCurrency }).format(n);

  function addToCart(item: PosItem) {
    setCart((prev) => {
      const existing = prev.find((l) => l.itemId === item.id);
      if (existing) {
        return prev.map((l) => (l.itemId === item.id ? { ...l, qty: l.qty + 1 } : l));
      }
      return [...prev, { itemId: item.id, name: item.name, price: memberList?.prices.get(item.id) ?? item.price, qty: 1 }];
    });
  }

  // Pistola lectora de código de barras: agrega el producto al cobro igual que tocarlo.
  function handleScan(code: string) {
    const hit = findByBarcode(items, code);
    if (hit) {
      addToCart(hit);
      toast.success(getText(`Agregado: ${hit.name}`, `Added: ${hit.name}`));
    } else {
      toast.error(getText(`Código no encontrado: ${code}`, `Barcode not found: ${code}`));
    }
  }
  useBarcodeScanner(handleScan);

  function changeQty(itemId: string, delta: number) {
    setCart((prev) =>
      prev
        .map((l) => (l.itemId === itemId ? { ...l, qty: l.qty + delta } : l))
        .filter((l) => l.qty > 0),
    );
  }

  const cartCount = cart.reduce((sum, l) => sum + l.qty, 0);
  const subtotal = cart.reduce((sum, l) => sum + l.price * l.qty, 0);
  const isRestaurant = businessType === 'restaurant';
  const tip = !isRestaurant
    ? 0
    : tipMode === 'custom'
      ? Math.max(0, Number(customTip) || 0)
      : tipMode
        ? subtotal * tipMode
        : 0;
  const total = subtotal + tip;
  draftRef.current = {
    businessName: brand.name,
    logoUrl: brand.logoUrl,
    primaryColor: brand.primaryColor,
    lines: cart.map((l) => ({ name: l.name, qty: l.qty, price: l.price })),
    subtotal,
    tip,
    total,
    currency,
    customerName: customerName.trim() || null,
    language: language === 'es' ? 'es' : 'en',
  };
  const perPersonTotal = splitCount && splitCount > 1 ? total / splitCount : null;
  const splitNote =
    splitCount && splitCount > 1
      ? getText(
          `Cuenta dividida entre ${splitCount} personas (${fmt(total / splitCount)} c/u).`,
          `Bill split ${splitCount} ways (${fmt(total / splitCount)} each).`,
        )
      : null;

  async function chargeSale() {
    if (cart.length === 0 || !paymentMethod) return;
    if (paymentMethod === 'Card') return chargeWithStripe();
    if (paymentMethod === 'Credit' && selectedCustomerId === NEW_CUSTOMER) {
      toast.error(getText('Elige el cliente al que le vendes a crédito.', 'Pick the customer you are selling to on credit.'));
      return;
    }

    setCharging(true);
    try {
      const res = await fetch(`/api/space/${slug}/pos`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: cart.map((l) => ({ itemId: l.itemId, name: l.name, price: l.price, qty: l.qty })),
          subtotal,
          tax: 0,
          tip,
          total,
          customerName: customerName.trim() || null,
          customerId: selectedCustomerId === NEW_CUSTOMER ? null : selectedCustomerId,
          priceListName: memberList?.name ?? null,
          notes: splitNote,
          currency,
          paymentMethod,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(data?.error?.message ?? getText('No pudimos registrar la venta.', "We couldn't register the sale."));
      }
      toast.success(getText('Venta registrada.', 'Sale registered.'));
      if (draftRef.current) {
        const ref = typeof data?.id === 'string' ? data.id.slice(-6).toUpperCase() : null;
        const pm = PAYMENT_METHODS.find((m) => m.value === paymentMethod);
        setLastSale({ ...draftRef.current, paymentLabel: pm ? getText(pm.es, pm.en) : '', reference: ref, date: new Date() });
      }
      setCart([]);
      setPaymentMethod(null);
      setTipMode(null);
      setCustomTip('');
      setSplitCount(null);
      setSelectedCustomerId(NEW_CUSTOMER);
      setCustomerName('');
      setMemberList(null);
    } catch (e) {
      const msg = e instanceof Error ? e.message : getText('Algo salió mal.', 'Something went wrong.');
      toast.error(msg);
    } finally {
      setCharging(false);
    }
  }

  // "Tarjeta (QR)" — crea el pedido Pending + una Checkout Session real de Stripe (misma cuenta
  // Connect del storefront público) y muestra el QR. El carrito NO se limpia acá: solo se
  // limpia cuando llega la confirmación real por SignalR (handleOrderUpdated), para que el
  // mostrador no pierda la cuenta si el cliente todavía no ha pagado.
  async function chargeWithStripe() {
    setCharging(true);
    try {
      const origin = window.location.origin;
      const res = await fetch(`/api/space/${slug}/pos/checkout`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: cart.map((l) => ({ itemId: l.itemId, name: l.name, price: l.price, qty: l.qty })),
          subtotal,
          tax: 0,
          tip,
          total,
          customerName: customerName.trim() || null,
          customerId: selectedCustomerId === NEW_CUSTOMER ? null : selectedCustomerId,
          priceListName: memberList?.name ?? null,
          notes: splitNote,
          currency,
          successUrl: `${origin}/pay/success`,
          cancelUrl: `${origin}/pay/cancel`,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        throw new Error(
          data?.error?.message ??
            getText('No pudimos generar el cobro con Stripe.', "We couldn't start the Stripe charge."),
        );
      }
      setCheckoutModal({ orderId: data.orderId, url: data.checkoutUrl });
    } catch (e) {
      const msg = e instanceof Error ? e.message : getText('Algo salió mal.', 'Something went wrong.');
      toast.error(msg);
    } finally {
      setCharging(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-gray-50 dark:bg-neutral-950 text-gray-900 dark:text-white lg:flex-row">
      {/* Grid de productos — táctil, botones grandes.
          min-w-0 es necesario: sin esto, un hijo flex-1 no se encoge por debajo de su ancho
          natural de contenido y el layout entero se corre a la derecha con scroll horizontal
          en laptops (el sidebar fijo de 240px reduce el ancho real disponible, pero los
          breakpoints de Tailwind (lg:) miden el viewport completo, no el espacio restante). */}
      <div className="min-w-0 flex-1 px-4 py-6 lg:px-6">
        <p className="text-xs uppercase tracking-widest font-semibold text-gray-400 dark:text-neutral-500">
          {getText('Tu espacio', 'Your space')}
        </p>
        <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-2xl font-bold">{getText('Punto de venta', 'Point of sale')}</h1>
          {/* Kiosko de autopedidos — existe desde hace rato (/{slug}/kiosk) pero no tenía ningún
              link visible en el dashboard, nadie lo podía encontrar sin la URL exacta. */}
          <a
            href={`/${slug}/kiosk`}
            target="_blank"
            rel="noopener noreferrer"
            className={buttonClasses('secondary', 'sm')}
          >
            <Monitor className="h-4 w-4 flex-shrink-0" strokeWidth={1.75} aria-hidden="true" /> {getText('Abrir kiosko de autopedidos', 'Open self-order kiosk')}
          </a>
        </div>

        <ModuleIntro
          id="pos"
          className="mt-3"
          summary={getText(
            'Cobra las ventas de mostrador: lo que vendes aquí cuenta en tus ventas y baja el inventario.',
            'Ring up counter sales: what you sell here counts as sales and lowers inventory.',
          )}
          steps={[
            getText('Toca los productos para agregarlos a la cuenta.', 'Tap products to add them to the order.'),
            getText('Revisa el total y elige cómo paga el cliente.', 'Check the total and choose how the customer pays.'),
            getText('Confirma el cobro; la venta queda registrada.', 'Confirm the payment; the sale is recorded.'),
          ]}
        />

        {/* Mini-cuenta pegajosa — solo mobile. En una pantalla angosta el panel completo del
            carrito queda abajo del todo del grid de productos, así que sin esto la persona
            agrega items "a ciegas" y no sabe qué lleva hasta bajar toda la página. En desktop
            no hace falta: el panel lateral ya está siempre visible (lg:sticky). */}
        {cart.length > 0 && (
          <button
            type="button"
            onClick={() => document.getElementById('pos-cart-panel')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
            className="sticky top-0 z-20 mt-3 flex w-full items-center justify-between gap-2 rounded-xl border border-brand-primary/30 bg-brand-primary px-4 py-3 text-white shadow-md lg:hidden"
          >
            <span className="flex items-center gap-2 text-sm font-semibold">
              <ShoppingCart className="h-4 w-4 flex-shrink-0" strokeWidth={1.75} aria-hidden="true" /> {cartCount} {getText(cartCount === 1 ? 'item' : 'items', cartCount === 1 ? 'item' : 'items')}
            </span>
            <span className="flex items-center gap-1 text-sm font-bold">
              {fmt(total)}
              <ChevronDown className="h-4 w-4 flex-shrink-0" strokeWidth={1.75} aria-hidden="true" />
            </span>
          </button>
        )}

        {items.length === 0 ? (
          <p className="mt-6 text-sm text-gray-400 dark:text-neutral-500">
            {getText(
              'Todavía no tienes items activos en tu catálogo — agrega uno primero para poder vender.',
              "You don't have any active catalog items yet — add one first to sell.",
            )}
          </p>
        ) : (
          <>
            <input
              type="search"
              value={productQuery}
              onChange={(e) => setProductQuery(e.target.value)}
              onKeyDown={(e) => {
                // La pistola lectora teclea el código y manda Enter dentro de este campo.
                if (e.key !== 'Enter' || !findByBarcode(items, productQuery)) return;
                e.preventDefault();
                handleScan(productQuery);
                setProductQuery('');
              }}
              placeholder={getText('Buscar producto o escanear código…', 'Search products or scan a barcode…')}
              className="mt-4 min-h-11 w-full rounded-lg border border-gray-300 bg-transparent px-3 py-2 text-sm dark:border-neutral-700"
            />
            {categories.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setCategory(ALL_TAB)}
                  className={`shrink-0 rounded-full border px-4 py-2 text-sm font-semibold transition-colors ${
                    category === ALL_TAB
                      ? 'border-brand-primary bg-brand-primary/10 text-brand-primary'
                      : 'border-gray-300 text-gray-700 dark:border-neutral-700 dark:text-neutral-300'
                  }`}
                >
                  {getText('Todo', 'All')} ({searchedItems.length})
                </button>
                {categories.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setCategory(c)}
                    className={`shrink-0 rounded-full border px-4 py-2 text-sm font-semibold transition-colors ${
                      category === c
                        ? 'border-brand-primary bg-brand-primary/10 text-brand-primary'
                        : 'border-gray-300 text-gray-700 dark:border-neutral-700 dark:text-neutral-300'
                    }`}
                  >
                    {c} ({categoryCount(c)})
                  </button>
                ))}
              </div>
            )}

            {visibleItems.length === 0 && (
              <p className="mt-4 text-sm text-gray-400 dark:text-neutral-500">
                {getText('Ningún producto coincide con la búsqueda o la categoría.', 'No products match your search or category.')}
                <button
                  type="button"
                  onClick={() => {
                    setProductQuery('');
                    setCategory(ALL_TAB);
                  }}
                  className="ml-2 underline"
                >
                  {getText('Quitar filtros', 'Clear filters')}
                </button>
              </p>
            )}
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
              {visibleItems.map((item) => (
                <div key={item.id} className="group relative h-full">
                  <button
                    type="button"
                    onClick={() => addToCart(item)}
                    className="flex h-full w-full flex-col overflow-hidden rounded-2xl border border-gray-200/70 dark:border-neutral-800 bg-white dark:bg-neutral-900 text-left shadow-sm transition-transform active:scale-95 hover:border-brand-primary"
                  >
                    {/* Restaurante sin foto: tarjeta de solo texto. Los demás negocios: todas las tarjetas con el mismo
                        alto (recuadro suave con la inicial) para que el grid no quede desparejo — mismo criterio que el kiosko. */}
                    {item.imageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={item.imageUrl} alt={item.name} className={`h-28 w-full ${isRestaurant ? "object-cover" : "bg-white object-contain"}`} />
                    ) : !isRestaurant ? (
                      <div aria-hidden="true" className="flex h-28 w-full items-center justify-center bg-gray-100 dark:bg-neutral-800">
                        <span className="text-3xl font-bold text-gray-300 dark:text-neutral-600">{item.name.trim().charAt(0).toUpperCase()}</span>
                      </div>
                    ) : null}
                    <div className={`flex min-h-[84px] flex-1 flex-col items-start justify-between p-3 ${!item.imageUrl && isRestaurant && item.description ? 'pr-10' : ''}`}>
                      <span className="line-clamp-2 text-sm font-semibold leading-snug">{item.name}</span>
                      <span className="mt-2 text-base font-bold text-brand-primary">{fmt(item.price)}</span>
                    </div>
                  </button>
                  {item.description && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setInfoItem(item);
                      }}
                      aria-label={getText('Ver detalles', 'View details')}
                      title={getText('Ver detalles', 'View details')}
                      className="absolute right-2 top-2 flex h-6 w-6 items-center justify-center rounded-full bg-black/50 text-xs font-bold text-white backdrop-blur-sm hover:bg-black/70"
                    >
                      <Info className="h-3.5 w-3.5 flex-shrink-0" strokeWidth={2} aria-hidden="true" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      {/* Carrito + cobro — apilado abajo en mobile; en desktop, panel lateral PEGADO al
          viewport (lg:sticky + lg:h-screen + lg:self-start). Sin self-start, el flex row
          por defecto estira este panel a la altura del contenido MÁS ALTO de la fila (el grid
          de productos, que puede ser más alto que la pantalla si hay muchos items) — eso
          empujaba el botón de cobrar muy por debajo del fold, obligando a bajar toda la
          página para pagar. Con self-start + h-screen, el panel se queda del alto exacto del
          viewport pase lo que pase con el grid, y el botón de cobrar siempre queda a la vista. */}
      <div
        id="pos-cart-panel"
        className="flex w-full scroll-mt-4 flex-col border-t border-gray-200 bg-white dark:border-neutral-800 dark:bg-neutral-900 lg:sticky lg:top-0 lg:h-screen lg:w-96 lg:self-start lg:border-l lg:border-t-0"
      >
        <div className="flex-1 overflow-y-auto p-4">
          <h2 className="text-sm font-semibold">{getText('Cuenta actual', 'Current order')}</h2>
          {cart.length === 0 ? (
            <p className="mt-3 text-sm text-gray-400 dark:text-neutral-500">
              {getText('Toca un producto para agregarlo.', 'Tap a product to add it.')}
            </p>
          ) : (
            <div className="mt-3 space-y-2">
              {cart.map((line) => (
                <div key={line.itemId} className="flex items-center justify-between gap-2 rounded-xl border border-gray-200/70 dark:border-neutral-800 p-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{line.name}</p>
                    <p className="text-xs text-gray-400 dark:text-neutral-500">{fmt(line.price)} {getText('c/u', 'each')}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={() => changeQty(line.itemId, -1)}
                      aria-label={getText('Quitar uno', 'Remove one')}
                      className="flex h-11 w-11 items-center justify-center rounded-full border border-gray-300 dark:border-neutral-700 text-base font-bold hover:border-brand-primary hover:text-brand-primary"
                    >
                      −
                    </button>
                    <span className="w-5 text-center text-sm font-semibold">{line.qty}</span>
                    <button
                      type="button"
                      onClick={() => changeQty(line.itemId, 1)}
                      aria-label={getText('Agregar uno', 'Add one')}
                      className="flex h-11 w-11 items-center justify-center rounded-full border border-gray-300 dark:border-neutral-700 text-base font-bold hover:border-brand-primary hover:text-brand-primary"
                    >
                      +
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="shrink-0 border-t border-gray-200 dark:border-neutral-800 p-4">
          {cart.length > 0 && (
            <div className="mb-3 space-y-1.5">
              <p className="text-xs font-semibold text-gray-500 dark:text-neutral-400">
                {getText('Cliente (opcional)', 'Customer (optional)')}
              </p>
              {customers.length > 0 && (
                <CustomerPicker
                  customers={customers}
                  selectedId={selectedCustomerId === NEW_CUSTOMER ? null : selectedCustomerId}
                  onSelect={(c) => selectCustomer(c ? c.id : NEW_CUSTOMER)}
                  placeholder={getText('Buscar cliente…', 'Search customer…')}
                  newLabel={getText('+ Cliente nuevo', '+ New customer')}
                  noResultsLabel={getText('Sin resultados', 'No results')}
                />
              )}
              <input
                value={customerName}
                onChange={(e) => {
                  if (selectedCustomerId !== NEW_CUSTOMER) applyList(null);
                  setSelectedCustomerId(NEW_CUSTOMER);
                  setCustomerName(e.target.value);
                }}
                placeholder={getText('Nombre del cliente', "Customer's name")}
                className="w-full rounded-lg border border-gray-300 dark:border-neutral-700 bg-transparent px-3 py-2 text-sm"
              />
              {memberList && (
                <p className="flex items-center gap-1.5 rounded-lg bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300">
                  <Tag className="h-4 w-4 flex-shrink-0" strokeWidth={1.75} aria-hidden="true" /> {getText(`Precio ${memberList.name} aplicado`, `${memberList.name} pricing applied`)}
                </p>
              )}
            </div>
          )}

          {isRestaurant && (
            <div className="mb-3">
              <p className="text-xs font-semibold text-gray-500 dark:text-neutral-400">
                {getText('Propina', 'Tip')}
              </p>
              <div className="mt-1.5 flex gap-1.5">
                {[0.1, 0.15, 0.2].map((pct) => (
                  <button
                    key={pct}
                    type="button"
                    onClick={() => setTipMode((prev) => (prev === pct ? null : pct))}
                    className={`flex-1 rounded-full border px-2 py-1.5 text-xs font-semibold ${
                      tipMode === pct
                        ? 'border-brand-primary bg-brand-primary/10 text-brand-primary'
                        : 'border-gray-300 text-gray-600 dark:border-neutral-700 dark:text-neutral-300'
                    }`}
                  >
                    {Math.round(pct * 100)}%
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setTipMode((prev) => (prev === 'custom' ? null : 'custom'))}
                  className={`flex-1 rounded-full border px-2 py-1.5 text-xs font-semibold ${
                    tipMode === 'custom'
                      ? 'border-brand-primary bg-brand-primary/10 text-brand-primary'
                      : 'border-gray-300 text-gray-600 dark:border-neutral-700 dark:text-neutral-300'
                  }`}
                >
                  {getText('Otro', 'Other')}
                </button>
              </div>
              {tipMode === 'custom' && (
                <input
                  type="number"
                  min={0}
                  step="0.5"
                  value={customTip}
                  onChange={(e) => setCustomTip(e.target.value)}
                  placeholder={getText('Monto de propina', 'Tip amount')}
                  className="mt-1.5 w-full rounded-lg border border-gray-300 dark:border-neutral-700 bg-transparent px-2 py-1.5 text-xs"
                />
              )}
            </div>
          )}

          {isRestaurant && cart.length > 0 && (
            <div className="mb-3">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-gray-500 dark:text-neutral-400">
                  {getText('Dividir cuenta', 'Split bill')}
                </p>
                {splitCount && (
                  <button
                    type="button"
                    onClick={() => setSplitCount(null)}
                    className="text-xs font-medium text-gray-400 underline hover:text-gray-600 dark:text-neutral-500"
                  >
                    {getText('Quitar', 'Remove')}
                  </button>
                )}
              </div>
              {!splitCount ? (
                <button
                  type="button"
                  onClick={() => setSplitCount(2)}
                  className="mt-1.5 w-full rounded-lg border border-dashed border-gray-300 px-2 py-2 text-xs font-semibold text-gray-500 hover:border-gray-400 dark:border-neutral-700 dark:text-neutral-400"
                >
                  {getText('+ Dividir entre varias personas', '+ Split between people')}
                </button>
              ) : (
                <div className="mt-1.5 flex items-center justify-between gap-2 rounded-lg border border-gray-200 px-3 py-2 dark:border-neutral-700">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSplitCount((n) => Math.max(2, (n ?? 2) - 1))}
                      aria-label={getText('Una persona menos', 'One fewer person')}
                      className="flex h-7 w-7 items-center justify-center rounded-full border border-gray-300 text-sm font-bold hover:border-brand-primary hover:text-brand-primary dark:border-neutral-700"
                    >
                      −
                    </button>
                    <span className="w-16 text-center text-xs font-semibold">
                      {splitCount} {getText('personas', 'people')}
                    </span>
                    <button
                      type="button"
                      onClick={() => setSplitCount((n) => Math.min(12, (n ?? 2) + 1))}
                      aria-label={getText('Una persona más', 'One more person')}
                      className="flex h-7 w-7 items-center justify-center rounded-full border border-gray-300 text-sm font-bold hover:border-brand-primary hover:text-brand-primary dark:border-neutral-700"
                    >
                      +
                    </button>
                  </div>
                  {perPersonTotal && (
                    <span className="text-sm font-bold text-brand-primary">{fmt(perPersonTotal)} {getText('c/u', 'ea')}</span>
                  )}
                </div>
              )}
              {splitCount && (
                <p className="mt-1 text-xs text-gray-400 dark:text-neutral-500">
                  {getText(
                    'Solo referencia para el mesero — el cobro sigue siendo uno solo.',
                    "For the waiter's reference only — the charge is still a single one.",
                  )}
                </p>
              )}
            </div>
          )}

          <div className="flex items-center justify-between text-lg font-bold">
            <span>{getText('Total', 'Total')}</span>
            <span>{fmt(total)}</span>
          </div>

          <div className="mt-3 grid grid-cols-3 gap-2">
            {PAYMENT_METHODS.map((pm) => (
              <button
                key={pm.value}
                type="button"
                onClick={() => setPaymentMethod(pm.value)}
                className={`flex flex-col items-center gap-1 rounded-xl border px-2 py-2.5 text-xs font-semibold transition-colors ${
                  paymentMethod === pm.value
                    ? 'border-brand-primary bg-brand-primary/10 text-brand-primary'
                    : 'border-gray-300 text-gray-600 dark:border-neutral-700 dark:text-neutral-300'
                }`}
              >
                <pm.icon className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
                {pm[language]}
              </button>
            ))}
          </div>

          {paymentMethod === 'Credit' && (
            <p className="mt-2 text-xs text-gray-500 dark:text-neutral-400">
              {selectedCustomerId === NEW_CUSTOMER
                ? getText('Elige arriba el cliente: la venta queda como factura por cobrar en Contratos y cobros.', 'Pick the customer above: the sale becomes an open invoice in Contracts & collections.')
                : getText('Queda como factura por cobrar; vence según los días de crédito del cliente.', "It becomes an open invoice, due per the customer's credit days.")}
            </p>
          )}

          <button
            onClick={chargeSale}
            disabled={cart.length === 0 || !paymentMethod || charging}
            className={buttonClasses('primary', 'md', 'mt-3 w-full min-h-12 sm:min-h-12 text-base')}
          >
            {charging
              ? getText('Registrando…', 'Registering…')
              : !paymentMethod
                ? getText('Elige método de pago', 'Pick a payment method')
                : getText('Cobrar', 'Charge')}
          </button>
        </div>
      </div>
      {/* Detalles de un item — solo informativo (nombre/foto/descripción/precio), para que el
          personal pueda contestarle al cliente sin salir del POS. No agrega al carrito. */}
      {infoItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setInfoItem(null)}
        >
          <div
            className="w-full max-w-sm overflow-hidden rounded-2xl bg-white dark:bg-neutral-900 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            {infoItem.imageUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={infoItem.imageUrl} alt={infoItem.name} className="h-40 w-full object-cover" />
            )}
            <div className="p-4">
              <div className="flex items-start justify-between gap-3">
                <h3 className="text-base font-bold">{infoItem.name}</h3>
                <span className="shrink-0 text-base font-bold text-brand-primary">{fmt(infoItem.price)}</span>
              </div>
              {infoItem.description && (
                <p className="mt-2 text-sm text-gray-600 dark:text-neutral-300">{infoItem.description}</p>
              )}
              <button
                type="button"
                onClick={() => setInfoItem(null)}
                className={buttonClasses('secondary', 'md', 'mt-4 w-full')}
              >
                {getText('Cerrar', 'Close')}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Cobro con Stripe (QR) — el cliente paga desde su propio teléfono. Se cierra solo
          cuando handleOrderUpdated recibe la confirmación real por SignalR; "Cancelar" solo
          cierra el modal en esta pantalla, no cancela el pedido Pending en Stripe (el cliente
          igual podría completar el pago si ya tiene el link abierto). */}
      {checkoutModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-xs rounded-2xl bg-white dark:bg-neutral-900 p-6 text-center shadow-xl">
            <h3 className="text-base font-bold">{getText('Escanea para pagar', 'Scan to pay')}</h3>
            <p className="mt-1 text-sm text-gray-500 dark:text-neutral-400">
              {getText('El cliente paga desde su teléfono.', 'The customer pays from their phone.')}
            </p>
            <div className="mx-auto mt-4 flex h-56 w-56 items-center justify-center overflow-hidden rounded-xl border border-gray-200 dark:border-neutral-800">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=${encodeURIComponent(checkoutModal.url)}`}
                alt={getText('Código QR de pago', 'Payment QR code')}
                className="h-full w-full"
              />
            </div>
            <p className="mt-4 text-2xl font-bold text-brand-primary">{fmt(total)}</p>
            <a
              href={checkoutModal.url}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-3 block text-xs font-medium text-gray-500 underline dark:text-neutral-400"
            >
              {getText('O comparte este link', 'Or share this link')}
            </a>
            <div className="mt-4 flex items-center justify-center gap-2 text-xs font-medium text-gray-400 dark:text-neutral-500">
              <span className="h-2 w-2 animate-pulse rounded-full bg-brand-primary" />
              {getText('Esperando el pago…', 'Waiting for payment…')}
            </div>
            <button
              type="button"
              onClick={() => setCheckoutModal(null)}
              className={buttonClasses('secondary', 'md', 'mt-4 w-full')}
            >
              {getText('Cerrar', 'Close')}
            </button>
          </div>
        </div>
      )}
      {lastSale && !checkoutModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-xs rounded-2xl bg-white p-6 text-center shadow-xl dark:bg-neutral-900">
            <CircleCheck className="mx-auto h-8 w-8 text-success" strokeWidth={1.75} aria-hidden="true" />
            <h3 className="mt-2 text-base font-bold">{getText('Venta cobrada', 'Sale completed')}</h3>
            <p className="mt-1 text-2xl font-bold text-brand-primary">{fmt(lastSale.total)}</p>
            <button
              type="button"
              onClick={() => {
                if (!printReceipt(lastSale)) toast.error(getText('El navegador bloqueó la ventana de impresión.', 'The browser blocked the print window.'));
              }}
              className={buttonClasses('primary', 'md', 'mt-5 w-full min-h-12 sm:min-h-12')}
            >
              {getText('Imprimir recibo', 'Print receipt')}
            </button>
            <button
              type="button"
              onClick={() => setLastSale(null)}
              className={buttonClasses('secondary', 'md', 'mt-2 w-full')}
            >
              {getText('Listo', 'Done')}
            </button>
          </div>
        </div>
      )}
      <Toast toasts={toast.toasts} onRemove={toast.remove} />
    </div>
  );
}
