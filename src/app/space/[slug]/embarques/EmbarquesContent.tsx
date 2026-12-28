'use client';

import { useState } from 'react';
import { useSimpleLanguage } from '@/hooks/useSimpleLanguage';
import { ModuleIntro } from '@/components/space/ModuleIntro';
import { useToast } from '@/hooks/useToast';
import { Toast } from '@/components/ui/Toast';
import type { AdminRoute, DriverOption, Vehicle } from '@/lib/delivery';
import type { CargoRate, EmbarquesSettings, PickupRequestList, ServiceZone, SignupSettings } from '@/lib/embarques';
import type { BrandInfo } from '@/lib/pdf/document';
import { RoutesTab } from '../reparto/RoutesTab';
import { VehiclesTab } from '../reparto/VehiclesTab';
import { RequestsTab } from './RequestsTab';
import { RatesTab } from './RatesTab';
import { SettingsTab } from './SettingsTab';
import { panel } from './styles';

interface Props {
  slug: string;
  currency: 'USD' | 'DOP';
  initialRequests: PickupRequestList | null;
  initialZones: ServiceZone[] | null;
  initialRates: CargoRate[] | null;
  initialSettings: EmbarquesSettings | null;
  initialSignup: SignupSettings | null;
  initialRoutes: AdminRoute[];
  initialVehicles: Vehicle[];
  drivers: DriverOption[];
  brand: BrandInfo;
}

type Tab = 'requests' | 'routes' | 'rates' | 'settings';

export function EmbarquesContent({
  slug, currency, initialRequests, initialZones, initialRates, initialSettings, initialSignup, initialRoutes, initialVehicles, drivers, brand,
}: Props) {
  const { language } = useSimpleLanguage();
  const getText = (es: string, en: string) => (language === 'es' ? es : en);
  const toast = useToast();
  const [tab, setTab] = useState<Tab>('requests');
  const [zones, setZones] = useState(initialZones);
  const [rates, setRates] = useState(initialRates);
  const [settings, setSettings] = useState(initialSettings);
  const [signup, setSignup] = useState(initialSignup);
  const [routes, setRoutes] = useState(initialRoutes);
  const [vehicles, setVehicles] = useState(initialVehicles);

  async function load<T>(path: string, set: (v: T) => void) {
    try {
      const res = await fetch(`/api/space/${slug}/${path}`, { cache: 'no-store' });
      if (res.ok) set(await res.json());
    } catch {
      /* se queda con lo que ya tiene */
    }
  }

  const notify = { success: toast.success, error: toast.error };
  const loadRoutes = () => load<AdminRoute[]>('routes', setRoutes);
  const tabs: { key: Tab; label: string }[] = [
    { key: 'requests', label: getText('Solicitudes', 'Requests') },
    { key: 'routes', label: getText('Rutas', 'Routes') },
    { key: 'rates', label: getText('Tarifario', 'Rates') },
    { key: 'settings', label: getText('Ajustes', 'Settings') },
  ];
  const failed = (
    <div className={`${panel} text-center`}>
      <p className="text-sm text-text-secondary">{getText('No se pudo cargar esta sección.', "Couldn't load this section.")}</p>
      <button type="button" onClick={() => window.location.reload()} className="mt-3 text-sm font-semibold text-brand-primary underline">
        {getText('Volver a intentar', 'Try again')}
      </button>
    </div>
  );

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-5 text-text-primary">
      <Toast toasts={toast.toasts} onRemove={toast.remove} />
      <h1 className="text-xl font-bold">{getText('Embarques', 'Cargo pickups')}</h1>

      <ModuleIntro
        id="embarques"
        className="mt-3"
        summary={getText(
          'Recibe solicitudes de recogida por enlace, llamada o mostrador, conviértelas en paradas y cierra la ruta sabiendo qué se recogió y qué se cobró.',
          'Take pickup requests by link, phone or at the counter, turn them into stops and close the route knowing what was picked up and what was paid.',
        )}
        steps={[
          getText('En Tarifario, revisa tus zonas y tus precios.', 'In Rates, review your zones and prices.'),
          getText('En Rutas, crea la ruta, abre las solicitudes por enlace y comparte el texto o el QR.', 'In Routes, create the route, open requests by link and share the text or the QR code.'),
          getText('En Solicitudes, marca las que van juntas y crea sus paradas.', 'In Requests, select the ones that go together and create their stops.'),
          getText('Al volver el camión, abre la ruta y confirma los pagos por Zelle o Cash App.', 'When the truck is back, open the route and confirm the Zelle or Cash App payments.'),
        ]}
      />

      <div role="tablist" className="mt-4 flex gap-1 overflow-x-auto border-b border-border">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={tab === t.key}
            onClick={() => setTab(t.key)}
            className={`min-h-11 shrink-0 border-b-2 px-3 text-sm font-semibold sm:px-4 ${tab === t.key ? 'border-brand-primary text-brand-primary' : 'border-transparent text-text-muted'}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="mt-4">
        {tab === 'requests' && (zones && rates && settings ? (
          <RequestsTab
            slug={slug}
            currency={currency}
            initial={initialRequests}
            zones={zones}
            rates={rates}
            idRequired={settings.recipientIdPolicy === 'at_request'}
            routes={routes}
            notify={notify}
            onRoutesChange={loadRoutes}
          />
        ) : failed)}
        {tab === 'routes' && (
          <>
            <RoutesTab
              slug={slug}
              currency={currency}
              routes={routes}
              vehicles={vehicles}
              drivers={drivers}
              customers={[]}
              notify={notify}
              onChange={loadRoutes}
              cargo={{ zones: zones ?? [], brand }}
            />
            <details className={`${panel} mt-6`}>
              <summary className="cursor-pointer text-sm font-semibold">
                {getText('Camiones', 'Trucks')} ({vehicles.filter((v) => v.isActive).length})
              </summary>
              <div className="mt-4">
                <VehiclesTab slug={slug} vehicles={vehicles} drivers={drivers} notify={notify} onChange={() => load('vehicles?includeInactive=true', setVehicles)} />
              </div>
            </details>
          </>
        )}
        {tab === 'rates' && (zones && rates ? (
          <RatesTab
            slug={slug}
            currency={currency}
            zones={zones}
            rates={rates}
            notify={notify}
            onZonesChange={() => load('embarques/zones', setZones)}
            onRatesChange={() => load('embarques/cargo-rates', setRates)}
          />
        ) : failed)}
        {tab === 'settings' && (settings ? (
          <SettingsTab slug={slug} currency={currency} settings={settings} signup={signup} notify={notify} onSaved={setSettings} onSignupSaved={setSignup} />
        ) : failed)}
      </div>
    </div>
  );
}
