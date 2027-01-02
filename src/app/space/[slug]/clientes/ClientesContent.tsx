'use client';

import { formatPhoneInput, isValidPhone, normalizePhone, PHONE_INPUT_PROPS } from '@/lib/phone';
import { useEffect, useRef, useState } from 'react';
import { useSimpleLanguage } from '@/hooks/useSimpleLanguage';
import { ModuleIntro } from '@/components/space/ModuleIntro';
import { useToast } from '@/hooks/useToast';
import { Toast } from '@/components/ui/Toast';
import { Modal } from '@/components/ui/Modal';
import { CustomerSitesPanel } from '@/components/equipment/CustomerSitesPanel';
import { CustomerRequirementsPanel } from '@/components/fleet/CustomerRequirementsPanel';
import { DangerZoneDelete } from '@/components/space/DangerZoneDelete';
import { CustomerInsights } from './CustomerInsights';
import { SalesReport } from './SalesReport';
import { ImportTab } from '../contratos/ImportTab';
import { Pagination } from '@/components/ui/Pagination';
import { ChartColumn, Mail, MapPin, MessageCircle, Phone, Plus, Upload } from 'lucide-react';
import { Button, buttonClasses } from '@/components/ds/Button';
import { PageHeader } from '@/components/ds/PageHeader';

const PAGE_SIZE = 50;

export interface CustomerRow {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  address?: string | null;
  rnc?: string | null;
  notes: string | null;
  status: 'Active' | 'Inactive';
  lastVisit: string | null;
  totalVisits: number;
  createdAt: string;
  /** Ficha que podría ser la misma persona o empresa (mismo teléfono o correo); el dueño las une o descarta el aviso. */
  possibleDuplicateOfId?: string | null;
  possibleDuplicateOfName?: string | null;
}

interface HistoryAppointment {
  id: string;
  date: string;
  time: string;
  status: string;
  serviceName: string | null;
  staffName: string | null;
}

interface HistoryInvoice {
  id: string;
  invoiceNumber: string;
  total: number;
  status: string;
  issueDate: string;
}

interface HistoryReservation {
  id: string;
  date: string;
  time: string;
  partySize: number;
  status: string;
}

interface HistoryQueueVisit {
  id: string;
  createdAt: string;
  status: string;
  channel: string;
}

interface HistoryProposal {
  id: string;
  title: string;
  amount: number;
  currency: string;
  status: string;
}

interface HistoryOrder {
  id: string;
  total: number;
  status: string;
  createdAt: string;
  tableNumber?: string | null;
  channel: string;
  paymentMethod?: string | null;
  collectedAt?: string | null;
}

interface CustomerHistory {
  customer: CustomerRow;
  appointments: HistoryAppointment[];
  invoices: HistoryInvoice[];
  reservations: HistoryReservation[];
  queueVisits: HistoryQueueVisit[];
  proposals: HistoryProposal[];
  orders?: HistoryOrder[];
}

// Los estados llegan del backend en inglés (Paid, NoShow…); en la ficha se muestran traducidos.
// OJO: QueueEntry.Status se guarda en minúsculas y snake_case ("waiting", "in_service", "no_show",
// "completed" — ver Maalca.Domain/Entities/AdditionalEntities.cs), a diferencia de los demás
// estados que llegan en PascalCase. Si falta una clave aquí, st() cae de vuelta al string crudo
// en inglés aunque el idioma del panel sea español — por eso van ambas formas.
const STATUS_ES: Record<string, string> = {
  Pending: 'Pendiente', Paid: 'Pagada', Overdue: 'Vencida', Cancelled: 'Cancelada', Canceled: 'Cancelada',
  Requested: 'Solicitada', Confirmed: 'Confirmada', Seated: 'Sentados', Completed: 'Completada', NoShow: 'No llegó',
  Scheduled: 'Agendada', Preparing: 'En preparación', Ready: 'Lista', Fulfilled: 'Entregado', Draft: 'Borrador',
  Sent: 'Enviada', Accepted: 'Aceptada', Rejected: 'Rechazada', Waiting: 'En espera', Served: 'Atendido',
  Active: 'Activo', Inactive: 'Inactivo', InProgress: 'En curso',
  // Fila de espera (QueueEntry) — valores reales, en minúsculas:
  waiting: 'En espera', in_service: 'Atendiendo', completed: 'Completada', no_show: 'No llegó',
};

// Canal de la visita a la fila (QueueEntry.Channel): "in-person" | "phone" | "web".
const CHANNEL_ES: Record<string, string> = {
  'in-person': 'En persona', phone: 'Teléfono', web: 'Web',
};

const validEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim());

