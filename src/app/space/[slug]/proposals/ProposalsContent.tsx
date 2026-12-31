'use client';

import { useState, type ChangeEvent } from 'react';
import Link from 'next/link';
import { useSimpleLanguage } from '@/hooks/useSimpleLanguage';
import { ModuleIntro } from '@/components/space/ModuleIntro';
import { useToast } from '@/hooks/useToast';
import { CustomerPicker } from '@/components/ui/CustomerPicker';
import { Toast } from '@/components/ui/Toast';
import { buildInvoiceLink } from '@/lib/invoice-link';
import { formatMoney } from '@/lib/currency';
import { downloadProposalPdf, type ProposalDocument } from '@/lib/proposal-document';
import { ProposalLinesEditor, linesPayload, linesTotals, type CatalogOption, type ProposalLineDraft } from './ProposalLinesEditor';

export interface ProposalItemRow {
  id: string;
  inventoryItemId: string | null;
  description: string;
  quantity: number;
  unitPrice: number;
  discountPercent: number;
  taxRate: number;
  lineTotal: number;
  sortOrder: number;
}

export interface ProposalRow {
  id: string;
  customerName: string;
  customerEmail: string | null;
  customerPhone: string | null;
  title: string;
  description: string | null;
  amount: number;
  currency: string;
  status: 'Draft' | 'Sent' | 'Accepted' | 'Expired' | 'Declined';
  token: string;
  sentAt: string | null;
  acceptedAt: string | null;
  acceptedByName: string | null;
  expiresAt: string | null;
  createdAt: string;
  /** CRM (tarea #244) — sin esto no se puede generar factura (Invoice.CustomerId requerido). */
  customerId: string | null;
  /** Documento adjunto (tarea #336) — contrato/cotización/referencia subido al crear. */
  attachmentUrl: string | null;
  attachmentName: string | null;
  /** "manual" | "store_request" (pedida desde el carrito de la tienda en modo cotización). */
  source?: string | null;
  /** Con líneas: Subtotal + Tax = Amount. Sin líneas: null (monto plano). */
  subtotal?: number | null;
  tax?: number | null;
  items?: ProposalItemRow[] | null;
  /** Notas internas (no las ve el cliente). En una solicitud de la tienda traen el mensaje del cliente. */
  notes?: string | null;
  /** Persona de contacto, aparte de la empresa (customerName). */
  contactName?: string | null;
  /** Condiciones de esta propuesta. */
  terms?: string | null;
  /** Nombre del impuesto en el documento ("ITBIS"). */
  taxLabel?: string | null;
}

/** GET /api/affiliates/{id}/proposal-settings. tax es de solo lectura (se configura en Facturación). */
export interface ProposalSettings {
  validityDays: number | null;
  terms: string | null;
  tax: { mode: 'added' | 'included' | 'sales_tax' | 'none'; rate: number; label: string | null };
  country: string | null;
  language: string;
}

interface CustomerOption {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
}

interface Props {
  slug: string;
  currency: 'USD' | 'DOP';
  initialProposals: ProposalRow[];
  customers: CustomerOption[];
  /** Para el PDF de marca -- logo/color del negocio (Affiliate.LogoUrl/PrimaryColor via /api/space/{slug}). */
  business: { name: string; logoUrl?: string | null; primaryColor?: string | null };
  /** Catálogo del negocio para armar líneas. */
  catalog: CatalogOption[];
  /** true en Tienda: la línea queda enlazada al producto por llave (InventoryItemId) y pasa al pedido con su
   *  inventario. En otros tipos el catálogo solo sugiere descripción y precio (línea libre). */
  catalogLinksStock: boolean;
  /** % de impuesto del negocio (Configuración > Impuestos), valor inicial de cada línea nueva. */
  defaultTaxRate: number;
  /** País del negocio: con USD fuera de EE. UU. los montos salen "US$". */
  country?: string | null;
  /** Vigencia, condiciones e impuesto de documentos. Null con un API anterior. */
  settings?: ProposalSettings | null;
  /** Bandeja de Solicitudes: solo las pedidas desde la tienda y sin el encabezado de la página. */
  sourceFilter?: 'store_request';
}

const STATUS_STYLES: Record<ProposalRow['status'], string> = {
  Draft: 'bg-gray-100 text-gray-500 dark:bg-neutral-800 dark:text-neutral-400',
  Sent: 'bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300',
  Accepted: 'bg-green-100 text-green-700 dark:bg-green-950 dark:text-green-300',
  Expired: 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300',
  Declined: 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300',
};

const STATUS_LABELS: Record<ProposalRow['status'], { es: string; en: string }> = {
  Draft: { es: 'Borrador', en: 'Draft' },
  Sent: { es: 'Enviada', en: 'Sent' },
  Accepted: { es: 'Aceptada', en: 'Accepted' },
  Expired: { es: 'Vencida', en: 'Expired' },
  Declined: { es: 'Rechazada', en: 'Declined' },
};

