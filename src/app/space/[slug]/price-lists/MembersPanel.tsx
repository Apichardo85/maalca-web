'use client';

// Miembros de la tienda: las personas que iniciaron sesión en /{slug} y pidieron membresía. El dueño aprueba o
// rechaza y asigna la lista de precios de cada uno. Arriba, cómo se registran: con aprobación (por defecto) o
// abierto, entrando directo con una lista por defecto.
import { useEffect, useMemo, useState } from 'react';
import type { PriceListRow } from './PriceListsContent';
import type { SignupFieldState, StoreSignupFields } from '@/lib/store-account';

export interface StoreCustomerRow {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  businessName: string | null;
  taxId: string | null;
  message: string | null;
  status: 'pending' | 'approved' | 'rejected';
  priceListId: string | null;
  priceListName: string | null;
  notes: string | null;
  createdAt: string;
  approvedAt: string | null;
  orderCount: number;
  address?: string | null;
  gpsLat?: number | null;
  gpsLng?: number | null;
  deliveryFrequency?: string | null;
  wantsCredit?: boolean;
  /** Ficha en Clientes (Customer.Id) a la que quedó enlazada la cuenta al aprobarla. */
  customerId?: string | null;
}

export interface StoreSettings {
  signupMode: 'approval' | 'open';
  defaultPriceListId: string | null;
  signupNote: string | null;
  /** Qué pide el registro (lo guardado o la regla de siempre). Ausente en un API anterior. */
  fields?: StoreSignupFields | null;
  /** false = el negocio nunca lo configuró y rige la regla de siempre. */
  fieldsCustom?: boolean;
}

interface Props {
  slug: string;
  lists: PriceListRow[];
  initialMembers: StoreCustomerRow[];
  initialSettings: StoreSettings | null;
  getText: (es: string, en: string) => string;
  language: 'es' | 'en';
  onError: (msg: string) => void;
  onSuccess: (msg: string) => void;
  /** Bandeja de Solicitudes: solo la lista (arranca en Pendientes), sin los ajustes del registro. */
  inboxMode?: boolean;
}

const STATUS_STYLE: Record<StoreCustomerRow['status'], string> = {
  pending: 'bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300',
  approved: 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400',
  rejected: 'bg-gray-100 text-gray-500 dark:bg-neutral-800 dark:text-neutral-400',
};

