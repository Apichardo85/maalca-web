'use client';

import { formatPhoneInput, isValidPhone, normalizePhone, PHONE_INPUT_PROPS } from '@/lib/phone';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useSimpleLanguage } from '@/hooks/useSimpleLanguage';
import { ModuleIntro } from '@/components/space/ModuleIntro';
import { useToast } from '@/hooks/useToast';
import { Toast } from '@/components/ui/Toast';
import { buildInvoiceLink } from '@/lib/invoice-link';
import { DangerZoneDelete } from '@/components/space/DangerZoneDelete';

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:8080';

export interface TimeBlock {
  id: string;
  staffId?: string | null;
  date: string;
  startTime: string;
  endTime: string;
  reason?: string | null;
}

export interface Appointment {
  id: string;
  date: string;
  time: string;
  status: string;
  notes?: string | null;
  customer?: { id: string; name: string; phone?: string | null } | null;
  service?: { id: string; name: string; durationMinutes: number; price?: number } | null;
  assignedTo?: { id: string; name: string } | null;
  isVirtual?: boolean;
}

export interface ServiceOption {
  id: string;
  name: string;
  durationMinutes: number;
}

export interface PersonalOption {
  id: string;
  name: string;
  role: string;
  isActive: boolean;
}

interface HorarioDay {
  dia: string;
  abre: string;
  cierra: string;
  cerrado: boolean;
}

interface Props {
  slug: string;
  canManage: boolean;
  initialAppointments: Appointment[];
  services: ServiceOption[];
  personal: PersonalOption[];
  /** Horario configurado en Identidad — sin esto, cae a 9am–6pm todos los días. */
  horario?: HorarioDay[] | null;
  // Solo true en modo soporte de plataforma (ver isImpersonation en layout.tsx) — el gate real
  // vive en el backend, esto solo decide si se muestra el botón de borrar.
  canHardDelete?: boolean;
  /** Link de la sala virtual del negocio (Ajustes → Reuniones virtuales). */
  zoomLink?: string | null;
}

const STATUS_OPTIONS = ['Scheduled', 'Confirmed', 'InProgress', 'Completed', 'Cancelled', 'NoShow'];

const STATUS_LABELS: Record<string, { es: string; en: string }> = {
  Scheduled: { es: 'Agendada', en: 'Scheduled' },
  Confirmed: { es: 'Confirmada', en: 'Confirmed' },
  InProgress: { es: 'En curso', en: 'In progress' },
  Completed: { es: 'Completada', en: 'Completed' },
  Cancelled: { es: 'Cancelada', en: 'Cancelled' },
  NoShow: { es: 'No se presentó', en: 'No-show' },
};

const STATUS_STYLES: Record<string, string> = {
  Scheduled: 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400',
  Confirmed: 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400',
  InProgress: 'bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400',
  Completed: 'bg-gray-100 text-gray-600 dark:bg-neutral-800 dark:text-neutral-300',
  Cancelled: 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400',
  NoShow: 'bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-400',
};

// getDay() indexa 0=domingo..6=sábado; Horario.dia usa claves en minúscula en inglés.
const WEEKDAY_KEYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const DEFAULT_HOURS = { abre: '09:00', cierra: '18:00' };

/** Slots de 30 en 30 min entre abre y cierra, excluyendo los ya pasados si es hoy. */
function generateTimeSlots(abre: string, cierra: string, isToday: boolean): string[] {
  const [openH, openM] = abre.split(':').map(Number);
  const [closeH, closeM] = cierra.split(':').map(Number);
  if ([openH, openM, closeH, closeM].some((n) => Number.isNaN(n))) return [];
  const now = new Date();
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const slots: string[] = [];
  for (let mins = openH * 60 + openM; mins < closeH * 60 + closeM; mins += 30) {
    if (isToday && mins <= nowMinutes + 15) continue;
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    slots.push(`${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`);
  }
  return slots;
}