/** Estado que se muestra: una enviada con la vigencia vencida se ve Vencida aunque nadie la haya abierto. */
function shownStatus(p: ProposalRow): ProposalRow['status'] {
  return p.status === 'Sent' && p.expiresAt && new Date(p.expiresAt).getTime() < Date.now() ? 'Expired' : p.status;
}

/** yyyy-mm-dd de hoy + días, para el <input type="date"> de vigencia. */
function todayPlus(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

// Propuestas de servicio — el cliente abre un link público, escribe su nombre y acepta. No es
// una firma dibujada/certificada a propósito: coincide con la simplicidad ya usada en
// booking/reservas/checkout público de este proyecto. Ver Proposal.cs en maalca-api.
const NEW_CUSTOMER = '__new__';

export function ProposalsContent({ slug, currency, initialProposals, customers, catalog, catalogLinksStock, defaultTaxRate, country = null, settings: initialSettings = null, sourceFilter }: Props) {
  const { language } = useSimpleLanguage();
  const getText = (es: string, en: string) => (language === 'es' ? es : en);
  const toast = useToast();
  const fmt = { format: (n: number, cur: string = currency) => formatMoney(n, cur, language, country) };
  const [settings, setSettings] = useState<ProposalSettings | null>(initialSettings);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsDraft, setSettingsDraft] = useState({ validityDays: initialSettings?.validityDays ? String(initialSettings.validityDays) : '', terms: initialSettings?.terms ?? '' });
  const [savingSettings, setSavingSettings] = useState(false);

  const [proposals, setProposals] = useState<ProposalRow[]>(initialProposals);
  const [showForm, setShowForm] = useState(false);
  const [selectedCustomerId, setSelectedCustomerId] = useState(NEW_CUSTOMER);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [expiresAt, setExpiresAt] = useState('');
  const [contactName, setContactName] = useState('');
  const [terms, setTerms] = useState('');
  const [saving, setSaving] = useState(false);
  const [actingOn, setActingOn] = useState<string | null>(null);
  const [attachmentUrl, setAttachmentUrl] = useState<string | null>(null);
  const [attachmentName, setAttachmentName] = useState<string | null>(null);
  const [uploadingAttachment, setUploadingAttachment] = useState(false);
  const [statusFilter, setStatusFilter] = useState<'all' | ProposalRow['status']>('all');
  const [query, setQuery] = useState('');
  const [lines, setLines] = useState<ProposalLineDraft[]>([]);
  /** Borrador en edición (PUT). Null = propuesta nueva (POST). */
  const [editingId, setEditingId] = useState<string | null>(null);
  const hasLines = lines.some((l) => l.description.trim() !== '');
  const linesTotal = linesTotals(lines).total;
  const canSave = !!name.trim() && !!title.trim() && (hasLines || amount !== '') && !saving;

  async function refetch() {
    try {
      const res = await fetch(`/api/space/${slug}/proposals`, { cache: 'no-store' });
      if (!res.ok) return;
      setProposals(await res.json());
    } catch {
      // Deja la lista como estaba — no rompemos la pantalla por un refetch fallido.
    }
  }

  function resetForm() {
    setSelectedCustomerId(NEW_CUSTOMER);
    setName('');
    setEmail('');
    setPhone('');
    setTitle('');
    setDescription('');
    setAmount('');
    setExpiresAt('');
    setContactName('');
    setTerms('');
    setAttachmentUrl(null);
    setAttachmentName(null);
    setLines([]);
    setEditingId(null);
  }

  function toggleForm() {
    if (showForm) {
      resetForm();
    } else {
      // Propuesta nueva: vigencia y condiciones por defecto del negocio, editables.
      if (settings?.validityDays) setExpiresAt(todayPlus(settings.validityDays));
      if (settings?.terms) setTerms(settings.terms);
    }
    setShowForm((v) => !v);
  }

  async function saveSettings() {
    const days = settingsDraft.validityDays.trim() === '' ? null : Number(settingsDraft.validityDays);
    if (days !== null && (!Number.isInteger(days) || days < 1 || days > 365)) {
      toast.error(getText('La vigencia va de 1 a 365 días.', 'Validity goes from 1 to 365 days.'));
      return;
    }
    setSavingSettings(true);
    try {
      const res = await fetch(`/api/space/${slug}/proposal-settings`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ validityDays: days, terms: settingsDraft.terms.trim() || null }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error?.message ?? '');
      setSettings(data);
      setSettingsOpen(false);
      toast.success(getText('Ajustes guardados. Aplican a las propuestas nuevas.', 'Settings saved. They apply to new proposals.'));
    } catch (err) {
      const msg = err instanceof Error && err.message ? err.message : '';
      toast.error(msg || getText('No se pudo guardar. Intenta de nuevo.', "Couldn't save it. Try again."));
    } finally {
      setSavingSettings(false);
    }
  }

  // Cotización con líneas: el total sale de las líneas (el API lo recalcula igual). Sin líneas: monto plano de siempre.
  // El cliente elegido viaja por llave (customerId), no solo por nombre/correo.
  async function handleSave() {
    if (!canSave) return;
    setSaving(true);
    try {
      const payload = linesPayload(lines);
      const res = await fetch(editingId ? `/api/space/${slug}/proposals/${editingId}` : `/api/space/${slug}/proposals`, {
        method: editingId ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerId: selectedCustomerId === NEW_CUSTOMER ? null : selectedCustomerId,
          customerName: name.trim(),
          customerEmail: email.trim() || null,
          customerPhone: phone.trim() || null,
          title: title.trim(),
          description: description.trim() || null,
          // "" al editar = lo borró; el API trata null como "no lo tocó".
          contactName: contactName.trim() || (editingId ? '' : null),
          terms: terms.trim() || (editingId ? '' : null),
          taxLabel: payload.some((l) => Number(l.taxRate) > 0) ? settings?.tax.label ?? null : null,
          amount: payload.length > 0 ? linesTotal : Number(amount),
          currency,
          expiresAt: expiresAt || null,
          attachmentUrl,
          attachmentName,
          items: payload,
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        throw new Error(data?.error?.message ?? '');
      }
      const wasEditing = !!editingId;
      resetForm();
      setShowForm(false);
      toast.success(wasEditing ? getText('Propuesta actualizada.', 'Proposal updated.') : getText('Propuesta creada.', 'Proposal created.'));
      await refetch();
    } catch (err) {
      const msg = err instanceof Error && err.message ? err.message : '';
      toast.error(msg || getText('No se pudo guardar. Intenta de nuevo.', "Couldn't save it. Try again."));
    } finally {
      setSaving(false);
    }
  }

  function startEdit(p: ProposalRow) {
    setEditingId(p.id);
    setSelectedCustomerId(p.customerId ?? NEW_CUSTOMER);
    setName(p.customerName);
    setEmail(p.customerEmail ?? '');
    setPhone(p.customerPhone ?? '');
    setTitle(p.title);
    setDescription(p.description ?? '');
    setAmount(p.items && p.items.length > 0 ? '' : String(p.amount));
    setExpiresAt(p.expiresAt ? p.expiresAt.slice(0, 10) : '');
    setContactName(p.contactName ?? '');
    setTerms(p.terms ?? '');
    setAttachmentUrl(p.attachmentUrl);
    setAttachmentName(p.attachmentName);
    setLines(
      (p.items ?? []).map((i) => ({
        inventoryItemId: i.inventoryItemId,
        description: i.description,
        quantity: String(i.quantity),
        unitPrice: String(i.unitPrice),
        discountPercent: i.discountPercent ? String(i.discountPercent) : '',
        taxRate: i.taxRate ? String(i.taxRate) : '',
      })),
    );
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  // Cotización aceptada → pedido pendiente en Pedidos (idempotente en el API: si ya existe, devuelve ese).
  async function handleConvert(id: string) {
    if (actingOn) return;
    setActingOn(id);
    try {
      const res = await fetch(`/api/space/${slug}/proposals/${id}/convert-to-order`, { method: 'POST' });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error?.message ?? '');
      toast.success(getText('Pedido listo en Pedidos, pendiente de confirmar.', 'Order ready in Orders, pending confirmation.'));
    } catch (err) {
      const msg = err instanceof Error && err.message ? err.message : '';
      toast.error(msg || getText('No se pudo pasar a pedido. Intenta de nuevo.', "Couldn't turn it into an order. Try again."));
    } finally {
      setActingOn(null);
    }
  }

  // Adjuntar documento (tarea #336) — sube de inmediato al elegir el archivo (Supabase Storage
  // vía la ruta interna), y guarda solo la URL pública para mandarla junto con el resto del
  // formulario al crear la propuesta.
  async function handleAttachmentChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingAttachment(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await fetch(`/api/space/${slug}/proposals/upload-attachment`, { method: 'POST', body: formData });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error ?? 'upload failed');
      setAttachmentUrl(data.url);
      setAttachmentName(data.name ?? file.name);
      toast.success(getText('Documento adjuntado.', 'Document attached.'));
    } catch {
      toast.error(getText('No se pudo subir el documento (máx. 10MB, PDF o imagen).', "Couldn't upload the document (max 10MB, PDF or image)."));
    } finally {
      setUploadingAttachment(false);
    }
  }

  async function handleSend(id: string) {
    if (actingOn) return;
    setActingOn(id);
    try {
      const res = await fetch(`/api/space/${slug}/proposals/${id}/send`, { method: 'POST' });
      if (!res.ok) {
        // 409: el API explica por qué no se puede enviar (ej. la fecha de vencimiento ya pasó).
        const data = await res.json().catch(() => null);
        toast.error(
          (res.status === 409 && data?.error?.message) || getText('No se pudo enviar. Intenta de nuevo.', "Couldn't send it. Try again."),
        );
        return;
      }
      await refetch();
      toast.success(getText('Propuesta enviada — copia el link para mandarlo.', 'Proposal sent — copy the link to share it.'));
    } catch {
      toast.error(getText('No se pudo enviar. Intenta de nuevo.', "Couldn't send it. Try again."));
    } finally {
      setActingOn(null);
    }
  }

  async function handleDelete(id: string) {
    if (actingOn) return;
    if (!confirm(getText('¿Eliminar esta propuesta?', 'Delete this proposal?'))) return;
    setActingOn(id);
    try {
      const res = await fetch(`/api/space/${slug}/proposals/${id}`, { method: 'DELETE' });
      if (!res.ok && res.status !== 204) throw new Error('delete failed');
      setProposals((prev) => prev.filter((p) => p.id !== id));
      toast.success(getText('Propuesta eliminada.', 'Proposal deleted.'));
    } catch {
      toast.error(getText('No se pudo eliminar. Intenta de nuevo.', "Couldn't delete it. Try again."));
    } finally {
      setActingOn(null);
    }
  }

  // Elegir un cliente existente autocompleta nombre/correo/teléfono (siguen editables) — antes
  // solo se podía escribir a mano, incluso si el cliente ya existía en Clientes.
  function selectCustomer(id: string) {
    setSelectedCustomerId(id);
    if (id === NEW_CUSTOMER) return;
    const c = customers.find((cust) => cust.id === id);
    if (!c) return;
    setName(c.name);
    setEmail(c.email ?? '');
    setPhone(c.phone ?? '');
  }

  // Migrado al generador compartido (tarea #2 del backlog de documentos -- ver
  // docs/audits/business-type-flows-audit.md, 2026-09-29). Antes dibujaba el PDF a mano aqui,
  // duplicado con InvoicesContent/PublicProposalContent; el criterio de "misma vista que la
  // publica" (tarea #337) se mantiene, solo cambia quien dibuja.
  async function handleDownloadPdf(p: ProposalRow) {
    // Mismo documento que ve y descarga el cliente: se arma desde la respuesta pública por el token (partes con RNC,
    // impuesto con su nombre, condiciones), así el PDF del panel y el público no pueden diferir.
    try {
      const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:8080';
      const res = await fetch(`${API_BASE}/api/public/proposals/${p.token}`, { cache: 'no-store' });
      if (!res.ok) throw new Error('load failed');
      const doc: ProposalDocument = await res.json();
      await downloadProposalPdf(doc, language === 'en' ? 'en' : 'es');
    } catch {
      toast.error(getText('No se pudo generar el PDF. Intenta de nuevo.', "Couldn't build the PDF. Try again."));
    }
  }

  function copyLink(token: string) {
    const url = `${window.location.origin}/propuesta/${token}`;
    navigator.clipboard.writeText(url).then(
      () => toast.success(getText('Link copiado.', 'Link copied.')),
      () => toast.error(getText('No se pudo copiar el link.', "Couldn't copy the link.")),
    );
  }

  // Tiempo sin responder de una solicitud nueva ("3 h", "2 d").
  const waiting = (iso: string) => {
    const mins = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
    if (mins < 60) return getText(`hace ${mins} min`, `${mins} min ago`);
    const h = Math.round(mins / 60);
    if (h < 48) return getText(`hace ${h} h`, `${h} h ago`);
    return getText(`hace ${Math.round(h / 24)} d`, `${Math.round(h / 24)} d ago`);
  };

  const fmtDate = (iso: string) =>
    new Date(iso).toLocaleDateString(language === 'es' ? 'es-DO' : 'en-US', { month: 'short', day: 'numeric', year: 'numeric' });

  // expiresAt viene de un <input type="date"> (medianoche UTC) — con new Date() se vería el día
  // anterior en América, así que se arma la fecha local con año/mes/día.
  const fmtDateOnly = (iso: string) => {
    const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
    if (!y || !m || !d) return fmtDate(iso);
    return new Date(y, m - 1, d).toLocaleDateString(language === 'es' ? 'es-DO' : 'en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  };

  const q = query.trim().toLowerCase();
  const matchesQuery = (p: ProposalRow) =>
    !q || p.title.toLowerCase().includes(q) || p.customerName.toLowerCase().includes(q) || (p.customerEmail ?? '').toLowerCase().includes(q);
  const base = sourceFilter ? proposals.filter((p) => p.source === sourceFilter) : proposals;
  const searched = base.filter(matchesQuery);
  const statusCount = (st: ProposalRow['status']) => searched.filter((p) => shownStatus(p) === st).length;
  const visible = searched.filter((p) => statusFilter === 'all' || shownStatus(p) === statusFilter);
  const isResolved = (p: ProposalRow) => ['Accepted', 'Expired', 'Declined'].includes(shownStatus(p));
  const active = visible.filter((p) => !isResolved(p));
  const resolved = visible.filter(isResolved);
  const filtering = statusFilter !== 'all' || q !== '';
  // Pendiente de aceptar = enviadas y vigentes (un borrador todavía no lo ve el cliente), por moneda.
  const pendingByCurrency = base
    .filter((p) => shownStatus(p) === 'Sent')
    .reduce<Record<string, number>>((acc, p) => {
      acc[p.currency] = (acc[p.currency] ?? 0) + p.amount;
      return acc;
    }, {});
  const pendingEntries = Object.entries(pendingByCurrency);

  return (
    <div className={sourceFilter ? "" : "min-h-screen bg-gray-50 dark:bg-neutral-950 text-gray-900 dark:text-white"}>
      <Toast toasts={toast.toasts} onRemove={toast.remove} />
      <div className={sourceFilter ? 'max-w-3xl' : 'px-6 py-8 max-w-3xl mx-auto'}>
        {!sourceFilter && (
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-widest font-semibold text-gray-400 dark:text-neutral-500">
              {getText('Tu espacio', 'Your space')}
            </p>
            <h1 className="mt-1 text-2xl font-bold">{getText('Propuestas', 'Proposals')}</h1>
            <p className="mt-1 text-sm text-gray-500 dark:text-neutral-400">
              {getText('Envía una propuesta y deja que el cliente la acepte en línea.', 'Send a proposal and let the client accept it online.')}
            </p>
          </div>
          <button
            type="button"
            onClick={toggleForm}
            className="shrink-0 rounded-full px-4 py-2.5 text-sm font-semibold text-white"
            style={{ backgroundColor: 'var(--brand-primary, #045AFE)' }}
          >
            {showForm ? getText('Cancelar', 'Cancel') : getText('+ Nueva', '+ New')}
          </button>
        </div>
        )}

        {!sourceFilter && (
          <ModuleIntro
            id="proposals"
            className="mt-3"
            summary={getText(
              'Arma una propuesta o cotización con tus productos y manda el link para que el cliente la acepte en línea.',
              'Build a proposal or quote with your products and send the link so the client accepts it online.',
            )}
            steps={[
              getText('Toca + Nueva, elige el cliente, agrega las líneas y toca Crear propuesta.', 'Tap + New, pick the customer, add the lines and tap Create proposal.'),
              getText('Toca Enviar y después Copiar link para mandársela al cliente.', 'Tap Send, then Copy link to share it with the customer.'),
              getText('Cuando el cliente la acepta, pasa al Historial con el nombre de quien firmó.', 'When the customer accepts it, it moves to History with the name of who signed.'),
              getText('En Ajustes de propuestas defines la vigencia y las condiciones por defecto.', 'In Proposal settings you set the default validity and terms.'),
            ]}
          />
        )}

        {!sourceFilter && settings && (
          <div className="mt-4 rounded-2xl border border-gray-200/70 dark:border-neutral-800 bg-white dark:bg-neutral-900 px-4 py-3">
            <button type="button" onClick={() => setSettingsOpen((v) => !v)} className="flex w-full items-center justify-between gap-3 text-left">
              <span>
                <span className="block text-sm font-semibold">{getText('Ajustes de propuestas', 'Proposal settings')}</span>
                <span className="block text-xs text-gray-500 dark:text-neutral-400">
                  {[
                    settings.validityDays ? getText(`Válidas ${settings.validityDays} días`, `Valid ${settings.validityDays} days`) : getText('Sin vigencia por defecto', 'No default validity'),
                    settings.terms ? getText('con condiciones', 'with terms') : getText('sin condiciones', 'no terms'),
                    settings.tax.mode === 'none'
                      ? getText('sin impuesto', 'no tax')
                      : settings.tax.mode === 'included'
                        ? `${settings.tax.label ?? ''}`
                        : `${settings.tax.label ?? getText('Impuesto', 'Tax')} ${settings.tax.rate} %`,
                  ].join(' · ')}
                </span>
              </span>
              <span className="text-xs font-semibold text-brand-primary">{settingsOpen ? getText('Cerrar', 'Close') : getText('Editar', 'Edit')}</span>
            </button>
            {settingsOpen && (
              <div className="mt-3 space-y-3 border-t border-gray-100 pt-3 dark:border-neutral-800">
                <div>
                  <label className="text-xs text-gray-500 dark:text-neutral-400">{getText('Vigencia por defecto (días)', 'Default validity (days)')}</label>
                  <input
                    type="number"
                    min={1}
                    max={365}
                    value={settingsDraft.validityDays}
                    onChange={(e) => setSettingsDraft({ ...settingsDraft, validityDays: e.target.value })}
                    placeholder={getText('Ej. 15. Vacío = sin vigencia', 'E.g. 15. Empty = no validity')}
                    className="mt-1 w-full rounded-lg border border-gray-300 dark:border-neutral-700 bg-transparent px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs text-gray-500 dark:text-neutral-400">{getText('Condiciones por defecto', 'Default terms')}</label>
                  <textarea
                    value={settingsDraft.terms}
                    onChange={(e) => setSettingsDraft({ ...settingsDraft, terms: e.target.value })}
                    rows={3}
                    maxLength={2000}
                    placeholder={getText('Ej. Pago a 30 días. Entrega en 48 h en Santo Domingo.', 'E.g. Net 30. Delivery within 48 h.')}
                    className="mt-1 w-full rounded-lg border border-gray-300 dark:border-neutral-700 bg-transparent px-3 py-2 text-sm"
                  />
                </div>
                <p className="text-xs text-gray-500 dark:text-neutral-400">
                  {getText(
                    'El impuesto de las cotizaciones sale de Facturación y plan > Cobros e impuestos (ITBIS). Si no está configurado ahí, se usa el impuesto de venta de la tienda.',
                    'The quote tax comes from Billing & plan > Collections and taxes. If it is not set there, the store sales tax is used.',
                  )}{' '}
                  <Link href={`/space/${slug}/settings`} className="font-semibold text-brand-primary hover:underline">{getText('Ir a Facturación', 'Go to Billing')}</Link>
                </p>
                <button
                  type="button"
                  onClick={saveSettings}
                  disabled={savingSettings}
                  className="rounded-full px-4 py-2 text-xs font-semibold text-white disabled:opacity-40"
                  style={{ backgroundColor: 'var(--brand-primary, #045AFE)' }}
                >
                  {savingSettings ? getText('Guardando…', 'Saving…') : getText('Guardar ajustes', 'Save settings')}
                </button>
              </div>
            )}
          </div>
        )}

        {showForm && (
          <div className="mt-4 rounded-2xl border border-gray-200/70 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-4 space-y-3">
            {customers.length > 0 && (
              <div>
                <label className="text-xs text-gray-500 dark:text-neutral-400">
                  {getText('Cliente', 'Customer')}
                </label>
                <CustomerPicker
                  className="mt-1"
                  customers={customers}
                  selectedId={selectedCustomerId === NEW_CUSTOMER ? null : selectedCustomerId}
                  onSelect={(c) => selectCustomer(c ? c.id : NEW_CUSTOMER)}
                  placeholder={getText('Buscar por nombre, teléfono o correo…', 'Search by name, phone or email…')}
                  newLabel={getText('+ Cliente nuevo', '+ New customer')}
                  noResultsLabel={getText('Sin resultados', 'No results')}
                />
              </div>
            )}
            <div>
              <label className="text-xs text-gray-500 dark:text-neutral-400">
                {getText('Nombre del cliente', "Customer's name")}
              </label>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={getText('Nombre completo o empresa', 'Full name or company')}
                className="mt-1 w-full rounded-lg border border-gray-300 dark:border-neutral-700 bg-transparent px-3 py-2 text-sm"
              />
            </div>
            <input
              value={contactName}
              onChange={(e) => setContactName(e.target.value)}
              maxLength={200}
              placeholder={getText('Persona de contacto (opcional, si el cliente es una empresa)', 'Contact person (optional, if the customer is a company)')}
              className="w-full rounded-lg border border-gray-300 dark:border-neutral-700 bg-transparent px-3 py-2 text-sm"
            />
            <div className="flex gap-3">
              <input
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={getText('Correo (opcional)', 'Email (optional)')}
                className="w-full rounded-lg border border-gray-300 dark:border-neutral-700 bg-transparent px-3 py-2 text-sm"
              />
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder={getText('Teléfono (opcional)', 'Phone (optional)')}
                className="w-full rounded-lg border border-gray-300 dark:border-neutral-700 bg-transparent px-3 py-2 text-sm"
              />
            </div>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={getText('Título de la propuesta (ej. Renovación de cocina, Menú de boda)', 'Proposal title (e.g. Kitchen remodel, Wedding menu)')}
              className="w-full rounded-lg border border-gray-300 dark:border-neutral-700 bg-transparent px-3 py-2 text-sm"
            />
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={getText('Descripción (opcional)', 'Description (optional)')}
              rows={3}
              className="w-full rounded-lg border border-gray-300 dark:border-neutral-700 bg-transparent px-3 py-2 text-sm"
            />
            <ProposalLinesEditor
              lines={lines}
              onChange={setLines}
              catalog={catalog}
              linkToCatalog={catalogLinksStock}
              defaultTaxRate={defaultTaxRate}
              fmt={fmt}
              getText={getText}
            />
            <div className="flex gap-3">
              {!hasLines && (
              <div className="flex-1">
                <label className="text-xs text-gray-500 dark:text-neutral-400">
                  {getText(`Monto (${currency})`, `Amount (${currency})`)}
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-gray-300 dark:border-neutral-700 bg-transparent px-3 py-2 text-sm"
                />
              </div>
              )}
              <div className="flex-1">
                <label className="text-xs text-gray-500 dark:text-neutral-400">
                  {getText('Expira (opcional)', 'Expires (optional)')}
                </label>
                <input
                  type="date"
                  value={expiresAt}
                  onChange={(e) => setExpiresAt(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-gray-300 dark:border-neutral-700 bg-transparent px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div>
              <label className="text-xs text-gray-500 dark:text-neutral-400">
                {getText('Condiciones (opcional)', 'Terms (optional)')}
              </label>
              <textarea
                value={terms}
                onChange={(e) => setTerms(e.target.value)}
                rows={2}
                maxLength={2000}
                placeholder={getText('Pago, entrega, garantía… El cliente las ve antes de aceptar.', 'Payment, delivery, warranty… The customer sees them before accepting.')}
                className="mt-1 w-full rounded-lg border border-gray-300 dark:border-neutral-700 bg-transparent px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="text-xs text-gray-500 dark:text-neutral-400">
                {getText('Documento adjunto (opcional)', 'Attached document (optional)')}
              </label>
              {attachmentUrl ? (
                <div className="mt-1 flex items-center justify-between gap-2 rounded-lg border border-gray-300 dark:border-neutral-700 px-3 py-2 text-sm">
                  <span className="truncate">📎 {attachmentName}</span>
                  <button
                    type="button"
                    onClick={() => { setAttachmentUrl(null); setAttachmentName(null); }}
                    className="shrink-0 min-h-8 min-w-8 rounded-full text-gray-400 hover:text-red-600"
                    aria-label={getText('Quitar adjunto', 'Remove attachment')}
                  >
                    ✕
                  </button>
                </div>
              ) : (
                <input
                  type="file"
                  accept="application/pdf,image/jpeg,image/png,image/webp"
                  onChange={handleAttachmentChange}
                  disabled={uploadingAttachment}
                  className="mt-1 w-full text-sm text-gray-500 dark:text-neutral-400 file:mr-3 file:rounded-full file:border-0 file:bg-brand-primary file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white disabled:opacity-40"
                />
              )}
              {uploadingAttachment && (
                <p className="mt-1 text-xs text-gray-400 dark:text-neutral-500">{getText('Subiendo…', 'Uploading…')}</p>
              )}
            </div>
            <button
              type="button"
              onClick={handleSave}
              disabled={!canSave}
              className="w-full rounded-full px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-40"
              style={{ backgroundColor: 'var(--brand-primary, #045AFE)' }}
            >
              {saving
                ? getText('Guardando…', 'Saving…')
                : editingId
                  ? getText('Guardar cambios', 'Save changes')
                  : getText('Crear propuesta', 'Create proposal')}
            </button>
          </div>
        )}

        {base.length > 0 && (
          <div className="mt-6 space-y-3">
            {pendingEntries.length > 0 && (
              <p className="text-sm text-gray-500 dark:text-neutral-400">
                {getText('Pendiente de aceptar', 'Pending acceptance')}:{' '}
                <span className="font-semibold text-gray-900 dark:text-white">
                  {pendingEntries
                    .map(([cur, total]) => fmt.format(total, cur))
                    .join(' + ')}
                </span>
              </p>
            )}
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={getText('Buscar por título o cliente…', 'Search by title or customer…')}
              className="w-full rounded-lg border border-gray-300 dark:border-neutral-700 bg-transparent px-3 py-2 text-sm"
            />
            <div className="flex flex-wrap gap-2">
              {([['all', getText('Todas', 'All'), searched.length]] as [string, string, number][])
                .concat((['Draft', 'Sent', 'Accepted', 'Expired'] as const).map((st) => [st, STATUS_LABELS[st][language], statusCount(st)] as [string, string, number]))
                .map(([key, label, count]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setStatusFilter(key as 'all' | ProposalRow['status'])}
                    className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
                      statusFilter === key
                        ? 'border-brand-primary bg-brand-primary text-white'
                        : 'border-gray-300 text-gray-600 dark:border-neutral-700 dark:text-neutral-300'
                    }`}
                  >
                    {label} ({count})
                  </button>
                ))}
            </div>
          </div>
        )}

        <div className="mt-6 space-y-3">
          {active.length === 0 && (
            <p className="text-sm text-gray-400 dark:text-neutral-500">
              {filtering
                ? getText('Ninguna propuesta coincide con los filtros.', 'No proposals match the filters.')
                : base.length === 0
                  ? sourceFilter
                    ? getText('Todavía no hay solicitudes de cotización desde la tienda.', 'No quote requests from the store yet.')
                    : getText('Todavía no has creado propuestas.', "You haven't created any proposals yet.")
                  : getText('No hay propuestas activas.', 'No active proposals.')}
              {filtering && (
                <button
                  type="button"
                  onClick={() => {
                    setStatusFilter('all');
                    setQuery('');
                  }}
                  className="ml-2 font-medium text-brand-primary hover:underline"
                >
                  {getText('Quitar filtros', 'Clear filters')}
                </button>
              )}
            </p>
          )}
          {active.map((p) => (
            <div
              key={p.id}
              className="rounded-2xl border border-gray-200/70 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-4"
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    {p.source === 'store_request' && p.status === 'Draft' ? (
                      // Solicitud de la tienda sin responder: "Nueva" con el tiempo que lleva esperando.
                      <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                        {getText('Nueva', 'New')} · {waiting(p.createdAt)}
                      </span>
                    ) : (
                      <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_STYLES[shownStatus(p)]}`}>
                        {p.source === 'store_request' && p.status === 'Sent' ? getText('Respondida', 'Answered') : STATUS_LABELS[shownStatus(p)][language]}
                      </span>
                    )}
                    {p.source === 'store_request' && p.status !== 'Draft' && (
                      <span className="shrink-0 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700 dark:bg-amber-950/50 dark:text-amber-300">
                        {getText('Desde la tienda', 'From the store')}
                      </span>
                    )}
                    <p className="truncate text-sm font-semibold">{p.title}</p>
                  </div>
                  <p className="mt-1 text-xs text-gray-500 dark:text-neutral-400">
                    {p.customerName}{p.contactName ? ` (${p.contactName})` : ''} · {fmt.format(p.amount, p.currency)}
                    {p.items && p.items.length > 0 ? ` · ${p.items.length} ${getText(p.items.length === 1 ? 'línea' : 'líneas', p.items.length === 1 ? 'line' : 'lines')}` : ''}
                    {p.expiresAt ? ` · ${getText('vence', 'expires')} ${fmtDateOnly(p.expiresAt)}` : ''}
                  </p>
                  {p.notes && (
                    <p className="mt-1 whitespace-pre-line rounded-lg bg-gray-50 px-2 py-1 text-xs text-gray-600 dark:bg-neutral-800/60 dark:text-neutral-300">
                      <span className="font-semibold">{getText('Notas internas', 'Internal notes')}:</span> {p.notes}
                    </p>
                  )}
                  {p.attachmentUrl && (
                    <a
                      href={p.attachmentUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-1 inline-block text-xs font-medium text-brand-primary hover:underline"
                    >
                      📎 {getText('Ver documento adjunto', 'View attached document')}
                    </a>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
                  {p.status === 'Draft' && (
                    <button
                      type="button"
                      onClick={() => startEdit(p)}
                      className="rounded-full border border-gray-300 dark:border-neutral-700 px-3 py-2 text-xs font-semibold"
                    >
                      {getText('Editar', 'Edit')}
                    </button>
                  )}
                  {p.status === 'Draft' && (
                    <button
                      type="button"
                      onClick={() => handleSend(p.id)}
                      disabled={actingOn === p.id}
                      className="rounded-full px-3 py-2 text-xs font-semibold text-white disabled:opacity-40"
                      style={{ backgroundColor: 'var(--brand-primary, #045AFE)' }}
                    >
                      {getText('Enviar', 'Send')}
                    </button>
                  )}
                  {p.status === 'Sent' && (
                    <button
                      type="button"
                      onClick={() => copyLink(p.token)}
                      className="rounded-full border border-gray-300 dark:border-neutral-700 px-3 py-2 text-xs font-semibold"
                    >
                      {getText('Copiar link', 'Copy link')}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => handleDownloadPdf(p)}
                    className="rounded-full border border-gray-300 dark:border-neutral-700 px-3 py-2 text-xs font-semibold text-gray-500 dark:text-neutral-400"
                  >
                    PDF
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(p.id)}
                    disabled={actingOn === p.id}
                    className="rounded-full border border-gray-300 dark:border-neutral-700 px-3 py-2 text-xs font-semibold text-gray-500 dark:text-neutral-400 disabled:opacity-40"
                  >
                    {getText('Eliminar', 'Delete')}
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>

        {resolved.length > 0 && (
          <div className="mt-8">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-gray-500 dark:text-neutral-400">
              {getText('Historial', 'History')}
            </h2>
            <div className="mt-3 space-y-2">
              {resolved.slice(0, 20).map((p) => (
                <div
                  key={p.id}
                  className="flex flex-col gap-2 rounded-xl border border-gray-200/70 dark:border-neutral-800 p-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{p.title}</p>
                    <p className="text-xs text-gray-400 dark:text-neutral-500">
                      {p.customerName} · {fmt.format(p.amount, p.currency)}
                      {p.status === 'Accepted' && p.acceptedByName ? ` · ${getText('firmado por', 'signed by')} ${p.acceptedByName}` : ''}
                    </p>
                    {p.attachmentUrl && (
                      <a
                        href={p.attachmentUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs font-medium text-brand-primary hover:underline"
                      >
                        📎 {getText('Ver adjunto', 'View attachment')}
                      </a>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
                    {p.status === 'Accepted' && catalogLinksStock && (p.items ?? []).some((i) => i.inventoryItemId) && (
                      <button
                        type="button"
                        onClick={() => handleConvert(p.id)}
                        disabled={actingOn === p.id}
                        className="rounded-full border border-gray-300 dark:border-neutral-700 px-2 py-0.5 text-xs font-medium text-gray-600 dark:text-neutral-300 hover:border-brand-primary hover:text-brand-primary disabled:opacity-40"
                      >
                        {getText('Pasar a pedido', 'Turn into order')}
                      </button>
                    )}
                    {p.status === 'Accepted' && p.customerId && (
                      <Link
                        href={buildInvoiceLink(slug, { customerId: p.customerId, desc: p.title, amount: p.amount })}
                        className="rounded-full border border-gray-300 dark:border-neutral-700 px-2 py-0.5 text-xs font-medium text-gray-600 dark:text-neutral-300 hover:border-brand-primary hover:text-brand-primary"
                      >
                        {getText('Generar factura', 'Generate invoice')}
                      </Link>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDownloadPdf(p)}
                      className="rounded-full border border-gray-300 dark:border-neutral-700 px-2 py-0.5 text-xs font-medium text-gray-500 dark:text-neutral-400"
                    >
                      PDF
                    </button>
                    <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_STYLES[shownStatus(p)]}`}>
                      {STATUS_LABELS[shownStatus(p)][language]}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
