'use client';

import { useState } from 'react';
import { useSimpleLanguage } from '@/hooks/useSimpleLanguage';
import { ModuleIntro } from '@/components/space/ModuleIntro';
import { ui } from '@/lib/equipment';
import { AssetsPanel } from './AssetsPanel';
import { RentalsPanel } from './RentalsPanel';
import { QualityPlansPanel } from './QualityPlansPanel';

type Tab = 'assets' | 'rentals' | 'plans';

// Equipos: pestañas Equipos (lista y ficha), Rentas (activas y por facturar) y Planes de Calidad (preventivos).
export function EquiposContent({ slug, canManage }: { slug: string; canManage: boolean }) {
  const { language } = useSimpleLanguage();
  const t = (es: string, en: string) => (language === 'es' ? es : en);
  const [tab, setTab] = useState<Tab>('assets');
  const tabs: { key: Tab; label: string }[] = [
    { key: 'assets', label: t('Equipos', 'Equipment') },
    { key: 'rentals', label: t('Rentas', 'Rentals') },
    { key: 'plans', label: t('Planes de Calidad', 'Quality plans') },
  ];
  return (
    <div className="space-y-4 p-4 md:p-6">
      <div>
        <h1 className="text-xl font-bold">{t('Equipos', 'Equipment')}</h1>
        <p className={ui.muted}>{t('Cada equipo con serie: de quién es, dónde está, su garantía, su salud y su próximo servicio.', 'Each serialized unit: who has it, where it is, its warranty, health and next service.')}</p>
      </div>
      <ModuleIntro
        id="equipos"
        summary={t(
          'Lleva cada equipo con serie, sus rentas y los planes de mantenimiento en un solo lugar.',
          'Track each serialized unit, its rentals and its maintenance plans in one place.',
        )}
        steps={[
          t('Un equipo nace al recibir un producto con rastreo por serie en Inventario → Recepciones, o con Cargar por CSV.', 'A unit appears when you receive a serial-tracked product in Inventory → Receipts, or with Load from CSV.'),
          t('En Equipos, toca uno para ver su ficha, su bitácora y sus inspecciones; ahí lo editas con Editar.', 'In Equipment, tap one to see its record, log and inspections; edit it there with Edit.'),
          t('En Rentas, usa + Nueva renta para sacar un equipo de bodega a un cliente; con Terminar lo cierras.', 'In Rentals, use + New rental to send a unit from the warehouse to a customer; close it with End.'),
          t('Los periodos cerrados salen en Por facturar: márcalos y toca Facturar.', 'Closed periods show up in To invoice: tick them and tap Invoice.'),
          t('En Planes de Calidad, crea con + Nuevo plan qué se mide y cada cuántos días.', 'In Quality plans, use + New plan to set what is measured and how often.'),
        ]}
      />
      <div className="flex flex-wrap gap-2">
        {tabs.map((x) => (
          <button key={x.key} type="button" className={tab === x.key ? ui.chipOn : ui.chip} onClick={() => setTab(x.key)}>{x.label}</button>
        ))}
      </div>
      {tab === 'assets' && <AssetsPanel slug={slug} canManage={canManage} />}
      {tab === 'rentals' && <RentalsPanel slug={slug} canManage={canManage} />}
      {tab === 'plans' && <QualityPlansPanel slug={slug} canManage={canManage} />}
    </div>
  );
}