interface Props {
  slug: string;
  initialCustomers: CustomerRow[];
  initialTotal?: number;
  // Solo true cuando quien mira la página es un admin de plataforma en modo soporte (ver
  // isImpersonation en layout.tsx) — el gate real (platform_admin + platform_role Owner) vive
  // en el backend, esto solo decide si se muestra el botón.
  canHardDelete?: boolean;
  // Negocios tipo tienda (reparto): correo y dirección son obligatorios al crear un cliente.
  requireContact?: boolean;
  currency?: 'USD' | 'DOP';
}

// Clientes (tarea #249) — lista + ficha con historial real. Reusa el backend Customer.cs que ya
// existía (CRUD completo) desde antes de esta tarea, y el vínculo por teléfono con
// Appointment/Invoice/QueueEntry/TableReservation/Proposal cableado en la tarea #244.
export function ClientesContent({ slug, initialCustomers, initialTotal, canHardDelete, requireContact = false, currency = 'USD' }: Props) {
  const sym = currency === 'DOP' ? 'RD$' : '$';
  const { language } = useSimpleLanguage();
  const getText = (es: string, en: string) => (language === 'es' ? es : en);
  const toast = useToast();

  const [customers, setCustomers] = useState<CustomerRow[]>(initialCustomers);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(initialTotal ?? initialCustomers.length);
  const firstLoad = useRef(true);
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [rnc, setRnc] = useState('');
  const [address, setAddress] = useState('');
  const [saving, setSaving] = useState(false);
  const [editForm, setEditForm] = useState<{ name: string; phone: string; email: string; rnc: string; address: string; notes: string } | null>(null);
  const [editSaving, setEditSaving] = useState(false);

  const [selected, setSelected] = useState<CustomerRow | null>(null);
  const [history, setHistory] = useState<CustomerHistory | null>(null);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [showReport, setShowReport] = useState(false);
  const [showImport, setShowImport] = useState(false);

  // Búsqueda y paginación van al servidor (PAGE_SIZE por página), no se filtra en el cliente.
  const filtered = customers;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  async function load(p: number, q: string) {
    try {
      const qs = new URLSearchParams({ page: String(p), limit: String(PAGE_SIZE) });
      if (q.trim()) qs.set('search', q.trim());
      const res = await fetch(`/api/space/${slug}/customers?${qs}`, { cache: 'no-store' });
      if (!res.ok) return;
      const json = await res.json();
      setCustomers(json?.data ?? []);
      setTotal(json?.total ?? 0);
    } catch {
      // Deja la lista como estaba.
    }
  }

  async function refetch() {
    await load(page, search);
  }

  // Posibles duplicados (C8): una cotización o cuenta nueva con el teléfono o correo de una ficha existente crea su
  // propia ficha con aviso, en vez de fundirse sola. Aquí el dueño decide: unir (todo pasa a la ficha existente) o no.
  const duplicates = customers.filter((c) => c.possibleDuplicateOfId);
  const [dupBusyId, setDupBusyId] = useState<string | null>(null);

  async function resolveDuplicate(c: CustomerRow, action: 'merge' | 'dismiss') {
    if (action === 'merge' && !window.confirm(getText(
      `¿Unir "${c.name}" con "${c.possibleDuplicateOfName ?? ''}"? Sus pedidos, cotizaciones, citas y facturas pasan a "${c.possibleDuplicateOfName ?? ''}" y esta ficha se elimina.`,
      `Merge "${c.name}" into "${c.possibleDuplicateOfName ?? ''}"? Its orders, quotes, appointments and invoices move to "${c.possibleDuplicateOfName ?? ''}" and this record is removed.`,
    ))) return;
    setDupBusyId(c.id);
    try {
      const res = action === 'merge'
        ? await fetch(`/api/space/${slug}/customers/${c.id}/merge`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ targetId: c.possibleDuplicateOfId }),
          })
        : await fetch(`/api/space/${slug}/customers/${c.id}/not-duplicate`, { method: 'POST' });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        toast.error(data?.error?.message ?? getText('No se pudo guardar. Intenta de nuevo.', "Couldn't save. Try again."));
        return;
      }
      toast.success(action === 'merge'
        ? getText(`Listo: todo quedó en "${c.possibleDuplicateOfName ?? ''}".`, `Done: everything is now under "${c.possibleDuplicateOfName ?? ''}".`)
        : getText('Listo: quedan como dos clientes distintos.', 'Done: they stay as two different customers.'));
      await refetch();
    } finally {
      setDupBusyId(null);
    }
  }

  useEffect(() => {
    if (firstLoad.current) {
      firstLoad.current = false;
      return;
    }
    const t = setTimeout(() => load(page, search), 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, search]);

  async function handleAdd() {
    if (!name.trim() || saving) return;
    if (phone && !isValidPhone(phone)) {
      toast.error(getText('El teléfono no es válido: escribe 10 dígitos o déjalo vacío.', 'Invalid phone: enter 10 digits or leave it empty.'));
      return;
    }
    if (requireContact && !validEmail(email)) {
      toast.error(getText('Escribe un correo válido: el cliente lo necesita para entrar a su cuenta.', 'Enter a valid email: the customer needs it to sign in to their account.'));
      return;
    }
    if (requireContact && !address.trim()) {
      toast.error(getText('La dirección es obligatoria: sin ella no se puede armar la ruta.', 'Address is required: without it the route cannot be planned.'));
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(`/api/space/${slug}/customers`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          phone: phone ? normalizePhone(phone) : null,
          email: email.trim() || null,
          rnc: rnc.trim() || null,
          address: address.trim() || null,
          status: 'Active',
        }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        throw new Error(data?.error?.message || 'add failed');
      }
      setName('');
      setPhone('');
      setEmail('');
      setRnc('');
      setAddress('');
      setShowForm(false);
      toast.success(getText('Cliente agregado.', 'Customer added.'));
      await refetch();
    } catch (e) {
      const message = e instanceof Error && e.message !== 'add failed' ? e.message : undefined;
      toast.error(message || getText('No se pudo agregar. Intenta de nuevo.', "Couldn't add it. Try again."));
    } finally {
      setSaving(false);
    }
  }

  async function openHistory(customer: CustomerRow) {
    setSelected(customer);
    setHistory(null);
    setLoadingHistory(true);
    try {
      const res = await fetch(`/api/space/${slug}/customers/${customer.id}/history`, { cache: 'no-store' });
      if (res.ok) setHistory(await res.json());
    } catch {
      // El modal muestra "sin historial" si history queda null.
    } finally {
      setLoadingHistory(false);
    }
  }

  function startEdit(c: CustomerRow) {
    setEditForm({
      name: c.name,
      phone: c.phone ?? '',
      email: c.email ?? '',
      rnc: c.rnc ?? '',
      address: c.address ?? '',
      notes: c.notes ?? '',
    });
  }

  async function saveEdit() {
    if (!selected || !editForm || editSaving) return;
    if (!editForm.name.trim()) {
      toast.error(getText('El nombre es obligatorio.', 'Name is required.'));
      return;
    }
    if (editForm.phone && !isValidPhone(editForm.phone)) {
      toast.error(getText('El teléfono no es válido: escribe 10 dígitos o déjalo vacío.', 'Invalid phone: enter 10 digits or leave it empty.'));
      return;
    }
    if (editForm.email.trim() && !validEmail(editForm.email)) {
      toast.error(getText('El correo no es válido.', 'Invalid email.'));
      return;
    }
    setEditSaving(true);
    try {
      const body = {
        name: editForm.name.trim(),
        phone: editForm.phone ? normalizePhone(editForm.phone) : null,
        email: editForm.email.trim().toLowerCase() || null,
        notes: editForm.notes.trim() || null,
        // "" vacía el campo en el API; null lo dejaría como está.
        rnc: editForm.rnc.trim(),
        address: editForm.address.trim(),
        status: selected.status,
      };
      const res = await fetch(`/api/space/${slug}/customers/${selected.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (!res.ok) throw new Error('save failed');
      setSelected({ ...selected, name: body.name, phone: body.phone, email: body.email, notes: body.notes, rnc: body.rnc || null, address: body.address || null });
      setEditForm(null);
      toast.success(getText('Cliente actualizado.', 'Customer updated.'));
      await refetch();
    } catch {
      toast.error(getText('No se pudo guardar. Intenta de nuevo.', "Couldn't save. Try again."));
    } finally {
      setEditSaving(false);
    }
  }

  async function toggleActive(customer: CustomerRow) {
    const next = customer.status === 'Active' ? 'Inactive' : 'Active';
    try {
      const res = await fetch(`/api/space/${slug}/customers/${customer.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: customer.name, email: customer.email, phone: customer.phone, notes: customer.notes, status: next }),
      });
      if (!res.ok) throw new Error('toggle failed');
      setSelected({ ...customer, status: next });
      toast.success(next === 'Inactive' ? getText('Cliente desactivado.', 'Customer deactivated.') : getText('Cliente activado.', 'Customer activated.'));
      await refetch();
    } catch {
      toast.error(getText('No se pudo actualizar. Intenta de nuevo.', "Couldn't update it. Try again."));
    }
  }

  async function hardDeleteCustomer(customer: CustomerRow) {
    try {
      const res = await fetch(`/api/space/${slug}/ops/customers/${customer.id}`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirm: true }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        throw new Error(data?.error?.message || 'delete failed');
      }
      toast.success(getText('Cliente borrado permanentemente.', 'Customer permanently deleted.'));
      setSelected(null);
      setHistory(null);
      await refetch();
    } catch (e) {
      const message = e instanceof Error && e.message !== 'delete failed' ? e.message : undefined;
      toast.error(message || getText('No se pudo borrar. Intenta de nuevo.', "Couldn't delete it. Try again."));
    }
  }

  const st = (v: string) => (language === 'es' ? STATUS_ES[v] ?? v : v);
  // Fechas sin hora (citas, reservas) se leen con el calendario local: `new Date('2026-10-02')` es UTC
  // y en América se mostraría el día anterior.
  const dateFmt = (d: string) => {
    const dateOnly = /^\d{4}-\d{2}-\d{2}(T00:00:00(\.0+)?Z?)?$/.test(d);
    const [y, m, day] = d.slice(0, 10).split('-').map(Number);
    return (dateOnly ? new Date(y, m - 1, day) : new Date(d)).toLocaleDateString(language === 'es' ? 'es-DO' : 'en-US', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 md:px-6 md:py-8">
      <Toast toasts={toast.toasts} onRemove={toast.remove} />

      <PageHeader
        title={getText('Clientes', 'Customers')}
        description={getText(
          'Historial acumulado de citas, facturas, reservas y visitas — sin importar por dónde entraron.',
          'Accumulated history of appointments, invoices, reservations, and visits — no matter which module they came through.',
        )}
        primaryAction={
          <Button icon={Plus} onClick={() => setShowForm(true)}>
            {getText('Cliente', 'Customer')}
          </Button>
        }
        actions={
          <>
            <Button variant="secondary" icon={Upload} onClick={() => setShowImport(true)}>
              {getText('Importar', 'Import')}
            </Button>
            <Button variant="secondary" icon={ChartColumn} onClick={() => setShowReport(true)}>
              {getText('Reporte', 'Report')}
            </Button>
          </>
        }
      />
      <ModuleIntro
        id="clientes"
        className="mb-4"
        summary={getText(
          'La ficha de cada cliente con todo su historial: citas, facturas, pedidos, reservas, fila y propuestas.',
          'Each customer’s record with their full history: appointments, invoices, orders, reservations, queue and proposals.',
        )}
        steps={[
          getText('Los clientes se agregan solos al reservar o entrar a la fila; también con + Cliente o Importar.', 'Customers are added on their own when they book or join the queue; also with + Customer or Import.'),
          getText('Toca un cliente para abrir su ficha e historial; ahí está Editar cliente.', 'Tap a customer to open their record and history; Edit customer is there.'),
          getText('Si sale un posible duplicado, toca Unir con… para juntarlos, o No es la misma.', 'If a possible duplicate shows up, tap Merge into… to join them, or Not the same.'),
          getText('Toca Reporte para ver las ventas por cliente.', 'Tap Report to see sales by customer.'),
        ]}
      />
      <Modal isOpen={showImport} onClose={() => setShowImport(false)} title={getText('Importar clientes', 'Import customers')} size="xl">
        <div className="overflow-y-auto p-4">
          <ImportTab slug={slug} onImported={refetch} />
        </div>
      </Modal>
      <SalesReport slug={slug} open={showReport} onClose={() => setShowReport(false)} getText={getText} currency={currency} />

      <input
        type="text"
        value={search}
        onChange={(e) => { setSearch(e.target.value); setPage(1); }}
        placeholder={getText('Buscar por nombre, teléfono o email...', 'Search by name, phone, or email...')}
        className="mb-4 w-full rounded-lg border border-gray-200 px-4 py-2.5 text-sm focus:border-brand-primary focus:outline-none dark:border-neutral-700 dark:bg-neutral-900 dark:text-white"
      />

      {duplicates.length > 0 && (
        <div className="mb-4 rounded-xl border border-amber-300 bg-amber-50 p-4 dark:border-amber-500/40 dark:bg-amber-500/10">
          <p className="text-sm font-semibold text-amber-900 dark:text-amber-200">
            {duplicates.length === 1
              ? getText('1 cliente podría estar repetido', '1 customer might be a duplicate')
              : getText(`${duplicates.length} clientes podrían estar repetidos`, `${duplicates.length} customers might be duplicates`)}
          </p>
          <p className="mt-0.5 text-xs text-amber-800 dark:text-amber-300">
            {getText(
              'Llegaron con el teléfono o el correo de otra ficha. Únelas si son la misma persona o empresa.',
              'They came in with the phone or email of another record. Merge them if they are the same person or business.',
            )}
          </p>
          <ul className="mt-3 space-y-2">
            {duplicates.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center gap-2 rounded-lg bg-white px-3 py-2 text-sm dark:bg-neutral-900">
                <span className="mr-auto min-w-0">
                  <span className="font-medium text-gray-900 dark:text-white">{c.name}</span>
                  <span className="text-gray-500 dark:text-neutral-400">
                    {' · '}{getText('posible duplicado de', 'possible duplicate of')} <strong>{c.possibleDuplicateOfName ?? getText('otra ficha', 'another record')}</strong>
                  </span>
                </span>
                <button
                  type="button"
                  disabled={dupBusyId === c.id}
                  onClick={() => resolveDuplicate(c, 'merge')}
                  className={buttonClasses('primary', 'sm')}
                >
                  {getText(`Unir con ${c.possibleDuplicateOfName ?? 'la ficha'}`, `Merge into ${c.possibleDuplicateOfName ?? 'the record'}`)}
                </button>
                <button
                  type="button"
                  disabled={dupBusyId === c.id}
                  onClick={() => resolveDuplicate(c, 'dismiss')}
                  className={buttonClasses('secondary', 'sm')}
                >
                  {getText('No es la misma', 'Not the same')}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-gray-300 bg-gray-50 px-6 py-12 text-center dark:border-neutral-700 dark:bg-neutral-900/50">
          <p className="text-sm text-gray-500 dark:text-neutral-400">
            {total === 0 && !search.trim()
              ? getText(
                  'Todavía no hay clientes. Se agregan solos cuando alguien reserva, entra a la fila, o crea uno manualmente.',
                  "No customers yet. They're added automatically when someone books, joins the queue, or you add one manually.",
                )
              : getText('Sin resultados para esa búsqueda.', 'No results for that search.')}
          </p>
        </div>
      ) : (
        <>
          {/* Mobile: tarjetas apiladas — la tabla de abajo se esconde por completo en vez de
              recortar columnas, así el contacto y la última visita no desaparecen de la vista
              principal (mismo criterio que la conversión tabla→tarjetas de /ops/negocios). */}
          <div className="space-y-2 sm:hidden">
            {filtered.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => openHistory(c)}
                className="flex w-full min-h-11 flex-col gap-1 rounded-xl border border-gray-200 bg-white px-4 py-3 text-left transition hover:bg-gray-50 dark:border-neutral-800 dark:bg-neutral-900 dark:hover:bg-neutral-800/50"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="font-medium text-gray-900 dark:text-white">{c.name}</p>
                  <span className="shrink-0 text-sm font-medium text-gray-900 dark:text-white">
                    {c.totalVisits} {c.totalVisits === 1 ? getText('visita', 'visit') : getText('visitas', 'visits')}
                  </span>
                </div>
                <p className="text-xs text-gray-500 dark:text-neutral-400">
                  {[c.phone || c.email, c.lastVisit ? dateFmt(c.lastVisit) : null].filter(Boolean).join(' · ') || '—'}
                </p>
                {c.status === 'Inactive' && (
                  <span className="text-xs text-gray-400 dark:text-neutral-500">{getText('Inactivo', 'Inactive')}</span>
                )}
                {requireContact && !c.address && (
                  <span className="text-xs font-medium text-amber-600 dark:text-amber-400">{getText('Falta dirección', 'Missing address')}</span>
                )}
              </button>
            ))}
          </div>

          {/* Desktop/tablet: tabla completa */}
          <div className="hidden overflow-hidden rounded-xl border border-gray-200 dark:border-neutral-800 sm:block">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 dark:bg-neutral-900">
                <tr className="text-left text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-neutral-400">
                  <th className="px-4 py-3">{getText('Nombre', 'Name')}</th>
                  <th className="px-4 py-3">{getText('Contacto', 'Contact')}</th>
                  <th className="px-4 py-3 text-right">{getText('Visitas', 'Visits')}</th>
                  <th className="px-4 py-3">{getText('Última visita', 'Last visit')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-neutral-800">
                {filtered.map((c) => (
                  <tr
                    key={c.id}
                    onClick={() => openHistory(c)}
                    className="cursor-pointer transition hover:bg-gray-50 dark:hover:bg-neutral-800/50"
                  >
                    <td className="px-4 py-3">
                      <p className="font-medium text-gray-900 dark:text-white">{c.name}</p>
                      {c.status === 'Inactive' && (
                        <span className="text-xs text-gray-400 dark:text-neutral-500">{getText('Inactivo', 'Inactive')}</span>
                      )}
                      {requireContact && !c.address && (
                        <span className="text-xs font-medium text-amber-600 dark:text-amber-400">{getText('Falta dirección', 'Missing address')}</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-gray-500 dark:text-neutral-400">
                      {c.phone || c.email || '—'}
                    </td>
                    <td className="px-4 py-3 text-right font-medium text-gray-900 dark:text-white">{c.totalVisits}</td>
                    <td className="px-4 py-3 text-gray-500 dark:text-neutral-400">
                      {c.lastVisit ? dateFmt(c.lastVisit) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {total > PAGE_SIZE && (
        <Pagination currentPage={page} totalPages={totalPages} onPageChange={setPage} totalItems={total} itemsPerPage={PAGE_SIZE} />
      )}

      {/* Nuevo cliente */}
      <Modal isOpen={showForm} onClose={() => setShowForm(false)} title={getText('Nuevo cliente', 'New customer')} size="sm">
        <div className="space-y-3 px-6 py-4">
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={getText('Nombre', 'Name')}
            className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm focus:border-brand-primary focus:outline-none dark:border-neutral-700 dark:bg-neutral-900 dark:text-white"
          />
          <input
            {...PHONE_INPUT_PROPS}
            value={phone}
            onChange={(e) => setPhone(formatPhoneInput(e.target.value))}
            placeholder={getText('Teléfono', 'Phone')}
            className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm focus:border-brand-primary focus:outline-none dark:border-neutral-700 dark:bg-neutral-900 dark:text-white"
          />
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder={requireContact ? getText('Correo * (para su cuenta)', 'Email * (for their account)') : getText('Email (opcional)', 'Email (optional)')}
            className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm focus:border-brand-primary focus:outline-none dark:border-neutral-700 dark:bg-neutral-900 dark:text-white"
          />
          <input
            type="text"
            value={rnc}
            onChange={(e) => setRnc(e.target.value)}
            placeholder={getText('Cédula o RNC (opcional)', 'ID or tax ID (optional)')}
            className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm focus:border-brand-primary focus:outline-none dark:border-neutral-700 dark:bg-neutral-900 dark:text-white"
          />
          <input
            type="text"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder={requireContact ? getText('Dirección * (calle, sector, ciudad)', 'Address * (street, area, city)') : getText('Dirección (opcional)', 'Address (optional)')}
            className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm focus:border-brand-primary focus:outline-none dark:border-neutral-700 dark:bg-neutral-900 dark:text-white"
          />
          <button
            type="button"
            onClick={handleAdd}
            disabled={!name.trim() || saving || (requireContact && (!email.trim() || !address.trim()))}
            className={buttonClasses('primary', 'md', 'w-full')}
          >
            {saving ? getText('Guardando...', 'Saving...') : getText('Agregar', 'Add')}
          </button>
        </div>
      </Modal>

      {/* Editar cliente */}
      <Modal isOpen={!!editForm} onClose={() => setEditForm(null)} title={getText('Editar cliente', 'Edit customer')} size="sm">
        {editForm && (
          <div className="space-y-3 px-6 py-4">
            {([
              ['name', getText('Nombre', 'Name'), 'text'],
              ['phone', getText('Teléfono', 'Phone'), 'tel'],
              ['email', getText('Correo', 'Email'), 'email'],
              ['rnc', getText('Cédula o RNC', 'ID or tax ID'), 'text'],
              ['address', getText('Dirección (calle, sector, ciudad)', 'Address (street, area, city)'), 'text'],
            ] as const).map(([key, label, type]) => (
              <label key={key} className="block text-xs text-gray-500 dark:text-neutral-400">
                {label}
                <input
                  type={type}
                  value={editForm[key]}
                  onChange={(e) => setEditForm({ ...editForm, [key]: key === 'phone' ? formatPhoneInput(e.target.value) : e.target.value })}
                  className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2 text-sm text-gray-900 focus:border-brand-primary focus:outline-none dark:border-neutral-700 dark:bg-neutral-900 dark:text-white"
                />
              </label>
            ))}
            <label className="block text-xs text-gray-500 dark:text-neutral-400">
              {getText('Notas', 'Notes')}
              <textarea
                rows={3}
                value={editForm.notes}
                onChange={(e) => setEditForm({ ...editForm, notes: e.target.value })}
                className="mt-1 w-full rounded-lg border border-gray-200 px-3 py-2 text-sm text-gray-900 focus:border-brand-primary focus:outline-none dark:border-neutral-700 dark:bg-neutral-900 dark:text-white"
              />
            </label>
            <button
              type="button"
              onClick={saveEdit}
              disabled={editSaving || !editForm.name.trim()}
              className={buttonClasses('primary', 'md', 'w-full')}
            >
              {editSaving ? getText('Guardando...', 'Saving...') : getText('Guardar cambios', 'Save changes')}
            </button>
          </div>
        )}
      </Modal>

      {/* Ficha del cliente */}
      <Modal isOpen={!!selected} onClose={() => setSelected(null)} title={selected?.name ?? ''} size="lg">
        {selected && (
          <div className="max-h-[70vh] overflow-y-auto px-6 py-4">
            <div className="mb-4 flex flex-wrap gap-4 text-sm text-gray-600 dark:text-neutral-400">
              {selected.phone && (
                <a href={`tel:${selected.phone}`} className="inline-flex items-center gap-1.5 hover:text-brand-primary">
                  <Phone className="h-4 w-4 flex-shrink-0" strokeWidth={1.75} aria-hidden="true" />
                  {selected.phone}
                </a>
              )}
              {selected.email && (
                <a href={`mailto:${selected.email}`} className="inline-flex items-center gap-1.5 break-all hover:text-brand-primary">
                  <Mail className="h-4 w-4 flex-shrink-0" strokeWidth={1.75} aria-hidden="true" />
                  {selected.email}
                </a>
              )}
              {selected.address ? (
                <span className="inline-flex items-center gap-1.5"><MapPin className="h-4 w-4 flex-shrink-0" strokeWidth={1.75} aria-hidden="true" />{selected.address}</span>
              ) : requireContact ? (
                <span className="inline-flex items-center gap-1.5 font-medium text-amber-600 dark:text-amber-400"><MapPin className="h-4 w-4 flex-shrink-0" strokeWidth={1.75} aria-hidden="true" />{getText('Sin dirección', 'No address')}</span>
              ) : null}
              {selected.rnc && (
                <span>
                  {getText('RNC/Cédula', 'Tax ID')}: <strong className="text-gray-900 dark:text-white">{selected.rnc}</strong>
                </span>
              )}
              {selected.phone && selected.phone.replace(/\D/g, '').length >= 7 && (
                <a
                  href={`https://wa.me/${(() => {
                    const d = selected.phone!.replace(/\D/g, '');
                    return d.length === 10 ? `1${d}` : d;
                  })()}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 hover:text-brand-primary"
                >
                  <MessageCircle className="h-4 w-4 flex-shrink-0" strokeWidth={1.75} aria-hidden="true" />
                  WhatsApp
                </a>
              )}
              <span>
                {getText('Total de visitas', 'Total visits')}: <strong className="text-gray-900 dark:text-white">{selected.totalVisits}</strong>
              </span>
            </div>

            {selected.notes && (
              <p className="mb-4 whitespace-pre-wrap break-words rounded-lg bg-gray-50 px-3 py-2 text-sm text-gray-600 dark:bg-neutral-800/60 dark:text-neutral-300">
                {selected.notes}
              </p>
            )}

            <div className="mb-4 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => startEdit(selected)}
                className={buttonClasses('primary', 'sm')}
              >
                {getText('Editar cliente', 'Edit customer')}
              </button>
              <button
                type="button"
                onClick={() => toggleActive(selected)}
                className={buttonClasses('secondary', 'sm')}
              >
                {selected.status === 'Active' ? getText('Desactivar cliente', 'Deactivate customer') : getText('Activar cliente', 'Activate customer')}
              </button>
            </div>

            <CustomerInsights slug={slug} customerId={selected.id} customerName={selected.name} getText={getText} language={language} currency={currency} />

            {loadingHistory && (
              <p className="py-8 text-center text-sm text-gray-400">{getText('Cargando historial...', 'Loading history...')}</p>
            )}

            {!loadingHistory && history && (
              <div className="space-y-5">
                {[history.orders ?? [], history.appointments, history.invoices, history.reservations, history.queueVisits, history.proposals].every((l) => l.length === 0) && (
                  <p className="py-6 text-center text-sm text-gray-400 dark:text-neutral-500">
                    {getText('Este cliente todavía no tiene historial.', 'This customer has no history yet.')}
                  </p>
                )}
                {(history.orders?.length ?? 0) > 0 && (
                  <p className="text-sm text-gray-600 dark:text-neutral-400">
                    {getText('Pedidos', 'Orders')}: <strong className="text-gray-900 dark:text-white">{history.orders!.length}</strong>
                    {' · '}
                    {getText('Gastado', 'Spent')}:{' '}
                    <strong className="text-gray-900 dark:text-white">
                      {sym}{history.orders!
                        .filter((o) => (o.status === 'Paid' || o.status === 'Preparing' || o.status === 'Ready' || o.status === 'Fulfilled')
                          // Pago en el local: solo cuenta como gastado cuando ya se cobró.
                          && !((o.paymentMethod === 'PayAtPickup' || o.paymentMethod === 'PayAtTable') && !o.collectedAt))
                        .reduce((sum, o) => sum + o.total, 0)
                        .toFixed(2)}
                    </strong>
                  </p>
                )}
                <HistorySection
                  title={getText('Pedidos', 'Orders')}
                  empty={getText('Sin pedidos.', 'No orders.')}
                  items={history.orders ?? []}
                  render={(o) =>
                    `${dateFmt(o.createdAt)} — ${sym}${o.total.toFixed(2)}${o.tableNumber ? ` · ${getText('Mesa', 'Table')} ${o.tableNumber}` : ''} · ${st(o.status)}`
                  }
                />
                <HistorySection
                  title={getText('Citas', 'Appointments')}
                  empty={getText('Sin citas.', 'No appointments.')}
                  items={history.appointments}
                  render={(a) => `${dateFmt(a.date)} · ${a.time} — ${a.serviceName ?? ''}${a.staffName ? ` (${a.staffName})` : ''} · ${st(a.status)}`}
                />
                <HistorySection
                  title={getText('Facturas', 'Invoices')}
                  empty={getText('Sin facturas.', 'No invoices.')}
                  items={history.invoices}
                  render={(i) => `${i.invoiceNumber} — ${sym}${i.total.toFixed(2)} · ${st(i.status)}`}
                />
                <HistorySection
                  title={getText('Reservas', 'Reservations')}
                  empty={getText('Sin reservas.', 'No reservations.')}
                  items={history.reservations}
                  render={(r) => `${dateFmt(r.date)} · ${r.time} — ${r.partySize} ${getText('personas', 'guests')} · ${st(r.status)}`}
                />
                <HistorySection
                  title={getText('Fila de espera', 'Waiting queue')}
                  empty={getText('Sin visitas a la fila.', 'No queue visits.')}
                  items={history.queueVisits}
                  render={(q) => `${dateFmt(q.createdAt)} — ${language === 'es' ? CHANNEL_ES[q.channel] ?? q.channel : q.channel} · ${st(q.status)}`}
                />
                <HistorySection
                  title={getText('Propuestas', 'Proposals')}
                  empty={getText('Sin propuestas.', 'No proposals.')}
                  items={history.proposals}
                  render={(p) => `${p.title} — ${p.currency} ${p.amount.toFixed(2)} · ${st(p.status)}`}
                />
              </div>
            )}

            {!loadingHistory && !history && (
              <p className="py-8 text-center text-sm text-gray-400">{getText('No se pudo cargar el historial.', "Couldn't load the history.")}</p>
            )}

            <CustomerSitesPanel slug={slug} customerId={selected.id} />
            <CustomerRequirementsPanel slug={slug} customerId={selected.id} />

            {canHardDelete && (
              <DangerZoneDelete
                title={getText('Zona de peligro', 'Danger zone')}
                description={(() => {
                  const n = (l?: unknown[]) => l?.length ?? 0;
                  const parts: [number, string, string][] = history ? [
                    [n(history.appointments), 'cita(s)', 'appointment(s)'],
                    [n(history.reservations), 'reserva(s) de mesa', 'table reservation(s)'],
                    [n(history.invoices), 'factura(s) con sus líneas', 'invoice(s) with their lines'],
                    [n(history.proposals), 'propuesta(s)', 'proposal(s)'],
                    [n(history.queueVisits), 'visita(s) a la fila', 'queue visit(s)'],
                  ] : [];
                  const lost = parts.filter(([c]) => c > 0).map(([c, es, en]) => `${c} ${getText(es, en)}`);
                  const orders = n(history?.orders);
                  const contact = [selected.phone, selected.email].filter(Boolean).join(' · ');
                  return getText(
                    `Se borrará para siempre el cliente "${selected.name.trim()}"${contact ? ` (${contact})` : ''} junto con: ${lost.length ? lost.join(', ') : 'nada más (no tiene historial)'}. ${orders > 0 ? `Sus ${orders} pedido(s) NO se borran: quedan en Pedidos pero sin cliente enlazado. ` : ''}Se pierden también sus notas y su historial de visitas. No se puede deshacer — solo para limpiar datos de prueba, nunca un cliente real.`,
                    `This permanently deletes customer "${selected.name.trim()}"${contact ? ` (${contact})` : ''} together with: ${lost.length ? lost.join(', ') : 'nothing else (no history)'}. ${orders > 0 ? `Their ${orders} order(s) are NOT deleted: they stay in Orders, unlinked from the customer. ` : ''}Notes and visit history are lost too. This cannot be undone — only for test data, never a real customer.`,
                  );
                })()}
                confirmWith={selected.name}
                confirmPlaceholder={getText(`Escribe "${selected.name.trim()}" para confirmar`, `Type "${selected.name.trim()}" to confirm`)}
                buttonLabel={getText('Borrar cliente permanentemente', 'Permanently delete customer')}
                busyLabel={getText('Borrando…', 'Deleting…')}
                onConfirm={() => hardDeleteCustomer(selected)}
              />
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}

function HistorySection<T extends { id: string }>({
  title,
  items,
  render,
}: {
  title: string;
  empty?: string;
  items: T[];
  render: (item: T) => string;
}) {
  // Una sección sin datos no aporta: se oculta (el aviso "sin historial" lo da la ficha si TODAS están vacías).
  if (items.length === 0) return null;
  return (
    <div>
      <h3 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-gray-400 dark:text-neutral-500">{title}</h3>
      {items.length === 0 ? null : (
        <ul className="space-y-1">
          {items.map((item) => (
            <li key={item.id} className="text-sm text-gray-700 dark:text-neutral-300">
              {render(item)}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
