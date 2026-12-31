'use client';

import { useEffect, useState } from 'react';
import { useSimpleLanguage } from '@/hooks/useSimpleLanguage';
import { ModuleIntro } from '@/components/space/ModuleIntro';
import { generateBrandedQrDataUrl, generateQrDataUrl, generateQrSvgDataUrl } from '@/lib/qr';
import type { PublicTemplateProps } from '@/lib/templates/registry';
import { deriveBrandPalette } from '@/lib/brand-palette';
import { QrCopyButton } from './QrCopyButton';
import { BusinessCard } from './BusinessCard';
import { TableQrSheet } from './TableQrSheet';

interface Props {
  slug: string;
  publicUrl: string;
  qrTargetUrl: string;
  qrDataUrl: string;
  business: PublicTemplateProps['business'];
}

export function IdentidadContent({ slug, publicUrl, qrTargetUrl, qrDataUrl, business }: Props) {
  const { language } = useSimpleLanguage();
  const getText = (es: string, en: string) => (language === 'es' ? es : en);
  // QR en el tono oscuro de la marca (tinta del secundario, derivada si está en Auto): el primario suele ser
  // un color vivo que escanea peor y pesa demasiado en la tarjeta. La paleta garantiza contraste sobre blanco.
  const qrColor = deriveBrandPalette(business.primary_color, business.secondary_color, business.accent_color).ink;

  // qrDataUrl (server prop) is the plain black fallback shown on first paint — generation
  // is async, so it can't run synchronously during render. Re-generated here in the
  // business's QR color once mounted.
  //
  // Two variants on purpose: `dataUrl` is the plain QR, used inside BusinessCard — that
  // card already surrounds the QR with the logo and business name, so branding the QR
  // itself there would just duplicate them. `brandedDataUrl` is logo+name-on-QR, used for
  // the standalone "Tu código QR" panel/download, which has to work printed on its own
  // with no surrounding card giving it context.
  const [dataUrl, setDataUrl] = useState(qrDataUrl);
  const [brandedDataUrl, setBrandedDataUrl] = useState(qrDataUrl);
  const [svgDataUrl, setSvgDataUrl] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    generateQrDataUrl(qrTargetUrl, { darkColor: qrColor }).then((url) => {
      if (!cancelled) setDataUrl(url);
    });
    // errorCorrectionLevel defaults to "H" (30% tolerance), specifically so the centered
    // logo stays scannable.
    generateBrandedQrDataUrl(qrTargetUrl, {
      darkColor: qrColor,
      logoUrl: business.logo_url,
      caption: business.name,
    }).then((url) => {
      if (!cancelled) setBrandedDataUrl(url);
    });
    generateQrSvgDataUrl(qrTargetUrl, { darkColor: qrColor }).then((url) => {
      if (!cancelled) setSvgDataUrl(url);
    });
    return () => {
      cancelled = true;
    };
  }, [qrTargetUrl, qrColor, business.logo_url, business.name]);

  return (
    <>
    <div className="mx-auto max-w-lg px-6 pt-6 lg:max-w-5xl">
      <ModuleIntro
        id="identidad"
        summary={getText(
          'Tu código QR y tu tarjeta de negocio, listos para imprimir o compartir.',
          'Your QR code and business card, ready to print or share.',
        )}
        steps={[
          getText('El QR lleva a tu página pública; ábrela con Ver mi página → para revisarla.', 'The QR leads to your public page; open it with View my page → to check it.'),
          getText('Envía el enlace con Copiar link, o baja el QR con Descargar PNG o Descargar SVG.', 'Send the link with Copy link, or get the QR with Download PNG or Download SVG.'),
          getText('Toca Descargar tarjeta para bajar tu tarjeta con logo, contacto y QR.', 'Tap Download card to get your card with logo, contact info and QR.'),
          ...(business.business_type === 'restaurant'
            ? [getText('En QR por mesa, pon el número de mesas y toca Imprimir / guardar PDF.', 'In Table QR codes, set the number of tables and tap Print / save as PDF.')]
            : []),
        ]}
      />
    </div>
    <div className="mx-auto flex max-w-lg flex-col items-center gap-10 p-6 lg:max-w-5xl lg:flex-row lg:items-start lg:justify-center lg:gap-8">
      <div className="flex w-full flex-col items-center lg:flex-1">
        <h2 className="self-start text-sm font-semibold text-gray-900 dark:text-white">
          {getText('Tu código QR', 'Your QR code')}
        </h2>
        <p className="mt-1 self-start text-xs text-gray-500 dark:text-neutral-400">
          {getText(
            'Comparte este código para que tus clientes accedan a tu catálogo.',
            'Share this code so your customers can access your catalog.',
          )}
        </p>

        <div className="mt-6 flex w-full flex-col items-center rounded-2xl border border-gray-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-8 shadow-sm">
          <div className="rounded-xl bg-white p-3 shadow-md">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={brandedDataUrl}
              alt={`${getText('Código QR para', 'QR code for')} ${publicUrl}`}
              width={216}
              className="block"
            />
          </div>

          <p className="mt-5 break-all text-center text-xs text-gray-400 dark:text-neutral-500">
            {publicUrl}
          </p>

          <div className="mt-6 flex w-full flex-col gap-3">
            <a
              href={`/${slug}`}
              target="_blank"
              rel="noopener noreferrer"
              className="block w-full rounded-full border border-gray-200 dark:border-neutral-700 px-4 py-2.5 text-center text-sm font-medium text-gray-700 dark:text-neutral-300 transition hover:bg-gray-100 dark:hover:bg-neutral-800"
            >
              {getText('Ver mi página →', 'View my page →')}
            </a>
            <QrCopyButton text={publicUrl} />
            <div className="flex gap-3">
              <a
                href={brandedDataUrl}
                download={`qr-${slug}.png`}
                className="flex-1 rounded-full bg-gray-100 dark:bg-neutral-800 px-4 py-2.5 text-center text-sm font-medium text-gray-700 dark:text-neutral-200 transition hover:bg-gray-200 dark:hover:bg-neutral-700"
              >
                {getText('Descargar PNG', 'Download PNG')}
              </a>
              <a
                href={svgDataUrl ?? undefined}
                download={`qr-${slug}.svg`}
                aria-disabled={!svgDataUrl}
                className={`flex-1 rounded-full bg-gray-100 dark:bg-neutral-800 px-4 py-2.5 text-center text-sm font-medium text-gray-700 dark:text-neutral-200 transition hover:bg-gray-200 dark:hover:bg-neutral-700 ${
                  svgDataUrl ? '' : 'pointer-events-none opacity-50'
                }`}
              >
                {getText('Descargar SVG', 'Download SVG')}
              </a>
            </div>
          </div>
        </div>
      </div>

      <div className="flex w-full flex-col items-center lg:flex-1">
        <h2 className="self-start text-sm font-semibold text-gray-900 dark:text-white">
          {getText('Tarjeta de negocio', 'Business card')}
        </h2>
        <p className="mt-1 self-start text-xs text-gray-500 dark:text-neutral-400">
          {getText(
            'Una tarjeta lista para compartir con tu logo, contacto y QR.',
            'A ready-to-share card with your logo, contact info and QR.',
          )}
        </p>
        <div className="mt-6 flex w-full justify-center">
          <BusinessCard business={business} qrDataUrl={dataUrl} />
        </div>
      </div>
    </div>
    {business.business_type === 'restaurant' && (
      <TableQrSheet
        publicUrl={publicUrl}
        businessName={business.name}
        logoUrl={business.logo_url}
        primaryColor={qrColor}
      />
    )}
    </>
  );
}
