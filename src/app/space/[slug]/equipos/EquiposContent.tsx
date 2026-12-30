'use client';

import { useState } from 'react';
import { useSimpleLanguage } from '@/hooks/useSimpleLanguage';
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