export function MembersPanel({ slug, lists, initialMembers, initialSettings, getText, language, onError, onSuccess, inboxMode = false }: Props) {
  const [members, setMembers] = useState(initialMembers);
  const [settings, setSettings] = useState<StoreSettings>(initialSettings ?? { signupMode: 'approval', defaultPriceListId: null, signupNote: null });
  const [savingSettings, setSavingSettings] = useState(false);
  // Solo se mandan los campos del registro si el dueño los tocó: guardar la nota no congela la regla de siempre.
  const [fieldsDirty, setFieldsDirty] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [filter, setFilter] = useState<'all' | StoreCustomerRow['status']>(inboxMode ? 'pending' : 'all');
  // Lista elegida en el selector de cada solicitud pendiente antes de aprobar.
  const [pick, setPick] = useState<Record<string, string>>({});
  // Al aprobar: ficha de Clientes existente a la que se enlaza la cuenta (llave). Sin elegir, se crea una ficha nueva.
  const [linkTo, setLinkTo] = useState<Record<string, { id: string; name: string } | null>>({});

  const pendingCount = members.filter((m) => m.status === 'pending').length;
  const shown = useMemo(() => members.filter((m) => filter === 'all' || m.status === filter), [members, filter]);
  const STATUS_LABEL = {
    pending: getText('Pendiente', 'Pending'),
    approved: getText('Aprobado', 'Approved'),
    rejected: getText('Rechazado', 'Rejected'),
  } as const;

  async function patch(id: string, body: Record<string, unknown>, okMsg: string) {
    setBusyId(id);
    try {
      const res = await fetch(`/api/space/${slug}/store-customers/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data) {
        onError(data?.error?.message ?? getText('No se pudo actualizar.', "Couldn't update."));
        return;
      }
      setMembers((prev) => prev.map((m) => (m.id === id ? data : m)));
      onSuccess(okMsg);
    } catch {
      onError(getText('No se pudo actualizar.', "Couldn't update."));
    } finally {
      setBusyId(null);
    }
  }

  async function remove(m: StoreCustomerRow) {
    if (!window.confirm(getText(`¿Eliminar a ${m.name} de la tienda? Sus pedidos se conservan y puede volver a pedir acceso.`, `Delete ${m.name} from the store? Their orders are kept and they can request access again.`))) return;
    setBusyId(m.id);
    try {
      const res = await fetch(`/api/space/${slug}/store-customers/${m.id}`, { method: 'DELETE' });
      if (!res.ok) {
        onError(getText('No se pudo eliminar.', "Couldn't delete."));
        return;
      }
      setMembers((prev) => prev.filter((x) => x.id !== m.id));
      onSuccess(getText(`${m.name} eliminado.`, `${m.name} deleted.`));
    } catch {
      onError(getText('No se pudo eliminar.', "Couldn't delete."));
    } finally {
      setBusyId(null);
    }
  }

  async function saveSettings() {
    setSavingSettings(true);
    try {
      const res = await fetch(`/api/space/${slug}/store-settings`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...settings, fields: fieldsDirty ? settings.fields : null }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data) {
        onError(data?.error?.message ?? getText('No se pudo guardar.', "Couldn't save."));
        return;
      }
      setSettings(data);
      setFieldsDirty(false);
      onSuccess(getText('Registro guardado.', 'Sign-up settings saved.'));
    } catch {
      onError(getText('No se pudo guardar.', "Couldn't save."));
    } finally {
      setSavingSettings(false);
    }
  }

  const selectCls = 'min-h-10 rounded-lg border border-border bg-surface px-2 text-sm text-text-primary';

  // Qué pide el registro: una fila por campo con Obligatorio / Opcional / No pedir. El nombre siempre se pide.
  const FIELD_ROWS: { key: keyof StoreSignupFields; label: string; hint?: string; noRequired?: boolean }[] = [
    { key: 'businessName', label: getText('Empresa o negocio', 'Company or business') },
    { key: 'phone', label: getText('Teléfono', 'Phone') },
    { key: 'taxId', label: getText('RNC, cédula o Tax ID', 'RNC, cédula or Tax ID'), hint: getText('Puedes pedirlo después, al facturar.', 'You can ask for it later, when invoicing.') },
    { key: 'address', label: getText('Dirección de entrega o ubicación', 'Delivery address or location'), hint: getText('Puedes pedirla en el primer pedido con entrega.', 'You can ask for it on the first delivery order.') },
    { key: 'deliveryFrequency', label: getText('Frecuencia de entrega', 'Delivery frequency') },
    { key: 'credit', label: getText('Solicitar crédito', 'Request credit'), noRequired: true },
    { key: 'message', label: getText('Mensaje para el negocio', 'Message to the business') },
  ];
  const STATE_LABEL: Record<SignupFieldState, string> = {
    required: getText('Obligatorio', 'Required'),
    optional: getText('Opcional', 'Optional'),
    off: getText('No pedir', "Don't ask"),
  };
  const setField = (key: keyof StoreSignupFields, value: SignupFieldState) => {
    setFieldsDirty(true);
    setSettings((prev) => (prev.fields ? { ...prev, fields: { ...prev.fields, [key]: value } } : prev));
  };
  const approvedWithoutPrice = members.some((m) => m.status === 'approved' && !m.priceListId);

  return (
    <section className={inboxMode ? 'mt-4' : 'mt-10'}>
      <h2 className="text-lg font-bold text-text-primary">
        {getText('Miembros de la tienda', 'Store members')}
        {pendingCount > 0 && <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800 dark:bg-amber-900/30 dark:text-amber-300">{pendingCount} {getText('por revisar', 'to review')}</span>}
      </h2>
      <p className="mt-1 text-sm text-text-muted">
        {getText(
          'Tus clientes tocan "Entrar" en tu página, inician sesión con Google o su correo y piden membresía. Al aprobarlos con una lista, ven y pagan esos precios.',
          'Customers tap "Sign in" on your page, sign in with Google or email and request membership. Once approved with a list, they see and pay those prices.',
        )}
      </p>

      {!inboxMode && (
      <div className="mt-4 rounded-xl border border-border bg-surface p-4 space-y-3">
        <p className="text-sm font-semibold text-text-primary">{getText('¿Cómo se registran?', 'How do they sign up?')}</p>
        <div className="flex flex-col gap-2 text-sm text-text-primary">
          <label className="flex items-start gap-2">
            <input type="radio" name="signup-mode" className="mt-1" checked={settings.signupMode === 'approval'} onChange={() => setSettings({ ...settings, signupMode: 'approval' })} />
            <span>{getText('Con aprobación — reviso cada solicitud y le asigno su lista', 'With approval — I review each request and assign its list')}</span>
          </label>
          <label className="flex items-start gap-2">
            <input type="radio" name="signup-mode" className="mt-1" checked={settings.signupMode === 'open'} onChange={() => setSettings({ ...settings, signupMode: 'open' })} />
            <span>{getText('Abierto — cualquiera que se registre entra directo con esta lista:', 'Open — anyone who signs up gets in with this list:')}</span>
          </label>
          {settings.signupMode === 'open' && (
            <select
              className={selectCls + ' ml-6 max-w-xs'}
              value={settings.defaultPriceListId ?? ''}
              onChange={(e) => setSettings({ ...settings, defaultPriceListId: e.target.value || null })}
            >
              <option value="">{getText('— Sin lista (precio público) —', '— No list (public price) —')}</option>
              {lists.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
            </select>
          )}
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-text-secondary">{getText('Nota en el formulario (opcional)', 'Note on the form (optional)')}</label>
          <textarea
            rows={2}
            maxLength={500}
            value={settings.signupNote ?? ''}
            onChange={(e) => setSettings({ ...settings, signupNote: e.target.value || null })}
            placeholder={getText('Ej. Mayoristas: incluye tu Tax ID o certificado de reventa.', 'E.g. Wholesalers: include your Tax ID or resale certificate.')}
            className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text-primary placeholder:text-text-muted"
          />
        </div>
        {settings.fields && (
          <div>
            <p className="text-sm font-semibold text-text-primary">{getText('Qué pide el registro', 'What sign-up asks for')}</p>
            <p className="mt-0.5 text-xs text-text-muted">
              {getText(
                'El nombre siempre se pide, y con Google ya viene lleno. Cada campo de más es un cliente menos que termina el registro: pide aquí solo lo que necesitas para aprobar.',
                'Name is always asked, and with Google it is already filled. Every extra field is one less customer who finishes signing up: ask only what you need to approve.',
              )}
              {!settings.fieldsCustom && ' ' + getText('Hoy rige la configuración de siempre de tu tipo de negocio.', 'Today the default for your business type applies.')}
            </p>
            <div className="mt-2 divide-y divide-border rounded-lg border border-border">
              {FIELD_ROWS.map((row) => (
                <div key={row.key} className="flex flex-col gap-2 px-3 py-2 sm:flex-row sm:items-center sm:justify-between">
                  <span className="text-sm text-text-primary">
                    {row.label}
                    {row.hint && <span className="block text-xs text-text-muted">{row.hint}</span>}
                  </span>
                  <div role="radiogroup" aria-label={row.label} className="flex gap-1">
                    {(['required', 'optional', 'off'] as SignupFieldState[]).filter((st) => !(row.noRequired && st === 'required')).map((st) => (
                      <button
                        key={st}
                        type="button"
                        role="radio"
                        aria-checked={settings.fields![row.key] === st}
                        onClick={() => setField(row.key, st)}
                        className={`min-h-9 rounded-full border px-3 text-xs font-medium ${settings.fields![row.key] === st ? 'border-brand-primary bg-brand-primary text-white' : 'border-border text-text-primary'}`}
                      >
                        {STATE_LABEL[st]}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
        <button type="button" onClick={saveSettings} disabled={savingSettings} className="min-h-10 rounded-lg bg-brand-primary px-4 text-sm font-semibold text-white hover:bg-brand-primary-hover disabled:opacity-50">
          {savingSettings ? getText('Guardando…', 'Saving…') : getText('Guardar registro', 'Save sign-up')}
        </button>
        {approvedWithoutPrice && (
          <p className="text-xs text-amber-700 dark:text-amber-300">
            {getText(
              'Tienes miembros aprobados sin lista de precios: ven el precio público o, en modo Cotizar, ninguno. Asígnales una lista para que la membresía les dé algo.',
              'You have approved members without a price list: they see the public price or, in quote mode, none. Assign them a list so membership gives them something.',
            )}
          </p>
        )}
      </div>
      )}

      {members.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-2">
          {(['all', 'pending', 'approved', 'rejected'] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              className={`min-h-9 rounded-full border px-3 text-xs font-medium ${filter === f ? 'border-brand-primary bg-brand-primary text-white' : 'border-border text-text-primary'}`}
            >
              {f === 'all' ? getText('Todos', 'All') : STATUS_LABEL[f]}
            </button>
          ))}
        </div>
      )}

      {members.length === 0 ? (
        <div className="mt-4 rounded-xl border border-dashed border-border p-6 text-center text-sm text-text-muted">
          {getText('Todavía nadie ha pedido membresía.', 'Nobody has requested membership yet.')}
        </div>
      ) : (
        <ul className="mt-3 space-y-3">
          {shown.map((m) => (
            <li key={m.id} className="rounded-xl border border-border bg-surface p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-semibold text-text-primary">
                    {m.name}
                    {m.businessName && <span className="font-normal text-text-muted"> · {m.businessName}</span>}
                  </p>
                  <p className="text-xs text-text-muted">
                    {m.email}{m.phone ? ` · ${m.phone}` : ''}{m.taxId ? ` · Tax ID ${m.taxId}` : ''}
                  </p>
                  {m.message && <p className="mt-1 text-sm italic text-text-secondary">“{m.message}”</p>}
                  {(m.address || m.gpsLat != null || m.deliveryFrequency || m.wantsCredit) && (
                    <p className="mt-1 text-xs text-text-secondary">
                      {[m.address, m.gpsLat != null ? getText('con ubicación', 'with location') : null, m.deliveryFrequency ? ({ daily: getText('entrega diaria', 'daily delivery'), weekly: getText('entrega semanal', 'weekly delivery'), on_demand: getText('entrega a pedido', 'on-demand delivery') } as Record<string, string>)[m.deliveryFrequency] : null, m.wantsCredit ? getText('pide crédito', 'requests credit') : null].filter(Boolean).join(' · ')}
                    </p>
                  )}
                  <p className="mt-1 text-xs text-text-muted">
                    {new Date(m.createdAt).toLocaleDateString(language === 'en' ? 'en-US' : 'es', { day: 'numeric', month: 'short', year: 'numeric' })}
                    {m.orderCount > 0 && ` · ${m.orderCount} ${getText(m.orderCount === 1 ? 'pedido' : 'pedidos', m.orderCount === 1 ? 'order' : 'orders')}`}
                  </p>
                </div>
                <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${STATUS_STYLE[m.status]}`}>{STATUS_LABEL[m.status]}</span>
              </div>

              {m.status !== 'approved' && (
                <CustomerLinkPicker
                  slug={slug}
                  linked={linkTo[m.id] ?? null}
                  onChange={(c) => setLinkTo((p) => ({ ...p, [m.id]: c }))}
                  getText={getText}
                  disabled={busyId === m.id}
                />
              )}
              {m.status === 'approved' && !m.customerId && (
                <div className="mt-3 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 dark:border-amber-500/40 dark:bg-amber-500/10">
                  <p className="text-xs text-amber-900 dark:text-amber-200">
                    {getText('Este miembro no tiene ficha en Clientes. Elige la suya para ver sus pedidos y crearle contrato.', 'This member has no record in Customers. Pick theirs to see their orders and create a contract.')}
                  </p>
                  <CustomerLinkPicker
                    slug={slug}
                    linked={linkTo[m.id] ?? null}
                    onChange={(c) => {
                      setLinkTo((p) => ({ ...p, [m.id]: c }));
                      if (c) patch(m.id, { linkCustomerId: c.id }, getText(`${m.name} enlazado con ${c.name}.`, `${m.name} linked to ${c.name}.`));
                    }}
                    getText={getText}
                    disabled={busyId === m.id}
                  />
                </div>
              )}

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <select
                  className={selectCls}
                  disabled={busyId === m.id}
                  value={m.status === 'pending' ? (pick[m.id] ?? m.priceListId ?? lists[0]?.id ?? '') : (m.priceListId ?? '')}
                  onChange={(e) => {
                    const v = e.target.value;
                    if (m.status === 'pending') setPick((p) => ({ ...p, [m.id]: v }));
                    else patch(m.id, v ? { priceListId: v } : { clearPriceList: true }, getText('Lista actualizada.', 'List updated.'));
                  }}
                  aria-label={getText('Lista de precios', 'Price list')}
                >
                  <option value="">{getText('Sin lista (precio público)', 'No list (public price)')}</option>
                  {lists.map((l) => <option key={l.id} value={l.id}>{l.name}{l.isActive ? '' : ` (${getText('pausada', 'paused')})`}</option>)}
                </select>
                {m.status !== 'approved' && (
                  <button
                    type="button"
                    disabled={busyId === m.id}
                    onClick={() => {
                      const listId = m.status === 'pending' ? (pick[m.id] ?? m.priceListId ?? lists[0]?.id ?? '') : (m.priceListId ?? '');
                      const linked = linkTo[m.id];
                      patch(
                        m.id,
                        { status: 'approved', ...(listId ? { priceListId: listId } : {}), ...(linked ? { linkCustomerId: linked.id } : {}) },
                        linked
                          ? getText(`${m.name} aprobado y enlazado con ${linked.name}.`, `${m.name} approved and linked to ${linked.name}.`)
                          : getText(`${m.name} aprobado.`, `${m.name} approved.`),
                      );
                    }}
                    className="min-h-10 rounded-full bg-brand-primary px-4 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
                  >
                    ✓ {getText('Aprobar', 'Approve')}
                  </button>
                )}
                {m.status === 'approved' && m.customerId && (m.address || m.deliveryFrequency || m.wantsCredit) && (
                  <a
                    href={`/space/${slug}/contratos?nuevo=1&cliente=${encodeURIComponent(m.customerId)}${m.deliveryFrequency ? `&freq=${m.deliveryFrequency}` : ''}${m.wantsCredit ? '&credito=1' : ''}`}
                    className="inline-flex min-h-10 items-center rounded-full border border-brand-primary px-4 text-xs font-semibold text-brand-primary hover:bg-brand-primary/10"
                  >
                    {getText('Crear contrato', 'Create contract')}
                  </a>
                )}
                {m.status !== 'rejected' && (
                  <button
                    type="button"
                    disabled={busyId === m.id}
                    onClick={() => patch(m.id, { status: 'rejected' }, m.status === 'approved' ? getText('Acceso retirado.', 'Access removed.') : getText('Solicitud rechazada.', 'Request rejected.'))}
                    className="min-h-10 rounded-full border border-red-300 px-4 text-xs font-medium text-red-600 hover:bg-red-50 disabled:opacity-50 dark:border-red-500/40 dark:text-red-300 dark:hover:bg-red-950"
                  >
                    {m.status === 'approved' ? getText('Quitar acceso', 'Remove access') : getText('Rechazar', 'Reject')}
                  </button>
                )}
                <button
                  type="button"
                  disabled={busyId === m.id}
                  onClick={() => remove(m)}
                  className="min-h-10 rounded-full px-3 text-xs font-medium text-text-muted underline hover:text-red-600 disabled:opacity-50"
                >
                  {getText('Eliminar', 'Delete')}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/**
 * Al aprobar a un miembro: "Crear ficha nueva" (por defecto) o "Enlazar con cliente existente", buscando en Clientes.
 * El enlace es por llave (Customer.Id); la API ya no lo deduce por correo (C8 del plan de Brechen).
 */
function CustomerLinkPicker({
  slug,
  linked,
  onChange,
  getText,
  disabled,
}: {
  slug: string;
  linked: { id: string; name: string } | null;
  onChange: (c: { id: string; name: string } | null) => void;
  getText: (es: string, en: string) => string;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [results, setResults] = useState<{ id: string; name: string; email: string | null; phone: string | null }[]>([]);

  useEffect(() => {
    if (!open || q.trim().length < 2) {
      setResults([]);
      return;
    }
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      try {
        const qs = new URLSearchParams({ page: '1', limit: '8', search: q.trim() });
        const res = await fetch(`/api/space/${slug}/customers?${qs}`, { cache: 'no-store', signal: ctrl.signal });
        if (!res.ok) return;
        const json = await res.json();
        setResults(json?.data ?? []);
      } catch {
        // Búsqueda cancelada o sin red: se queda la lista anterior.
      }
    }, 250);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [open, q, slug]);

  if (linked) {
    return (
      <p className="mt-3 flex flex-wrap items-center gap-2 text-xs text-text-secondary">
        <span>
          {getText('Se enlazará con la ficha', 'Will be linked to the record')} <strong className="text-text-primary">{linked.name}</strong>
        </span>
        <button type="button" disabled={disabled} onClick={() => onChange(null)} className="underline hover:text-text-primary">
          {getText('Crear ficha nueva', 'Create a new record')}
        </button>
      </p>
    );
  }

  if (!open) {
    return (
      <p className="mt-3 text-xs text-text-muted">
        {getText('Al aprobar se crea su ficha en Clientes.', 'Approving creates their record in Customers.')}{' '}
        <button type="button" disabled={disabled} onClick={() => setOpen(true)} className="font-medium text-brand-primary underline">
          {getText('Enlazar con cliente existente', 'Link to an existing customer')}
        </button>
      </p>
    );
  }

  return (
    <div className="mt-3 rounded-lg border border-border p-2">
      <div className="flex items-center gap-2">
        <input
          autoFocus
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={getText('Busca por nombre, teléfono o correo', 'Search by name, phone or email')}
          className="min-h-9 w-full rounded-md border border-border bg-surface px-2 text-sm text-text-primary"
        />
        <button type="button" onClick={() => { setOpen(false); setQ(''); }} className="shrink-0 text-xs text-text-muted underline">
          {getText('Cancelar', 'Cancel')}
        </button>
      </div>
      {q.trim().length >= 2 && results.length === 0 && (
        <p className="mt-2 text-xs text-text-muted">{getText('Sin coincidencias.', 'No matches.')}</p>
      )}
      {results.length > 0 && (
        <ul className="mt-2 divide-y divide-border">
          {results.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                onClick={() => { onChange({ id: c.id, name: c.name }); setOpen(false); setQ(''); }}
                className="flex w-full min-h-9 flex-col items-start px-1 py-1.5 text-left text-sm hover:bg-surface-muted"
              >
                <span className="font-medium text-text-primary">{c.name}</span>
                <span className="text-xs text-text-muted">{[c.phone, c.email].filter(Boolean).join(' · ') || '—'}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
