'use client'
import { useState, useEffect, useRef, useCallback } from 'react'
import { CartFab } from './CartFab'
import { CartDrawer, type CartDrawerProps } from './CartDrawer'
import type { CartEntry, CartItem } from './useCart'
import type { PublicShippingMethod, StoreSaleMode } from '@/lib/commerce'

export interface WhatsAppCartProps {
  cart: CartEntry[]
  addToCart: (item: CartItem, qty?: number) => void
  removeFromCart: (itemId: string, qty?: number) => void
  cartTotal: number
  cartCount: number
  whatsappNumber: string
  businessName: string
  /** Tax rate as a decimal, e.g. 0.08875 for 8.875%. Default: 0 */
  taxRate?: number
  /** El envío también paga impuesto (ver CartDrawer). */
  taxOnShipping?: boolean
  taxState?: string | null
  /** ISO 4217 currency code. Default: 'USD' */
  currency?: string
  slug?: string
  onlinePayments?: boolean
  /** Regla de confianza: tope de "pagar al recoger" para clientes nuevos (ver CartDrawer). */
  pickupNewCustomerLimit?: number | null
  /** Envío a domicilio (Retail): métodos activos del negocio. Vacío/ausente = solo recoger. */
  shippingMethods?: PublicShippingMethod[]
  /** Cliente con sesión de miembro (ver CartDrawer). */
  storeSession?: CartDrawerProps['storeSession']
  /** Módulo "Pedidos" apagado: nadie atiende pedidos en línea. No se ofrece recoger/pagar/mesa por la
   *  plataforma (el API también los rechaza); queda solo el canal directo (WhatsApp) con un aviso. */
  ordersPaused?: boolean
  /** Edita las notas de personalización de una línea — solo se usa si restaurantMode. */
  updateNotes?: (itemId: string, notes: string) => void
  /** Restaurante: habilita notas de personalización por línea + selector de propina. */
  restaurantMode?: boolean
  /** Habilita el flujo de pedido para recoger (datos de contacto + "pagar al recoger") sin el resto del modo
   *  restaurante (propina, notas por línea). Lo usa Retail. Restaurant ya lo tiene vía restaurantMode. */
  pickupOrders?: boolean
  /** Negocio cerrado: el pedido solo se acepta programado (ver CartDrawer). */
  schedule?: { dateIso: string; whenEs: string; whenEn: string; opensAtLabel: string } | null
  /** Idioma seleccionado por el visitante — con fallback a español si el template no lo pasa aún. */
  getText?: (es: string, en: string) => string
  /** Modo controlado (opcional): el template abre/cierra el cajón desde su propia UI (ej. la barra
   *  inferior del Restaurante). Sin estas props el cajón se maneja solo, como siempre. */
  isOpen?: boolean
  onOpenChange?: (open: boolean) => void
  /** Oculta el botón flotante "Ver orden" cuando el template ya trae su propia barra de carrito. */
  hideFab?: boolean
  /** Vacía el carrito — se usa al cerrar el panel tras enviar un pedido. */
  clearCart?: () => void
  /** Px extra sobre el borde inferior para el aviso "Agregado al carrito" (ej. si hay una barra fija). */
  bottomInset?: number
  /** Tienda: "buy" | "quote" | "both" (ver CartDrawer). */
  saleMode?: StoreSaleMode
  /** Modo cotización: false = sin precios en las líneas. */
  showPrices?: boolean
}

