'use client'
// Solicitud de cotización desde el carrito (tiendas en modo "quote" o "both").
// Manda los productos (por id, llave con llave) y los datos de contacto a
// POST /api/public/store/{slug}/quote-requests. El API crea una cotización en borrador
// enlazada al cliente y avisa al dueño; los precios los pone el dueño al responder.
import { useEffect, useState } from 'react'
import { isValidPhone, normalizePhone, PHONE_INPUT_PROPS, formatPhoneInput } from '@/lib/phone'
import type { CartEntry } from './useCart'

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:8080'

export interface QuoteRequestFormProps {
  slug: string
  cart: CartEntry[]
  getText: (es: string, en: string) => string
  /** Sesión de miembro (mayorista): con token el API aplica su lista y enlaza su cuenta. */
  storeSession?: { token: string; name?: string | null; email?: string | null } | null
  /** Se llama al cerrar tras enviar: el padre vacía el carrito. */
  onSent?: () => void
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

const inputStyle: React.CSSProperties = {
  width: '100%',
  boxSizing: 'border-box',
  padding: '10px 12px',
  borderRadius: '10px',
  border: '1px solid #e5e3de',
  fontSize: '14px',
  color: '#1a1a1a',
  backgroundColor: '#ffffff',
  minHeight: '44px',
}

const labelStyle: React.CSSProperties = { display: 'block', margin: '0 0 4px', fontSize: '12px', fontWeight: 600, color: '#555' }

export function QuoteRequestForm({ slug, cart, getText, storeSession = null, onSent }: QuoteRequestFormProps) {
  const [company, setCompany] = useState('')
  const [taxId, setTaxId] = useState('')
  const [contact, setContact] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [message, setMessage] = useState('')
  // Honeypot: un humano no lo ve ni lo llena; el API descarta la solicitud si trae algo.
  const [website, setWebsite] = useState('')
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle')
  const [error, setError] = useState('')

  useEffect(() => {
    if (!storeSession) return
    if (storeSession.name) setContact((c) => c || storeSession.name || '')
    if (storeSession.email) setEmail((m) => m || storeSession.email || '')
  }, [storeSession])

  function problem(): string | null {
    if (cart.length === 0) return getText('Agrega al menos un producto.', 'Add at least one product.')
    if (contact.trim().length < 2 && company.trim().length < 2)
      return getText('Escribe tu nombre o el de tu empresa.', 'Enter your name or your company name.')
    const okEmail = EMAIL_RE.test(email.trim())
    const okPhone = !!phone && isValidPhone(phone)
    if (!okEmail && !okPhone)
      return getText('Déjanos un correo o un teléfono para enviarte la cotización.', 'Leave an email or phone so we can send you the quote.')
    if (email.trim() && !okEmail) return getText('El correo no es válido.', 'The email is not valid.')
    return null
  }

  async function submit() {
    const p = problem()
    if (p) {
      setError(p)
      setState('error')
      return
    }
    setState('sending')
    setError('')
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' }
      if (storeSession?.token) headers.Authorization = `Bearer ${storeSession.token}`
      const res = await fetch(`${API_BASE}/api/public/store/${encodeURIComponent(slug)}/quote-requests`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          items: cart.map((e) => ({ itemId: e.item.id, qty: e.qty })),
          contactName: contact.trim() || null,
          companyName: company.trim() || null,
          taxId: taxId.trim() || null,
          email: email.trim() || null,
          phone: phone ? normalizePhone(phone) : null,
          message: message.trim() || null,
          website,
        }),
      })
      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as { error?: { message?: string } } | null
        setError(data?.error?.message ?? getText('No pudimos enviar tu solicitud. Intenta de nuevo.', "We couldn't send your request. Please try again."))
        setState('error')
        return
      }
      setState('sent')
    } catch {
      setError(getText('Sin conexión. Revisa tu internet e intenta de nuevo.', 'No connection. Check your internet and try again.'))
      setState('error')
    }
  }

  if (state === 'sent') {
    return (
      <div role="status" style={{ padding: '16px', borderRadius: '12px', backgroundColor: '#ecfdf5', border: '1px solid #a7f3d0', color: '#065f46' }}>
        <p style={{ margin: 0, fontWeight: 700, fontSize: '15px' }}>{getText('Solicitud enviada', 'Request sent')}</p>
        <p style={{ margin: '6px 0 12px', fontSize: '13px', lineHeight: 1.45 }}>
          {getText(
            'Recibimos tu lista. Te enviaremos la cotización con precios y condiciones por correo o teléfono.',
            "We got your list. We'll send you the quote with prices and terms by email or phone.",
          )}
        </p>
        <button
          type="button"
          onClick={onSent}
          style={{ width: '100%', minHeight: '44px', borderRadius: '9999px', border: 'none', backgroundColor: '#065f46', color: '#ffffff', fontWeight: 600, fontSize: '14px', cursor: 'pointer' }}
        >
          {getText('Listo', 'Done')}
        </button>
      </div>
    )
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        void submit()
      }}
      style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}
    >
      <p style={{ margin: 0, fontSize: '13px', color: '#555', lineHeight: 1.45 }}>
        {getText(
          'Te respondemos con precios, disponibilidad y condiciones para tu empresa.',
          "We'll reply with prices, availability and terms for your company.",
        )}
      </p>
      <div>
        <label style={labelStyle} htmlFor="q-company">{getText('Empresa o institución', 'Company or institution')}</label>
        <input id="q-company" value={company} onChange={(e) => setCompany(e.target.value)} maxLength={160} autoComplete="organization" style={inputStyle} />
      </div>
      <div>
        <label style={labelStyle} htmlFor="q-taxid">{getText('RNC / ID fiscal (opcional)', 'Tax ID (optional)')}</label>
        <input id="q-taxid" value={taxId} onChange={(e) => setTaxId(e.target.value)} maxLength={20} inputMode="numeric" style={inputStyle} />
      </div>
      <div>
        <label style={labelStyle} htmlFor="q-contact">{getText('Persona de contacto', 'Contact person')}</label>
        <input id="q-contact" value={contact} onChange={(e) => setContact(e.target.value)} maxLength={120} autoComplete="name" style={inputStyle} />
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
        <div>
          <label style={labelStyle} htmlFor="q-email">{getText('Correo', 'Email')}</label>
          <input id="q-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={160} autoComplete="email" style={inputStyle} />
        </div>
        <div>
          <label style={labelStyle} htmlFor="q-phone">{getText('Teléfono', 'Phone')}</label>
          <input id="q-phone" {...PHONE_INPUT_PROPS} value={phone} onChange={(e) => setPhone(formatPhoneInput(e.target.value))} style={inputStyle} />
        </div>
      </div>
      <div>
        <label style={labelStyle} htmlFor="q-message">{getText('Comentarios (opcional)', 'Comments (optional)')}</label>
        <textarea
          id="q-message"
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          maxLength={1000}
          rows={3}
          placeholder={getText('Ej. entrega en Santiago, licitación #, plazo de pago…', 'E.g. delivery city, tender #, payment terms…')}
          style={{ ...inputStyle, minHeight: '72px', resize: 'vertical' }}
        />
      </div>
      <input
        type="text"
        name="website"
        value={website}
        onChange={(e) => setWebsite(e.target.value)}
        tabIndex={-1}
        autoComplete="off"
        aria-hidden="true"
        style={{ position: 'absolute', left: '-9999px', width: '1px', height: '1px', opacity: 0 }}
      />
      {state === 'error' && error && (
        <p role="alert" style={{ margin: 0, fontSize: '13px', color: '#b91c1c' }}>{error}</p>
      )}
      <button
        type="submit"
        disabled={state === 'sending'}
        style={{
          width: '100%',
          minHeight: '48px',
          borderRadius: '9999px',
          border: 'none',
          backgroundColor: '#1a1a1a',
          color: '#ffffff',
          fontWeight: 600,
          fontSize: '14px',
          cursor: state === 'sending' ? 'wait' : 'pointer',
          opacity: state === 'sending' ? 0.6 : 1,
        }}
      >
        {state === 'sending' ? getText('Enviando…', 'Sending…') : getText('Solicitar cotización', 'Request a quote')}
      </button>
    </form>
  )
}
