'use client';

import { useState } from 'react';
import { useSimpleLanguage } from '@/hooks/useSimpleLanguage';
import { useToast } from '@/hooks/useToast';
import { Toast } from '@/components/ui/Toast';
import { ModuleIntro } from '@/components/space/ModuleIntro';
import type { AdminRoute, DriverOption, Vehicle } from '@/lib/delivery';
import type { CargoRate, EmbarquesSettings, PickupRequestList, ServiceZone, SignupSettings } from '@/lib/embarques';
import { RoutesTab } from '../reparto/RoutesTab';
import { VehiclesTab } from '../reparto/VehiclesTab';
import { RequestsTab } from './RequestsTab';
import { RatesTab } from './RatesTab';
import { SettingsTab } from './SettingsTab';

export interface CustomerRow {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  address?: string | null;
}

interface Props {
  slug: string;
  currency: 'USD' | 'DOP';
  businessName: string;
  logoUrl: string | null;
  initialRequests: PickupRequestList | null;
  initialZones: ServiceZone[];
  initialRates: CargoRate[];
  initialSettings: EmbarquesSettings | null;
  initialSignup: SignupSettings | null;
  initialRoutes: AdminRoute[];
  vehicles: Vehicle[];
  drivers: DriverOption[];
  customers: CustomerRow[];
}

type Tab = 'requests' | 'routes' | 'rates' | 'settings';

export function EmbarquesContent(props: Props) {
  const { slug, currency, businessName, logoUrl, initialRequests, drivers, customers } = props;
  const { language } = useSimpleLanguage();
  const getText = (es: string, en: string) => (language === 'es' ? es : en);
  const toast = useToast();
  const notify = { success: toast.success, error: toast.error };
  const [tab, setTab] = useState<Tab>('requests');
  const [zones, setZones] = useState(props.initialZones);
  const [rates, setRates] = useState(props.initialRates);
  const [settings, setSettings] = useState(props.initialSettings);
  const [signup, setSignup] = useState(props.initialSignup);
  const [vehicles, setVehicles] = useState(props.vehicles);
  const [routes, setRoutes] = useState(props.initialRoutes);

  async function load<T>(path: string, set: (v: T) => void) {
    try {
      const res = await fetch(`/api/space/${slug}/${path}`, { cache: 'no-store' });
      if (res.ok) set(await res.json());
    } catch {
      /* se queda con lo que ya tiene */
    }
  }
  const reloadRoutes = () => load('routes', setRoutes);

  const tabs: { key: Tab; label: string }[] = [
    { key: 'requests', label: getText('Solicitudes', 'Requests') },
    { key: 'routes', label: getText('Rutas', 'Routes') },
    { key: 'rates', label: getText('Tarifario', 'Rates') },
    { key: 'settings', label: getText('Ajustes', 'Settings') },
  ];

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-5 text-text-primary">
      <Toast toasts={toast.toasts} onRemove={toast.remove} />
      <h1 className="text-xl font-bold">{getText('Embarques', 'Cargo pickups')}</h1>

      <ModuleIntro
        id="embarques"
        className="mt-3"
        summary={getText(
          'Recibe solicitudes de recogida por enlace o por llamada, ponlas en la ruta del día y cierra sabiendo qué se recogió y qué se cobró.',
          'Get pickup requests by link or by phone, put them on the day’s route, and close knowing what was picked up and collected.',
        )}
        steps={[
          getText('En Tarifario, revisa tus zonas y precios.', 'In Rates, review your zones and prices.'),
          getText('En Rutas, crea la ruta, enciende las solicitudes por enlace y comparte el texto o el QR.', 'In Routes, create the route, turn on link requests and share the text or the QR.'),
          getText('En Solicitudes, carga las que llegan por llamada, selecciónalas y crea las paradas.', 'In Requests, add the ones that come by phone, select them and create the stops.'),
          getText('Al volver el camión, confirma en la ruta los pagos por Zelle y Cash App.', 'When the truck is back, confirm the Zelle and Cash App payments on the route.'),
        ]}
      />

      <div className="mt-4 flex gap-1 overflow-x-auto border-b border-border">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            aria-current={tab === t.key ? 'page' : undefined}
            onClick={() => setTab(t.key)}
            className={`shrink-0 border-b-2 px-3 py-2.5 text-sm font-semibold sm:px-4 ${tab === t.key ? 'border-brand-primary text-brand-primary' : 'border-transparent text-text-muted'}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="mt-4">
        {tab === 'requests' && (
          <RequestsTab
            slug={slug}
            currency={currency}
            initial={initialRequests}
            zones={zones}
            rates={rates}
            routes={routes}
            idRequired={settings?.recipientIdPolicy === 'at_request'}
            notify={notify}
            onRoutesChange={reloadRoutes}
            onGoToRates={() => setTab('rates')}
          />
        )}
        {tab === 'routes' && (
          <RoutesTab
            slug={slug}
            currency={currency}
            routes={routes}
            vehicles={vehicles}
            drivers={drivers}
            customers={customers}
            notify={notify}
            onChange={reloadRoutes}
            cargo={{ pickupZones: zones.filter((z) => z.purpose === 'pickup' && z.isActive), businessName, logoUrl }}
          />
        )}
        {tab === 'rates' && (
          <RatesTab
            slug={slug}
            currency={currency}
            zones={zones}
            rates={rates}
            notify={notify}
            onZonesChange={() => load('embarques/zones', setZones)}
            onRatesChange={() => load('embarques/cargo-rates', setRates)}
          />
        )}
        {tab === 'settings' && (
          <>
            <SettingsTab slug={slug} currency={currency} settings={settings} signup={signup} notify={notify} onSaved={setSettings} onSignupSaved={setSignup} />
            <div className="mt-8 pb-20">
              <VehiclesTab slug={slug} vehicles={vehicles} drivers={drivers} notify={notify} onChange={() => load('vehicles?includeInactive=true', setVehicles)} hideCapacity />
            </div>
          </>
        )}
      </div>
    </div>
  );
}