export function WhatsAppCart({
  cart,
  addToCart,
  removeFromCart,
  cartTotal,
  cartCount,
  whatsappNumber,
  businessName,
  taxRate = 0,
  taxOnShipping = true,
  taxState = null,
  currency = 'USD',
  slug,
  onlinePayments = false,
  pickupNewCustomerLimit = null,
  shippingMethods,
  storeSession = null,
  ordersPaused = false,
  updateNotes,
  restaurantMode = false,
  pickupOrders = false,
  schedule = null,
  getText = (es) => es,
  isOpen: isOpenProp,
  onOpenChange,
  hideFab = false,
  clearCart,
  bottomInset = 0,
  saleMode = 'buy',
  showPrices = true,
}: WhatsAppCartProps) {
  const [isOpenInternal, setIsOpenInternal] = useState(false)
  const isOpen = isOpenProp ?? isOpenInternal
  const setIsOpen = useCallback((next: boolean) => {
    if (onOpenChange) onOpenChange(next)
    else setIsOpenInternal(next)
  }, [onOpenChange])
  // Pedido desde la mesa: el QR de cada mesa apunta a /{slug}?mesa=7. Se lee en el cliente (no en
  // el servidor) para no volver dinámica la página ISR. Solo Restaurante.
  const [tableNumber, setTableNumber] = useState<string | undefined>(undefined)
  useEffect(() => {
    if (!restaurantMode) return
    const raw = new URLSearchParams(window.location.search).get('mesa')?.trim()
    if (raw && raw.length <= 20 && /^[\p{L}\p{N}\- ]+$/u.test(raw)) setTableNumber(raw)
  }, [restaurantMode])
  const [toast, setToast] = useState({ message: '', visible: false })
  const prevCountRef = useRef(cartCount)

  const showToast = useCallback((msg: string) => {
    setToast({ message: msg, visible: true })
    setTimeout(() => setToast(t => ({ ...t, visible: false })), 2000)
  }, [])

  // Toast fires whenever an item is added (count increases)
  useEffect(() => {
    if (cartCount > prevCountRef.current) {
      showToast(
        saleMode === 'quote'
          ? getText('✓ Agregado a la cotización', '✓ Added to the quote')
          : getText('✓ Agregado al carrito', '✓ Added to cart'),
      )
    }
    prevCountRef.current = cartCount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cartCount, showToast])

  // Close drawer on Escape
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false)
    }
    document.addEventListener('keydown', handler)
    return () => document.removeEventListener('keydown', handler)
  }, [setIsOpen])

  return (
    <>
      <Toast message={toast.message} visible={toast.visible} bottomInset={bottomInset} />

      {!isOpen && !hideFab && (
        <CartFab cartCount={cartCount} onClick={() => setIsOpen(true)} />
      )}

      <CartDrawer
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        cart={cart}
        addToCart={addToCart}
        removeFromCart={removeFromCart}
        cartTotal={cartTotal}
        cartCount={cartCount}
        taxRate={taxRate}
        taxOnShipping={taxOnShipping}
        taxState={taxState}
        currency={currency}
        whatsappNumber={whatsappNumber}
        businessName={businessName}
        slug={ordersPaused ? undefined : slug}
        onlinePayments={onlinePayments && !ordersPaused}
        pickupNewCustomerLimit={pickupNewCustomerLimit}
        shippingMethods={ordersPaused ? undefined : shippingMethods}
        storeSession={ordersPaused ? null : storeSession}
        ordersPaused={ordersPaused}
        updateNotes={updateNotes}
        restaurantMode={restaurantMode}
        pickupOrders={pickupOrders}
        getText={getText}
        tableNumber={ordersPaused ? undefined : tableNumber}
        schedule={schedule}
        onOrderComplete={clearCart}
        saleMode={saleMode}
        showPrices={showPrices}
        quoteSlug={slug}
      />
    </>
  )
}

function Toast({ message, visible, bottomInset = 0 }: { message: string; visible: boolean; bottomInset?: number }) {
  return (
    <div
      role="status"
      aria-live="polite"
      style={{
        position: 'fixed',
        bottom: `calc(5.5rem + ${bottomInset}px)`,
        left: '50%',
        transform: `translateX(-50%) translateY(${visible ? '0' : '16px'})`,
        zIndex: 300,
        backgroundColor: '#1a1a1a',
        color: '#ffffff',
        padding: '12px 24px',
        borderRadius: '9999px',
        fontSize: '13px',
        fontWeight: 600,
        boxShadow: '0 8px 32px rgba(0,0,0,.2)',
        opacity: visible ? 1 : 0,
        transition: 'opacity .25s, transform .25s',
        pointerEvents: 'none',
        whiteSpace: 'nowrap',
      }}
    >
      {message}
    </div>
  )
}