// YYYY-MM-DD en calendario local (toISOString() da el día UTC, que de noche en América ya es mañana).
function localDateStr(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

type DateFilter = 'today' | 'tomorrow' | 'week' | 'all';

function nextDays(count: number): { dateStr: string; date: Date }[] {
  const out: { dateStr: string; date: Date }[] = [];
  for (let i = 0; i < count; i++) {
    const d = new Date();
    d.setDate(d.getDate() + i);
    out.push({ dateStr: localDateStr(d), date: d });
  }
  return out;
}

// El backend guarda la fecha de la cita como "YYYY-MM-DDT00:00:00Z" (medianoche UTC). Pasar eso
// por `new Date(...).toLocaleDateString()` la interpreta en el huso horario del navegador, y
// para cualquiera detrás de UTC (América) medianoche UTC cae en el día anterior — una cita del
// jueves se mostraba como miércoles. Parseamos solo el año/mes/día y construimos una fecha local
// con esos componentes, sin pasar por la conversión de huso horario.
function formatApptDate(dateStr: string, locale: string): string {
  const [y, m, d] = dateStr.slice(0, 10).split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(locale, { weekday: 'short', day: 'numeric', month: 'short' });
}

export function AgendaContent({ slug, canManage, initialAppointments, services, personal, horario, canHardDelete, zoomLink }: Props) {
  const { language } = useSimpleLanguage();
  const getText = (es: string, en: string) => (language === 'es' ? es : en);
  const toast = useToast();

  const [appointments, setAppointments] = useState(initialAppointments);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [serviceId, setServiceId] = useState(services[0]?.id ?? '');
  const [assignedToId, setAssignedToId] = useState('');
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);
  const [dateFilter, setDateFilter] = useState<DateFilter>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [query, setQuery] = useState('');

  async function hardDeleteAppointment(appointmentId: string) {
    try {
      const res = await fetch(`/api/space/${slug}/ops/appointments/${appointmentId}`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirm: true }),
      });
      if (!res.ok && res.status !== 204) throw new Error('delete failed');
      setAppointments((prev) => prev.filter((a) => a.id !== appointmentId));
      setDeleteTargetId(null);
      toast.success(getText('Cita eliminada.', 'Appointment deleted.'));
    } catch {
      // El botón se queda visible — el admin puede reintentar.
      toast.error(getText('No se pudo eliminar la cita. Intenta de nuevo.', "Couldn't delete the appointment. Try again."));
    }
  }

  // Task #189 (reusado acá) — horas ya ocupadas para la fecha elegida, por staffId. El dashboard
  // usaba el mismo endpoint público que ya filtra citas Y bloqueos manuales (task #192), así el
  // mostrador no agenda por error encima de un almuerzo/ausencia que el negocio marcó.
  const [busyByStaff, setBusyByStaff] = useState<Record<string, string[]>>({});

  // Task #192 — bloqueos manuales de horario.
  const [timeBlocks, setTimeBlocks] = useState<TimeBlock[]>([]);
  const [blockDate, setBlockDate] = useState('');
  const [blockStart, setBlockStart] = useState('');
  const [blockEnd, setBlockEnd] = useState('');
  const [blockStaffId, setBlockStaffId] = useState('');
  const [blockReason, setBlockReason] = useState('');
  const [savingBlock, setSavingBlock] = useState(false);

  useEffect(() => {
    if (!canManage) return;
    fetch(`/api/space/${slug}/time-blocks`, { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => setTimeBlocks(Array.isArray(data) ? data : []))
      .catch(() => setTimeBlocks([]));
  }, [slug, canManage]);

  useEffect(() => {
    if (!date) {
      setBusyByStaff({});
      return;
    }
    let cancelled = false;
    fetch(`${API_BASE}/api/public/affiliates/${slug}/busy-times?date=${date}`, { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled) setBusyByStaff(data?.busyByStaff ?? {});
      })
      .catch(() => {
        if (!cancelled) setBusyByStaff({});
      });
    return () => {
      cancelled = true;
    };
  }, [slug, date]);

  async function createTimeBlock() {
    if (!blockDate || !blockStart || !blockEnd) return;
    setSavingBlock(true);
    setError(null);
    try {
      const res = await fetch(`/api/space/${slug}/time-blocks`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          date: blockDate,
          startTime: blockStart,
          endTime: blockEnd,
          staffId: blockStaffId || null,
          reason: blockReason.trim() || null,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error?.message ?? getText('No pudimos crear el bloqueo.', "We couldn't create the block."));
      setTimeBlocks((prev) => [...prev, data].sort((a, b) => (a.date + a.startTime).localeCompare(b.date + b.startTime)));
      toast.success(getText('Horario bloqueado.', 'Time blocked.'));
      setBlockDate('');
      setBlockStart('');
      setBlockEnd('');
      setBlockStaffId('');
      setBlockReason('');
    } catch (e) {
      const msg = e instanceof Error ? e.message : getText('Algo salió mal.', 'Something went wrong.');
      setError(msg);
      toast.error(msg);
    } finally {
      setSavingBlock(false);
    }
  }

  async function removeTimeBlock(id: string) {
    const confirmed = window.confirm(
      getText('¿Quitar este bloqueo de horario?', 'Remove this time block?'),
    );
    if (!confirmed) return;
    setBusyId(id);
    try {
      const res = await fetch(`/api/space/${slug}/time-blocks/${id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error(getText('No se pudo quitar el bloqueo.', "Couldn't remove the block."));
      setTimeBlocks((prev) => prev.filter((b) => b.id !== id));
      toast.success(getText('Bloqueo eliminado.', 'Block removed.'));
    } catch (e) {
      const msg = e instanceof Error ? e.message : getText('Algo salió mal.', 'Something went wrong.');
      toast.error(msg);
    } finally {
      setBusyId(null);
    }
  }

  function hoursFor(dateObj: Date): { abre: string; cierra: string; cerrado: boolean } {
    const key = WEEKDAY_KEYS[dateObj.getDay()];
    const entry = horario?.find((h) => h.dia === key);
    if (!entry) return { ...DEFAULT_HOURS, cerrado: false };
    return entry;
  }

  // Atajos del bloqueo: escribir fecha + dos horas con el teclado táctil es lo más lento de esta
  // pantalla, y los dos bloqueos más comunes son el almuerzo y el día completo.
  function applyBlockPreset(kind: 'lunch' | 'day') {
    if (kind === 'lunch') {
      setBlockStart('12:00');
      setBlockEnd('13:00');
      return;
    }
    if (!blockDate) return;
    const h = hoursFor(new Date(`${blockDate}T00:00:00`));
    if (h.abre && h.cierra) {
      setBlockStart(h.abre);
      setBlockEnd(h.cierra);
    }
  }
  // "HH:mm" compara bien como string. Sin esto el botón se habilitaba con "hasta" antes que
  // "desde" y el error llegaba recién del servidor.
  const blockRangeInvalid = !!blockStart && !!blockEnd && blockEnd <= blockStart;

  const todayStr = localDateStr(new Date());
  const dayOptions = nextDays(14);
  const selectedDateObj = date ? new Date(`${date}T00:00:00`) : null;
  const selectedDayHours = selectedDateObj ? hoursFor(selectedDateObj) : null;
  const rawTimeSlots =
    selectedDateObj && selectedDayHours && !selectedDayHours.cerrado
      ? generateTimeSlots(selectedDayHours.abre, selectedDayHours.cierra, date === todayStr)
      : [];
  // Con un profesional elegido, oculta sus horas ocupadas (citas + bloqueos). Sin profesional
  // ("Sin asignar"), no hay nadie contra quién chequear — se muestran todas las horas del
  // negocio, igual que antes de task #192.
  const timeSlots = assignedToId
    ? rawTimeSlots.filter((slot) => !(busyByStaff[assignedToId] ?? []).includes(slot))
    : rawTimeSlots;

  async function createAppointment() {
    if (!customerName.trim() || !serviceId || !date || !time) return;
    if (customerPhone && !isValidPhone(customerPhone)) {
      setError(getText('El teléfono no es válido: escribe 10 dígitos o déjalo vacío.', 'Invalid phone: enter 10 digits or leave it empty.'));
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const customerRes = await fetch(`/api/space/${slug}/customers`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: customerName.trim(),
          phone: customerPhone ? normalizePhone(customerPhone) : null,
          email: customerEmail.trim() || null,
        }),
      });
      const customer = await customerRes.json().catch(() => null);
      if (!customerRes.ok) {
        throw new Error(customer?.error?.message ?? getText('No pudimos guardar el cliente.', "We couldn't save the customer."));
      }

      const apptRes = await fetch(`/api/space/${slug}/agenda`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerId: customer.id,
          serviceId,
          assignedToId: assignedToId || null,
          date,
          time,
          status: 'Scheduled',
          // Solo para el correo de confirmación (best-effort) — no son campos del backend.
          customerEmail: customerEmail.trim() || null,
          serviceName: services.find((s) => s.id === serviceId)?.name ?? null,
          staffName: personal.find((p) => p.id === assignedToId)?.name ?? null,
        }),
      });
      const appt = await apptRes.json().catch(() => null);
      if (!apptRes.ok) {
        throw new Error(appt?.error?.message ?? getText('No pudimos crear la cita.', "We couldn't create the appointment."));
      }
      // El POST del backend no incluye customer/service/assignedTo (solo los ids) — sin esto la
      // cita recién creada se veía como "Cliente · —" hasta refrescar la página, aunque el dato
      // en la base estuviera bien. Los completamos acá con lo que ya tenemos en el formulario en
      // vez de depender de un include() en el backend.
      const enrichedAppt: Appointment = {
        ...appt,
        customer: { id: customer.id, name: customer.name, phone: customer.phone ?? null },
        service: services.find((s) => s.id === serviceId) ?? appt.service ?? null,
        assignedTo: assignedToId ? personal.find((p) => p.id === assignedToId) ?? appt.assignedTo ?? null : null,
      };
      setAppointments((prev) => [...prev, enrichedAppt].sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time)));
      toast.success(getText('Cita creada.', 'Appointment created.'));
      setCustomerName('');
      setCustomerPhone('');
      setCustomerEmail('');
      setDate('');
      setTime('');
    } catch (e) {
      const msg = e instanceof Error ? e.message : getText('Algo salió mal.', 'Something went wrong.');
      setError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  }

  async function changeStatus(id: string, status: string) {
    setBusyId(id);
    setError(null);
    try {
      const res = await fetch(`/api/space/${slug}/agenda/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error?.message ?? getText('No se pudo actualizar.', "Couldn't update."));
      setAppointments((prev) => prev.map((a) => (a.id === id ? { ...a, status } : a)));
      toast.success(getText('Estado actualizado.', 'Status updated.'));
    } catch (e) {
      const msg = e instanceof Error ? e.message : getText('Algo salió mal.', 'Something went wrong.');
      setError(msg);
      toast.error(msg);
    } finally {
      setBusyId(null);
    }
  }

  async function remove(id: string) {
    const confirmed = window.confirm(
      getText('¿Cancelar y quitar esta cita? Esta acción no se puede deshacer.', "Cancel and remove this appointment? This can't be undone."),
    );
    if (!confirmed) return;
    setBusyId(id);
    setError(null);
    try {
      const res = await fetch(`/api/space/${slug}/agenda/${id}`, { method: 'DELETE' });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        throw new Error(data?.error?.message ?? getText('No se pudo cancelar.', "Couldn't cancel."));
      }
      setAppointments((prev) => prev.filter((a) => a.id !== id));
      toast.success(getText('Cita cancelada.', 'Appointment cancelled.'));
    } catch (e) {
      const msg = e instanceof Error ? e.message : getText('Algo salió mal.', 'Something went wrong.');
      setError(msg);
      toast.error(msg);
    } finally {
      setBusyId(null);
    }
  }

  const tomorrowStr = localDateStr(dayOptions[1].date);
  const weekEndStr = localDateStr(dayOptions[6].date);
  const q = query.trim().toLowerCase();
  const apptKey = (a: Appointment) => a.date.slice(0, 10);
  const matchesDate = (a: Appointment) => {
    const k = apptKey(a);
    if (dateFilter === 'today') return k === todayStr;
    if (dateFilter === 'tomorrow') return k === tomorrowStr;
    if (dateFilter === 'week') return k >= todayStr && k <= weekEndStr;
    return true;
  };
  const matchesQuery = (a: Appointment) =>
    !q ||
    (a.customer?.name ?? '').toLowerCase().includes(q) ||
    (a.customer?.phone ?? '').toLowerCase().includes(q) ||
    (a.service?.name ?? '').toLowerCase().includes(q) ||
    (a.assignedTo?.name ?? '').toLowerCase().includes(q);
  const baseFiltered = appointments.filter((a) => matchesDate(a) && matchesQuery(a));
  const visibleAppointments = baseFiltered.filter((a) => statusFilter === 'all' || a.status === statusFilter);
  const filtering = dateFilter !== 'all' || statusFilter !== 'all' || q !== '';

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-neutral-950 text-gray-900 dark:text-white">
      <div className="mx-auto max-w-6xl px-6 py-12">
        <p className="text-xs uppercase tracking-widest font-semibold text-gray-400 dark:text-neutral-500">
          {getText('Tu espacio', 'Your space')}
        </p>
        <h1 className="mt-1 text-2xl font-bold">{getText('Agenda', 'Agenda')}</h1>
        <p className="mt-2 max-w-lg text-sm text-gray-500 dark:text-neutral-400">
          {getText(
            'Todas tus citas — agendadas manualmente (teléfono, walk-in) o reservadas por el cliente desde tu página pública.',
            'All your appointments — booked manually (phone, walk-in) or reserved by the customer from your public page.',
          )}
        </p>

        <ModuleIntro
          id="agenda"
          className="mt-4"
          summary={getText(
            'Aquí agendas citas a mano y ves también las que tus clientes reservan desde tu página.',
            'Book appointments by hand here and also see the ones customers reserve from your page.',
          )}
          steps={[
            getText('Si no tienes servicios, toca + Crear servicio: cada cita se agenda sobre un servicio.', 'If you have no services, tap + Create service: every appointment is booked on a service.'),
            getText('En Nueva cita, pon el cliente y el servicio, elige día y hora, y toca Agendar.', 'In New appointment, enter the customer and service, pick a day and time, then tap Book.'),
            getText('Busca o filtra por Hoy, Mañana o 7 días, y cambia el estado de cada cita en su lista.', 'Search or filter by Today, Tomorrow or 7 days, and change each appointment’s status from its list.'),
            getText('Con una cita completada, toca Generar factura para cobrarla.', 'Once an appointment is completed, tap Generate invoice to bill it.'),
            getText('En Bloqueo de horario, marca con + Bloquear horario las horas en que no atiendes.', 'In Time blocking, use + Block time to mark the hours you are not available.'),
          ]}
        />

        {error && (
          <p className="mt-3 rounded-lg bg-red-50 dark:bg-red-900/20 px-3 py-2 text-sm text-red-600 dark:text-red-400">
            {error}
          </p>
        )}

        {services.length === 0 ? (
          // Antes esto era un párrafo gris sin salida: decía "agrega uno primero" pero no había
          // dónde tocar, y en tablet había que adivinar que el camino era Servicios → Nuevo.
          // Ahora lleva directo al formulario. ?from=catalog solo decide a dónde vuelve la flecha
          // de atrás del formulario (a la lista de servicios, no al dashboard).
          <div className="mt-6 rounded-2xl border border-gray-200/70 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-6 shadow-sm">
            <h2 className="text-base font-semibold">
              {getText('Crea tu primer servicio para empezar a agendar', 'Create your first service to start booking')}
            </h2>
            <p className="mt-1 max-w-xl text-sm text-gray-500 dark:text-neutral-400">
              {getText(
                'Cada cita se agenda sobre un servicio. Ponle nombre, duración y modalidad — por ejemplo una llamada de 30 minutos por videollamada.',
                'Every appointment is booked against a service. Give it a name, duration and modality — for example a 30-minute video call.',
              )}
            </p>
            {canManage ? (
              <Link
                href={`/space/${slug}/catalog/new?from=catalog`}
                className="mt-4 inline-flex min-h-[48px] items-center justify-center rounded-full bg-brand-primary px-6 text-sm font-semibold text-white hover:bg-brand-primary-hover"
              >
                {getText('+ Crear servicio', '+ Create service')}
              </Link>
            ) : (
              <p className="mt-4 text-xs text-gray-400 dark:text-neutral-500">
                {getText('Pídele al administrador que cree un servicio.', 'Ask an admin to create a service.')}
              </p>
            )}
          </div>
        ) : (
          <div className="mt-6 lg:grid lg:grid-cols-[380px_1fr] lg:items-start lg:gap-6">
          {canManage && (
            <div className="rounded-2xl border border-gray-200/70 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-5 shadow-sm">
              <h2 className="text-sm font-semibold">{getText('Nueva cita', 'New appointment')}</h2>
              <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                <input
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder={getText('Nombre del cliente', 'Customer name')}
                  className="rounded-lg border border-gray-300 dark:border-neutral-700 bg-transparent px-3 py-2 text-sm"
                />
                <input
                  {...PHONE_INPUT_PROPS}
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(formatPhoneInput(e.target.value))}
                  placeholder={getText('Teléfono (opcional)', 'Phone (optional)')}
                  className="rounded-lg border border-gray-300 dark:border-neutral-700 bg-transparent px-3 py-2 text-sm"
                />
                <input
                  value={customerEmail}
                  onChange={(e) => setCustomerEmail(e.target.value)}
                  type="email"
                  placeholder={getText('Email (opcional, para confirmación)', 'Email (optional, for confirmation)')}
                  className="rounded-lg border border-gray-300 dark:border-neutral-700 bg-transparent px-3 py-2 text-sm sm:col-span-2"
                />
                <select
                  value={serviceId}
                  onChange={(e) => setServiceId(e.target.value)}
                  className="rounded-lg border border-gray-300 dark:border-neutral-700 bg-transparent px-3 py-2 text-sm"
                >
                  {services.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.durationMinutes}min)
                    </option>
                  ))}
                </select>
                <select
                  value={assignedToId}
                  onChange={(e) => setAssignedToId(e.target.value)}
                  className="rounded-lg border border-gray-300 dark:border-neutral-700 bg-transparent px-3 py-2 text-sm"
                >
                  <option value="">{getText('Sin asignar', 'Unassigned')}</option>
                  {personal.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} — {p.role}
                    </option>
                  ))}
                </select>
              </div>

              <div className="mt-3">
                <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-gray-500 dark:text-neutral-400">
                  {getText('Día', 'Day')}
                </label>
                <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
                  {dayOptions.map(({ dateStr, date: d }) => {
                    const active = date === dateStr;
                    const closed = hoursFor(d).cerrado;
                    return (
                      <button
                        key={dateStr}
                        type="button"
                        onClick={() => {
                          setDate(dateStr);
                          setTime('');
                        }}
                        className={`flex shrink-0 flex-col items-center rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                          active
                            ? 'border-brand-primary bg-brand-primary text-white'
                            : closed
                              ? 'border-gray-200 text-gray-300 dark:border-neutral-800 dark:text-neutral-600'
                              : 'border-gray-300 text-gray-700 dark:border-neutral-700 dark:text-neutral-300'
                        }`}
                      >
                        <span className="uppercase tracking-wide">
                          {d.toLocaleDateString(language === 'es' ? 'es-DO' : 'en-US', { weekday: 'short' })}
                        </span>
                        <span className="mt-0.5 text-sm">{d.getDate()}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {date && (
                <div className="mt-3">
                  <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-gray-500 dark:text-neutral-400">
                    {getText('Hora', 'Time')}
                  </label>
                  {selectedDayHours?.cerrado ? (
                    <p className="rounded-xl bg-gray-50 dark:bg-neutral-800/60 px-3 py-2.5 text-sm text-gray-500 dark:text-neutral-400">
                      {getText('Cerrado ese día — elige otra fecha.', "Closed that day — pick another date.")}
                    </p>
                  ) : timeSlots.length === 0 ? (
                    <p className="rounded-xl bg-gray-50 dark:bg-neutral-800/60 px-3 py-2.5 text-sm text-gray-500 dark:text-neutral-400">
                      {getText('No quedan horarios disponibles ese día.', 'No time slots left that day.')}
                    </p>
                  ) : (
                    <div className="grid max-h-52 grid-cols-4 gap-1.5 overflow-y-auto sm:grid-cols-6">
                      {timeSlots.map((slot) => {
                        const active = time === slot;
                        return (
                          <button
                            key={slot}
                            type="button"
                            onClick={() => setTime(slot)}
                            className={`flex min-h-11 items-center justify-center rounded-lg border px-2 text-xs font-semibold transition-colors ${
                              active
                                ? 'border-brand-primary bg-brand-primary text-white'
                                : 'border-gray-300 text-gray-700 dark:border-neutral-700 dark:text-neutral-300'
                            }`}
                          >
                            {slot}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              <button
                onClick={createAppointment}
                disabled={saving || !customerName.trim() || !serviceId || !date || !time}
                className="mt-4 rounded-full bg-brand-primary px-5 py-2 text-sm font-medium text-white disabled:opacity-50"
              >
                {saving
                  ? getText('Agendando…', 'Booking…')
                  : !date || !time
                    ? getText('Elige día y hora', 'Pick a day and time')
                    : getText('Agendar', 'Book')}
              </button>
            </div>
          )}

          <div className="mt-6 space-y-2 lg:mt-0">
          {appointments.length > 0 && (
            <div className="space-y-2">
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={getText('Buscar por cliente, teléfono o servicio…', 'Search by customer, phone or service…')}
                className="w-full rounded-lg border border-gray-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 px-3 py-2 text-sm"
              />
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    ['today', getText('Hoy', 'Today')],
                    ['tomorrow', getText('Mañana', 'Tomorrow')],
                    ['week', getText('7 días', '7 days')],
                    ['all', getText('Todas', 'All')],
                  ] as [DateFilter, string][]
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setDateFilter(key)}
                    className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
                      dateFilter === key
                        ? 'border-brand-primary bg-brand-primary text-white'
                        : 'border-gray-300 text-gray-600 dark:border-neutral-700 dark:text-neutral-300'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap gap-2">
                {([['all', getText('Todos los estados', 'Any status'), baseFiltered.length]] as [string, string, number][])
                  .concat(STATUS_OPTIONS.map((st) => [st, STATUS_LABELS[st][language], baseFiltered.filter((a) => a.status === st).length] as [string, string, number]))
                  .map(([key, label, count]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setStatusFilter(key)}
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
          {visibleAppointments.map((a) => (
            <div
              key={a.id}
              className={`flex flex-col gap-3 rounded-xl border bg-white dark:bg-neutral-900 p-4 shadow-sm ${
                apptKey(a) === todayStr
                  ? 'border-brand-primary/60 ring-1 ring-brand-primary/30'
                  : 'border-gray-200/70 dark:border-neutral-800'
              }`}
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="min-w-0 truncate text-sm font-medium">
                    {a.customer?.name ?? getText('Cliente', 'Customer')} · {a.service?.name ?? '—'}
                  </p>
                  <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_STYLES[a.status] ?? 'bg-gray-100 text-gray-500 dark:bg-neutral-800 dark:text-neutral-400'}`}>
                    {STATUS_LABELS[a.status]?.[language] ?? a.status}
                  </span>
                  {a.isVirtual && (
                    <span className="shrink-0 rounded-full bg-gray-100 dark:bg-neutral-800 px-2 py-0.5 text-xs font-medium text-gray-600 dark:text-neutral-300">
                      💻 {getText('Virtual', 'Virtual')}
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-xs text-gray-400 dark:text-neutral-500">
                  {apptKey(a) === todayStr && (
                    <span className="mr-1.5 rounded-full bg-brand-primary/10 px-2 py-0.5 text-xs font-semibold text-brand-primary">
                      {getText('Hoy', 'Today')}
                    </span>
                  )}
                  {formatApptDate(a.date, language === 'es' ? 'es-DO' : 'en-US')} · {a.time}
                  {a.assignedTo && ` · ${a.assignedTo.name}`}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
                {a.customer?.phone && (
                  <a
                    href={`tel:${a.customer.phone}`}
                    className="flex items-center gap-1 rounded-full border border-gray-300 dark:border-neutral-700 px-3 py-1.5 text-xs font-medium text-gray-600 dark:text-neutral-300 hover:border-brand-primary hover:text-brand-primary"
                    title={getText('Llamar al cliente', 'Call customer')}
                  >
                    📞 {a.customer.phone}
                  </a>
                )}
                {a.isVirtual && zoomLink && ['Scheduled', 'Confirmed', 'InProgress'].includes(a.status) && (
                  <a
                    href={zoomLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-1 rounded-full bg-brand-primary px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90"
                    title={getText('Abrir la sala de la reunión', 'Open the meeting room')}
                  >
                    💻 {getText('Entrar a la reunión', 'Join meeting')}
                  </a>
                )}
                {canManage ? (
                  <select
                    value={a.status}
                    disabled={busyId === a.id}
                    onChange={(e) => changeStatus(a.id, e.target.value)}
                    className="rounded-lg border border-gray-300 dark:border-neutral-700 bg-transparent px-2 py-1.5 text-xs"
                  >
                    {STATUS_OPTIONS.map((s) => (
                      <option key={s} value={s}>
                        {STATUS_LABELS[s][language]}
                      </option>
                    ))}
                  </select>
                ) : null}
                {canManage && a.status === 'Completed' && a.customer && a.service && (
                  <Link
                    href={buildInvoiceLink(slug, { customerId: a.customer.id, desc: a.service.name, amount: a.service.price })}
                    className="rounded-full border border-gray-300 dark:border-neutral-700 px-3 py-1.5 text-xs font-medium text-gray-600 dark:text-neutral-300 hover:border-brand-primary hover:text-brand-primary"
                  >
                    {getText('Generar factura', 'Generate invoice')}
                  </Link>
                )}
                {canManage && (
                  <button
                    onClick={() => remove(a.id)}
                    disabled={busyId === a.id}
                    className="rounded-full border border-gray-300 dark:border-neutral-700 px-3 py-1.5 text-xs font-medium text-gray-500 hover:border-red-400 hover:text-red-500 disabled:opacity-50"
                  >
                    {getText('Cancelar', 'Cancel')}
                  </button>
                )}
              </div>
              </div>

              {canHardDelete && (
                deleteTargetId === a.id ? (
                  <DangerZoneDelete
                    title={getText('Zona de peligro', 'Danger zone')}
                    description={getText(
                      'Borra esta cita para siempre. No se puede deshacer — es solo para limpiar datos de prueba, nunca una cita real.',
                      'Permanently deletes this appointment. This cannot be undone — only for cleaning up test data, never a real appointment.',
                    )}
                    confirmWith={getText('BORRAR', 'DELETE')}
                    confirmPlaceholder={getText('Escribe BORRAR para confirmar', 'Type DELETE to confirm')}
                    buttonLabel={getText('Borrar cita permanentemente', 'Permanently delete appointment')}
                    busyLabel={getText('Borrando…', 'Deleting…')}
                    onConfirm={() => hardDeleteAppointment(a.id)}
                  />
                ) : (
                  <button
                    onClick={() => setDeleteTargetId(a.id)}
                    className="mt-2 text-xs font-medium text-gray-400 hover:text-red-500 dark:text-neutral-600"
                  >
                    🗑️ {getText('Borrar permanentemente', 'Delete permanently')}
                  </button>
                )
              )}
            </div>
          ))}
          {appointments.length === 0 && (
            <p className="text-sm text-gray-400 dark:text-neutral-500">
              {getText('No hay citas agendadas todavía.', 'No appointments booked yet.')}
            </p>
          )}
          {appointments.length > 0 && visibleAppointments.length === 0 && (
            <p className="text-sm text-gray-400 dark:text-neutral-500">
              {getText('Ninguna cita coincide con los filtros.', 'No appointments match the filters.')}
              {filtering && (
                <button
                  type="button"
                  onClick={() => {
                    setDateFilter('all');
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
          </div>
        </div>
        )}

        {/* Task #192 — bloqueo manual de horario (almuerzo, ausencias, cierre temprano). Se
            excluye tanto de la reserva pública como del selector de horas de "Nueva cita" acá
            arriba, vía el mismo endpoint /busy-times que ya filtraba citas ya agendadas. */}
        {canManage && (
          <div className="mt-8 rounded-2xl border border-gray-200/70 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-5 shadow-sm">
            <h2 className="text-sm font-semibold">{getText('Bloqueo de horario', 'Time blocking')}</h2>
            <p className="mt-1 text-xs text-gray-500 dark:text-neutral-400">
              {getText(
                'Marca horas no disponibles (almuerzo, ausencias) — no aparecerán como opción ni en tu Agenda ni en la reserva pública.',
                "Mark hours as unavailable (lunch, time off) — they won't show up as an option here or in public booking.",
              )}
            </p>

            {/* La rejilla se adapta al ancho REAL de la tarjeta (auto-fit), no al de la ventana: en
                tablet el menú lateral se come ~360px y sm:grid-cols-5 metía cinco campos en una
                fila de ~150px cada uno — los date/time salían vacíos y con solo la flecha, y
                "Todo el personal" y "Motivo" quedaban cortados. */}
            <div className="mt-3 grid grid-cols-[repeat(auto-fit,minmax(170px,1fr))] gap-3">
              <label className="block">
                <span className="mb-1 block text-xs font-medium text-gray-500 dark:text-neutral-400">{getText('Fecha', 'Date')}</span>
                <input
                  type="date"
                  value={blockDate}
                  onChange={(e) => setBlockDate(e.target.value)}
                  className="min-h-[44px] w-full rounded-lg border border-gray-300 dark:border-neutral-700 bg-transparent px-3 text-sm dark:[color-scheme:dark]"
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-xs font-medium text-gray-500 dark:text-neutral-400">{getText('Desde', 'From')}</span>
                <input
                  type="time"
                  value={blockStart}
                  onChange={(e) => setBlockStart(e.target.value)}
                  className="min-h-[44px] w-full rounded-lg border border-gray-300 dark:border-neutral-700 bg-transparent px-3 text-sm dark:[color-scheme:dark]"
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-xs font-medium text-gray-500 dark:text-neutral-400">{getText('Hasta', 'Until')}</span>
                <input
                  type="time"
                  value={blockEnd}
                  onChange={(e) => setBlockEnd(e.target.value)}
                  aria-invalid={blockRangeInvalid}
                  className="min-h-[44px] w-full rounded-lg border border-gray-300 dark:border-neutral-700 bg-transparent px-3 text-sm dark:[color-scheme:dark]"
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-xs font-medium text-gray-500 dark:text-neutral-400">{getText('Aplica a', 'Applies to')}</span>
                <select
                  value={blockStaffId}
                  onChange={(e) => setBlockStaffId(e.target.value)}
                  className="min-h-[44px] w-full rounded-lg border border-gray-300 dark:border-neutral-700 bg-transparent px-3 text-sm dark:[color-scheme:dark]"
                >
                  <option value="">{getText('Todo el personal', 'Everyone')}</option>
                  {personal.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block sm:col-span-2">
                <span className="mb-1 block text-xs font-medium text-gray-500 dark:text-neutral-400">{getText('Motivo (opcional)', 'Reason (optional)')}</span>
                <input
                  value={blockReason}
                  onChange={(e) => setBlockReason(e.target.value)}
                  placeholder={getText('Almuerzo, viaje, cita médica…', 'Lunch, trip, appointment…')}
                  className="min-h-[44px] w-full rounded-lg border border-gray-300 dark:border-neutral-700 bg-transparent px-3 text-sm dark:[color-scheme:dark]"
                />
              </label>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span className="text-xs text-gray-400 dark:text-neutral-500">{getText('Atajos:', 'Shortcuts:')}</span>
              <button
                type="button"
                onClick={() => applyBlockPreset('lunch')}
                className="min-h-[40px] rounded-full border border-gray-300 dark:border-neutral-700 px-4 text-xs font-medium hover:border-brand-primary hover:text-brand-primary"
              >
                {getText('Almuerzo 12:00–13:00', 'Lunch 12:00–13:00')}
              </button>
              <button
                type="button"
                onClick={() => applyBlockPreset('day')}
                disabled={!blockDate}
                className="min-h-[40px] rounded-full border border-gray-300 dark:border-neutral-700 px-4 text-xs font-medium hover:border-brand-primary hover:text-brand-primary disabled:opacity-40"
              >
                {getText('Todo el día', 'Whole day')}
              </button>
            </div>

            {blockRangeInvalid && (
              <p className="mt-2 text-xs text-red-600 dark:text-red-400">
                {getText('La hora de fin tiene que ser después de la de inicio.', 'The end time has to be after the start time.')}
              </p>
            )}

            <button
              onClick={createTimeBlock}
              disabled={savingBlock || !blockDate || !blockStart || !blockEnd || blockRangeInvalid}
              className="mt-4 inline-flex min-h-[48px] w-full items-center justify-center rounded-full bg-brand-primary px-6 text-sm font-semibold text-white hover:bg-brand-primary-hover disabled:opacity-40 sm:w-auto"
            >
              {savingBlock ? getText('Guardando…', 'Saving…') : getText('+ Bloquear horario', '+ Block time')}
            </button>

            {timeBlocks.length > 0 && (
              <div className="mt-4 space-y-1.5">
                {timeBlocks.map((b) => (
                  <div
                    key={b.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-gray-200/70 dark:border-neutral-800 px-3 py-2 text-xs"
                  >
                    <span className="min-w-0 truncate">
                      {formatApptDate(b.date, language === 'es' ? 'es-DO' : 'en-US')}
                      {' · '}
                      {b.startTime}–{b.endTime}
                      {' · '}
                      {b.staffId ? personal.find((p) => p.id === b.staffId)?.name ?? getText('Personal', 'Staff') : getText('Todo el personal', 'Everyone')}
                      {b.reason ? ` · ${b.reason}` : ''}
                    </span>
                    <button
                      onClick={() => removeTimeBlock(b.id)}
                      disabled={busyId === b.id}
                      className="shrink-0 min-h-[44px] px-3 text-gray-400 hover:text-red-500 disabled:opacity-50"
                    >
                      {getText('Quitar', 'Remove')}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
      <Toast toasts={toast.toasts} onRemove={toast.remove} />
    </div>
  );
}
