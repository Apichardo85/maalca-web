'use client';
// src/components/public/creator/PurchaseView.tsx — página de una compra directa (ver app/[slug]/obras/[work]/compra).
// Mientras Stripe confirma ("pending") se vuelve a pedir la página cada pocos segundos; pagada, descarga por idioma.
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useSimpleLanguage } from '@/hooks/useSimpleLanguage';
import type { CreatorAuthor, WorkPurchaseAccess } from '@/lib/creator';
import { CreatorRoot, CW, FONT, creatorAccent, monoNote } from './theme';
import { CreatorFooter, CreatorNav, authorHref } from './CreatorChrome';

export function PurchaseView({ author, purchase }: { author: CreatorAuthor; purchase: WorkPurchaseAccess }) {
  const { language } = useSimpleLanguage();
  const lang: 'es' | 'en' = language === 'es' ? 'es' : 'en';
  const t = (es: string, en: string) => (lang === 'es' ? es : en);
  const accent = creatorAccent(author.primaryColor);
  const router = useRouter();
  const [tries, setTries] = useState(0);

  // Stripe a veces avisa unos segundos después del regreso: refrescar hasta ~1 minuto.
  useEffect(() => {
    if (purchase.status !== 'pending' || tries >= 20) return;
    const id = setTimeout(() => { setTries((n) => n + 1); router.refresh(); }, 3000);
    return () => clearTimeout(id);
  }, [purchase.status, tries, router]);

  const workPath = authorHref(author.slug, `/obras/${purchase.workSlug}`);
  const label = (l: string) => (l === 'en' ? t('Inglés', 'English') : t('Español', 'Spanish'));

  return (
    <CreatorRoot accent={accent}>
      <CreatorNav author={author} lang={lang} />
      <section style={{ background: CW.paper, color: CW.ink }}>
        <div style={{ maxWidth: 860, margin: '0 auto', padding: '72px 24px 96px', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 48, alignItems: 'start' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <span style={{ ...monoNote, color: accent }}>{t('tu compra', 'your purchase')}</span>
            <h1 style={{ margin: 0, fontFamily: FONT.display, fontWeight: 400, fontSize: 'clamp(34px, 5vw, 52px)', lineHeight: 1.08 }}>{purchase.workTitle}</h1>
            <span style={{ fontStyle: 'italic', fontSize: 19, color: CW.paperText }}>{purchase.authorName}</span>

            {purchase.status === 'pending' && (
              <p role="status" style={{ margin: 0, fontSize: 18, lineHeight: 1.6, color: CW.paperText }}>
                {tries < 20
                  ? t('Estamos confirmando el pago con Stripe…', 'Confirming your payment with Stripe…')
                  : t('El pago todavía no se confirma. Si ya pagaste, el enlace de descarga te llega por correo en unos minutos.',
                    'The payment is not confirmed yet. If you already paid, the download link will arrive by email in a few minutes.')}
              </p>
            )}

            {purchase.status === 'refunded' && (
              <p role="status" style={{ margin: 0, fontSize: 18, lineHeight: 1.6, color: CW.paperText }}>
                {t('Esta compra se reembolsó; la descarga ya no está disponible.', 'This purchase was refunded; the download is no longer available.')}
              </p>
            )}

            {purchase.status === 'paid' && purchase.format === 'print' && (
              <>
                <p style={{ margin: 0, fontSize: 18, lineHeight: 1.6, color: CW.paperText }}>
                  {purchase.buyerName ? t(`Gracias, ${purchase.buyerName}. `, `Thank you, ${purchase.buyerName}. `) : t('Gracias. ', 'Thank you. ')}
                  {purchase.luluStatus === 'SHIPPED'
                    ? t('Tu libro ya va en camino.', 'Your book is on its way.')
                    : purchase.luluStatus === 'IN_PRODUCTION'
                      ? t('Tu libro se está imprimiendo.', 'Your book is being printed.')
                      : purchase.luluStatus === 'CANCELED' || purchase.luluStatus === 'REJECTED'
                        ? t('Hubo un problema con la impresión; quien te lo vendió te va a escribir.', 'There was a problem with printing; the seller will contact you.')
                        : t('Recibimos tu pedido. Se imprime bajo demanda y sale en unos días.', 'We got your order. It is printed on demand and ships in a few days.')}
                </p>
                <span style={{ fontFamily: FONT.mono, fontSize: 13, color: CW.paperFaint }}>
                  {t('Impreso', 'Paperback')} ×{purchase.quantity ?? 1}{purchase.shipCity ? ` → ${purchase.shipCity}${purchase.shipCountry ? `, ${purchase.shipCountry}` : ''}` : ''}
                </span>
                {purchase.trackingUrl && (
                  <a href={purchase.trackingUrl} target="_blank" rel="noopener" className="cw-btn" style={{ background: accent, color: '#FFFFFF', alignSelf: 'flex-start' }}>
                    {t('Rastrear el envío', 'Track shipment')}{purchase.carrier ? ` · ${purchase.carrier}` : ''}
                  </a>
                )}
                <p style={{ margin: 0, fontSize: 15, lineHeight: 1.6, color: CW.paperFaint }}>
                  {t('Te mandamos el rastreo por correo cuando salga.', 'We will email you the tracking when it ships.')}
                </p>
              </>
            )}

            {purchase.status === 'paid' && purchase.downloadToken && (
              <>
                <p style={{ margin: 0, fontSize: 18, lineHeight: 1.6, color: CW.paperText }}>
                  {purchase.buyerName ? t(`Gracias, ${purchase.buyerName}. `, `Thank you, ${purchase.buyerName}. `) : t('Gracias. ', 'Thank you. ')}
                  {t('Tu ejemplar lleva tu nombre en los créditos. También te mandamos este enlace por correo.',
                    'Your copy carries your name on the copyright page. We also emailed you this link.')}
                </p>
                {purchase.languages.length === 0 ? (
                  <p style={{ margin: 0, fontSize: 16, color: CW.paperText }}>
                    {t('El libro se está preparando. Vuelve a este enlace en un rato.', 'The book is being prepared. Come back to this link in a while.')}
                  </p>
                ) : purchase.downloadsLeft <= 0 ? (
                  <p style={{ margin: 0, fontSize: 16, color: CW.paperText }}>
                    {t('Llegaste al tope de descargas. Escríbenos y te lo reenviamos.', 'You reached the download limit. Write to us and we will resend it.')}
                  </p>
                ) : (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
                    {purchase.languages.map((l) => (
                      <a key={l} href={`/api/public/ebook/${encodeURIComponent(purchase.downloadToken!)}/epub?lang=${l}`} className="cw-btn" style={{ background: accent, color: '#FFFFFF' }}>
                        {t('Descargar EPUB', 'Download EPUB')}{purchase.languages.length > 1 ? ` · ${label(l)}` : ''}
                      </a>
                    ))}
                  </div>
                )}
                <span style={{ fontFamily: FONT.mono, fontSize: 13, color: CW.paperFaint }}>
                  {t(`Te quedan ${purchase.downloadsLeft} descargas con este enlace.`, `${purchase.downloadsLeft} downloads left with this link.`)}
                </span>
                <p style={{ margin: 0, fontSize: 15, lineHeight: 1.6, color: CW.paperFaint }}>
                  {t('Para Kindle: abre la app de Kindle o usa "Send to Kindle" con el archivo. En iPhone o iPad se abre con Apple Books.',
                    'For Kindle: use the Kindle app or "Send to Kindle" with the file. On iPhone or iPad it opens in Apple Books.')}
                </p>
              </>
            )}

            <Link href={workPath} style={{ ...monoNote, fontSize: 14, color: CW.paperFaint, textDecoration: 'none' }}>
              ← {t('volver a la obra', 'back to the book')}
            </Link>
          </div>
          {purchase.coverUrl && (
            <div style={{ display: 'flex', justifyContent: 'center' }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={purchase.coverUrl} alt={purchase.workTitle} style={{ width: '100%', maxWidth: 300, height: 'auto', boxShadow: '0 24px 60px rgba(20,19,24,.28)' }} />
            </div>
          )}
        </div>
      </section>
      <CreatorFooter author={author} lang={lang} />
    </CreatorRoot>
  );
}
