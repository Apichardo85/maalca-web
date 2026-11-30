'use client';
// src/components/public/templates/Creator.tsx
//
// Página pública de un autor (BusinessType.Creator). Diseño "noche de punta a punta" (lienzo de diseño de
// CiriWhispers, tablero "Autor — rediseño", 2026-11-30): la noche no se corta; el papel queda para el lector.
// Orden: entrada (frase + emblema, un solo botón) → abierto ahora → el estante → el fragmento → el autor →
// libros y servicios → membresía → cartas → pie ("publicado por" su sello).
//
// Las obras vienen de su tabla (Work, WorkService.cs); la foto, el texto del autor y el fragmento, de la página
// literaria (LiteraryService.cs). Todo el texto literario es del autor: la plantilla no inventa frases, y una
// sección sin datos no se pinta. Un sello (publisher) tiene su propia plantilla: Imprint.tsx.
import { useEffect, useState } from 'react';
import Link from 'next/link';
import type { PublicTemplateProps } from '@/lib/templates/registry';
import { useSimpleLanguage } from '@/hooks/useSimpleLanguage';
import { sanitizeRichText, stripRichTextToPlain } from '@/lib/sanitize-html';
import { formatMoney, kindLabel, pick, readableLabel, workCover, workSynopsis, workTitle, type PublicWorkSummary } from '@/lib/creator';
import { resolveSocialLinks, resolveWhatsAppDigits } from '@/lib/public-contact';
import { useCart } from '@/components/public/cart/useCart';
import { WhatsAppCart } from '@/components/public/cart/WhatsAppCart';
import { MembershipButton, SubscribeForm } from '@/components/public/creator/ReaderForms';
import { CreatorRoot, CW, FONT, creatorAccent, monoNote } from '@/components/public/creator/theme';
import { CreatorFooter, CreatorNav, authorHref } from '@/components/public/creator/CreatorChrome';

const wrap = { maxWidth: 1200, margin: '0 auto', padding: '104px 24px' } as const;
const h2 = { margin: 0, fontFamily: FONT.display, fontWeight: 400, fontSize: 'clamp(34px, 4vw, 46px)', lineHeight: 1.1 } as const;
// La noche tiene tres tonos para separar secciones sin pasar a papel.
const NIGHT_DEEP = '#0F0E12';
const NIGHT_CARD = '#1B1A20';

/** Primera oración como titular y el resto como bajada, ambos del texto que el autor puso en Identidad. */
function splitDescription(html?: string | null): { headline: string | null; rest: string | null } {
  const plain = stripRichTextToPlain(html ?? '').replace(/\s+/g, ' ').trim();
  if (!plain) return { headline: null, rest: null };
  const m = plain.match(/^(.{20,180}?[.!?…])\s+(.+)$/);
  return m ? { headline: m[1], rest: m[2] } : { headline: plain.length <= 180 ? plain : null, rest: plain.length <= 180 ? null : plain };
}

/** Las entidades que deja el texto plano del editor ("Luces &amp; Sombras" → "Luces & Sombras"). */
function decodeEntities(s: string): string {
  return s
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&nbsp;/g, ' ').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
}

/** Sinopsis en una o dos líneas para las tarjetas (texto plano, cortado en palabra). */
function excerpt(html: string | null, max = 170): string | null {
  const plain = decodeEntities(stripRichTextToPlain(html ?? '')).replace(/\s+/g, ' ').trim();
  if (!plain) return null;
  if (plain.length <= max) return plain;
  return plain.slice(0, plain.lastIndexOf(' ', max)) + '…';
}

export function CreatorTemplate({ business, items, capabilities }: PublicTemplateProps) {
  const { language } = useSimpleLanguage();
  const lang: 'es' | 'en' = language === 'es' ? 'es' : 'en';
  const t = (es: string, en: string) => (lang === 'es' ? es : en);
  const accent = creatorAccent(business.primary_color);

  const works = business.works ?? [];
  const literary = business.literary ?? null;
  const workHref = (w: PublicWorkSummary) => authorHref(w.authorSlug || business.slug, `/obras/${w.slug}`);
  const published = works.filter((w) => !w.upcoming);
  const openNow = published.filter((w) => w.readableNow !== 'none');
  // El estante: primero lo que se lee o se compra, luego lo anunciado.
  const shelf = [...published, ...works.filter((w) => w.upcoming)];

  const description = lang === 'en' && business.descriptionEn ? business.descriptionEn : business.description;
  const { headline, rest } = splitDescription(description);
  const emblem = business.cover_image_url || business.logo_url;
  const services = items.filter((i) => i.status == null || i.status.toLowerCase() === 'active').filter((i) => !i.is_demo);
  const currency = business.currency ?? 'USD';

  // Nombre impreso del autor (el de sus libros); sin él, el del espacio.
  const authorName = published.find((w) => w.authorName)?.authorName ?? business.name;
  const bio = pick(lang, literary?.bio, literary?.bioEn);
  const photo = literary?.photoUrl ?? null;
  const fragment = literary?.fragment ? pick(lang, literary.fragment.text, literary.fragment.textEn) : null;
  const fragmentWork = literary?.fragment?.workSlug
    ? { title: pick(lang, literary.fragment.workTitle, literary.fragment.workTitleEn), slug: literary.fragment.workSlug }
    : null;
  const imprint = literary?.imprints?.[0] ?? null;
  const showAuthor = Boolean(bio || photo);

  // Tienda: el mismo carrito y checkout de las demás plantillas (pedido → Stripe Connect del autor o WhatsApp).
  const { cart, addToCart, removeFromCart, clearCart, cartTotal, cartCount } = useCart();
  const [cartOpen, setCartOpen] = useState(false);
  const waDigits = resolveWhatsAppDigits(business);
  const onlinePayments = capabilities.onlinePayments && capabilities.stripeReady !== false;
  const sells = services.some((i) => typeof i.price === 'number' && i.price > 0) && business.ordersEnabled !== false && (onlinePayments || !!waDigits);

  const club = business.readerClub ?? null;
  const price = club?.membershipAvailable && club.monthlyPrice ? formatMoney(club.monthlyPrice, club.currency, lang) : null;
  const benefits = lang === 'en' && club?.benefitsEn ? club.benefitsEn : club?.benefits;
  const pitch = lang === 'en' && club?.lettersPitchEn ? club.lettersPitchEn : club?.lettersPitch;
  const hasClub = Boolean(club?.lettersEnabled || price);

  // La portada se cachea igual para todos; si el lector ya entró, se sabe aquí (cookie httpOnly vía /me)
  // para que "Hacerme miembro" vaya directo al pago sin volver a pedir el correo.
  const [signedIn, setSignedIn] = useState(false);
  useEffect(() => {
    if (!price) return;
    let alive = true;
    fetch(`/api/readers/${encodeURIComponent(business.slug)}/me`)
      .then((r) => { if (alive) setSignedIn(r.ok); })
      .catch(() => {});
    return () => { alive = false; };
  }, [price, business.slug]);

  const author = {
    slug: business.slug,
    name: business.name,
    logoUrl: business.logo_url,
    contactEmail: business.contactEmail,
    canales: business.canales,
  };
  const social = resolveSocialLinks(author);

  return (
    <CreatorRoot accent={accent}>
      <CreatorNav author={author} lang={lang} showLibrary={openNow.length > 0} showReaders={hasClub} showAuthor={showAuthor} />

      {/* ── Entrada ─────────────────────────────────────────────── */}
      <section style={{ maxWidth: 960, margin: '0 auto', padding: '72px 24px 120px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 40, textAlign: 'center' }}>
        {emblem && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={emblem} alt={business.name} style={{ width: '100%', maxWidth: 300, height: 'auto', objectFit: 'contain' }} />
        )}
        <h1 style={{ margin: 0, fontFamily: FONT.display, fontStyle: 'italic', fontWeight: 400, fontSize: 'clamp(36px, 5vw, 54px)', lineHeight: 1.15, color: CW.text }}>
          {headline ?? business.name}
        </h1>
        {rest && <p style={{ margin: 0, fontSize: 19, lineHeight: 1.7, color: CW.muted, maxWidth: 620 }}>{rest}</p>}
        {shelf.length > 0 && (
          <a href={openNow.length > 0 ? '#biblioteca' : '#obras'} className="cw-btn" style={{ background: CW.paper, color: CW.night, fontSize: 17, padding: '16px 30px' }}>
            {openNow.length > 0 ? t('Entrar a leer', 'Start reading') : t('Ver las obras', 'See the works')}
          </a>
        )}
      </section>

      {/* ── Abierto ahora ───────────────────────────────────────── */}
      {openNow.length > 0 && (
        <section id="biblioteca" style={{ borderTop: `1px solid ${CW.line}` }}>
          <div style={{ ...wrap, display: 'flex', flexDirection: 'column', gap: 44 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-end', gap: 16 }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <span style={{ ...monoNote, color: CW.gold }}>{t('abierto ahora', 'open now')}</span>
                <h2 style={h2}>{t('Para leer hoy, sin pagar', 'To read today, for free')}</h2>
              </div>
              <span style={{ fontFamily: FONT.mono, fontSize: 14, color: CW.muted, maxWidth: 380 }}>
                {t('Lo que está abierto cambia. Cuando se cierra, queda la muestra.', 'What is open changes. When it closes, the sample stays.')}
              </span>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 440px), 1fr))', gap: 28 }}>
              {openNow.map((w) => {
                const cover = workCover(w, lang);
                const full = w.readableNow === 'full';
                return (
                  <Link key={w.id} href={workHref(w)} style={{ display: 'flex', flexWrap: 'wrap', gap: 28, padding: 28, background: NIGHT_CARD, border: `1px solid ${CW.lineSoft}`, textDecoration: 'none', color: CW.text }}>
                    {cover && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={cover} alt="" loading="lazy" style={{ width: 150, height: 225, objectFit: 'cover', flex: 'none', boxShadow: '0 18px 40px rgba(0,0,0,.45)' }} />
                    )}
                    <div style={{ flex: '1 1 200px', display: 'flex', flexDirection: 'column', gap: 14, minWidth: 0 }}>
                      <span style={{ alignSelf: 'flex-start', fontFamily: FONT.mono, fontSize: 13, color: CW.night, background: full ? CW.open : CW.gold, padding: '5px 10px', borderRadius: 2 }}>
                        {w.freeUntil ? readableLabel(w, lang) : full ? t('completa · gratis', 'complete · free') : readableLabel(w, lang)}
                      </span>
                      <span style={{ fontFamily: FONT.display, fontSize: 32, lineHeight: 1.1 }}>{workTitle(w, lang)}</span>
                      <span style={{ fontFamily: FONT.mono, fontSize: 14, color: CW.muted }}>{[kindLabel(w.kind, lang), w.year].filter(Boolean).join(' · ')}</span>
                      {excerpt(workSynopsis(w, lang)) && (
                        <span style={{ fontSize: 17, lineHeight: 1.6, color: '#CFC8BC' }}>{excerpt(workSynopsis(w, lang))}</span>
                      )}
                      <span style={{ marginTop: 'auto', fontSize: 16, color: CW.gold }}>
                        {full ? t('Empezar a leer', 'Start reading') : t('Leer el comienzo', 'Read the opening')} →
                      </span>
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* ── El estante ──────────────────────────────────────────── */}
      {shelf.length > 0 && (
        <section id="obras" style={{ background: NIGHT_DEEP, borderTop: `1px solid ${CW.line}`, borderBottom: `1px solid ${CW.line}` }}>
          <div style={{ ...wrap, display: 'flex', flexDirection: 'column', gap: 44 }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <span style={{ ...monoNote, color: CW.gold }}>{t('el estante', 'the shelf')}</span>
              <h2 style={h2}>{t('Todas las obras', 'All the works')}</h2>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 190px), 1fr))', gap: '36px 28px' }}>
              {shelf.map((w) => <ShelfBook key={w.id} work={w} href={w.upcoming ? null : workHref(w)} lang={lang} logoUrl={business.logo_url} />)}
            </div>
          </div>
        </section>
      )}

      {/* ── El fragmento ────────────────────────────────────────── */}
      {fragment && (
        <section aria-label={t('Fragmento', 'Excerpt')}>
          <div style={{ maxWidth: 860, margin: '0 auto', padding: '128px 24px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 28, textAlign: 'center' }}>
            <div style={{ height: 1, width: 64, background: accent }} />
            <p style={{ margin: 0, fontFamily: FONT.display, fontStyle: 'italic', fontSize: 'clamp(24px, 3vw, 34px)', lineHeight: 1.45, color: '#E9E2D6', whiteSpace: 'pre-line' }}>{fragment}</p>
            {fragmentWork?.title && (
              <Link href={authorHref(business.slug, `/obras/${fragmentWork.slug}`)} className="cw-link" style={{ fontFamily: FONT.mono, fontSize: 15 }}>
                — {t('de', 'from')} {fragmentWork.title}
              </Link>
            )}
          </div>
        </section>
      )}

      {/* ── El autor ────────────────────────────────────────────── */}
      {showAuthor && (
        <section id="autor" style={{ borderTop: `1px solid ${CW.line}` }}>
          <div style={{ ...wrap, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 320px), 1fr))', gap: 72, alignItems: 'center' }}>
            {photo && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={photo} alt={authorName} loading="lazy" style={{ width: '100%', aspectRatio: '4 / 5', objectFit: 'cover', filter: 'grayscale(1)', border: `1px solid ${CW.lineSoft}` }} />
            )}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
              <span style={{ ...monoNote, color: CW.gold }}>{t('el autor', 'the author')}</span>
              <h2 style={h2}>{authorName}</h2>
              {bio && <p style={{ margin: 0, fontSize: 19, lineHeight: 1.75, color: '#CFC8BC', whiteSpace: 'pre-line' }}>{bio}</p>}
              {social.length > 0 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 22, fontFamily: FONT.mono, fontSize: 15 }}>
                  {social.map((s) => (
                    <a key={s.tipo} href={s.href} target="_blank" rel="noopener noreferrer" className="cw-link">{s.tipo.toLowerCase()}</a>
                  ))}
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {/* ── Libros y servicios: el catálogo del autor ───────────── */}
      {services.length > 0 && (
        <section id="tienda" style={{ borderTop: `1px solid ${CW.line}` }}>
          <div style={{ ...wrap, display: 'flex', flexDirection: 'column', gap: 40 }}>
            <h2 style={h2}>{t('Libros y servicios', 'Books and services')}</h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 240px), 1fr))', gap: 20 }}>
              {services.map((i) => {
                const name = lang === 'en' && i.nameEn ? i.nameEn : i.name;
                const desc = stripRichTextToPlain((lang === 'en' && i.descriptionEn ? i.descriptionEn : i.description) ?? '');
                return (
                  <div key={i.id} style={{ border: `1px solid #3A3640`, background: NIGHT_CARD, padding: 26, display: 'flex', flexDirection: 'column', gap: 10 }}>
                    {i.category && <span style={{ fontFamily: FONT.mono, fontSize: 14, color: CW.gold }}>{i.category}</span>}
                    <span style={{ fontFamily: FONT.display, fontSize: 26 }}>{name}</span>
                    {desc && <span style={{ fontSize: 15, lineHeight: 1.6, color: CW.muted }}>{desc}</span>}
                    {typeof i.price === 'number' && i.price > 0 && (
                      sells ? (
                        <button
                          type="button"
                          onClick={() => addToCart({ id: i.id, name, price: i.price as number, image: i.imageUrl ?? i.image_url ?? undefined })}
                          style={{ marginTop: 'auto', background: CW.paper, color: CW.night, font: `16px ${FONT.body}`, border: 0, padding: 13, borderRadius: 2, cursor: 'pointer' }}
                        >
                          {formatMoney(i.price, currency, lang)} · {t('Añadir', 'Add')}
                        </button>
                      ) : (
                        <span style={{ marginTop: 'auto', fontFamily: FONT.mono, fontSize: 15 }}>{formatMoney(i.price, currency, lang)}</span>
                      )
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* ── Membresía ───────────────────────────────────────────── */}
      {price && (
        <section id="membresia" style={{ borderTop: `1px solid ${CW.line}` }}>
          <div style={{ ...wrap, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 320px), 1fr))', gap: 64, alignItems: 'center' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
              <span style={{ ...monoNote, color: CW.gold }}>{t('membresía', 'membership')}</span>
              <h2 style={h2}>
                {price} <span style={{ fontSize: '0.55em', color: CW.muted }}>{t('al mes', 'a month')}</span>
              </h2>
              {benefits && (
                <div className="cw-prose" style={{ fontSize: 18, lineHeight: 1.7, color: CW.muted }} dangerouslySetInnerHTML={{ __html: sanitizeRichText(benefits) }} />
              )}
            </div>
            <div style={{ border: `2px solid ${accent}`, padding: 32, display: 'flex', flexDirection: 'column', gap: 16, background: CW.paper, color: CW.ink }}>
              <MembershipButton slug={business.slug} lang={lang} accent={accent} signedIn={signedIn} />
              {!signedIn && (
                <Link href={authorHref(business.slug, '/lectores')} style={{ fontFamily: FONT.mono, fontSize: 14, color: CW.paperFaint }}>
                  {t('¿ya eres miembro? entra', 'already a member? sign in')}
                </Link>
              )}
            </div>
          </div>
        </section>
      )}

      {/* ── Cartas por correo ───────────────────────────────────── */}
      {club?.lettersEnabled && (
        <section id="cartas" style={{ background: NIGHT_CARD, borderTop: `1px solid ${CW.line}` }}>
          <div style={{ maxWidth: 720, margin: '0 auto', padding: '104px 24px', display: 'flex', flexDirection: 'column', gap: 22, textAlign: 'center', alignItems: 'center' }}>
            <span style={{ ...monoNote, color: CW.gold }}>{t('cartas por correo', 'letters by email')}</span>
            <h2 style={{ ...h2, fontStyle: 'italic' }}>{t(`Cartas desde ${business.name}`, `Letters from ${business.name}`)}</h2>
            {pitch && <p style={{ margin: 0, fontSize: 18, lineHeight: 1.7, color: '#CFC8BC', whiteSpace: 'pre-line' }}>{pitch}</p>}
            <div style={{ width: '100%', background: CW.paper, color: CW.ink, padding: '20px 20px 8px', borderRadius: 2 }}>
              <SubscribeForm slug={business.slug} lang={lang} accent={accent} />
            </div>
          </div>
        </section>
      )}

      <CreatorFooter author={author} lang={lang} imprint={imprint} />

      {sells && (
        <WhatsAppCart
          cart={cart}
          clearCart={clearCart}
          addToCart={addToCart}
          removeFromCart={removeFromCart}
          cartTotal={cartTotal}
          cartCount={cartCount}
          whatsappNumber={waDigits ?? ''}
          businessName={business.name}
          slug={business.slug}
          currency={currency}
          onlinePayments={onlinePayments}
          pickupNewCustomerLimit={capabilities.pickupNewCustomerLimit ?? null}
          shippingMethods={capabilities.shippingMethods}
          taxRate={(capabilities.salesTaxRate ?? 0) / 100}
          taxOnShipping={capabilities.salesTaxOnShipping !== false}
          taxState={capabilities.salesTaxState ?? null}
          ordersPaused={business.ordersEnabled === false}
          pickupOrders
          getText={t}
          isOpen={cartOpen}
          onOpenChange={setCartOpen}
        />
      )}
    </CreatorRoot>
  );
}

/** Un libro del estante: la portada, o un lomo tipográfico si aún no tiene; y su estado en una línea. */
function ShelfBook({ work, href, lang, logoUrl }: { work: PublicWorkSummary; href: string | null; lang: 'es' | 'en'; logoUrl?: string | null }) {
  const t = (es: string, en: string) => (lang === 'es' ? es : en);
  const cover = workCover(work, lang);
  const sells = work.buyLinks.length > 0;
  const state = work.upcoming
    ? { text: t('pronto', 'coming soon'), color: CW.gold }
    : work.readableNow === 'full'
      ? { text: readableLabel(work, lang), color: CW.open }
      : work.readableNow === 'sample'
        ? { text: sells ? t('muestra · a la venta', 'sample · for sale') : t('muestra gratis', 'free sample'), color: CW.gold }
        : { text: sells ? t('a la venta', 'for sale') : kindLabel(work.kind, lang), color: sells ? CW.locked : CW.muted };
  const body = (
    <>
      {cover ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={cover} alt="" loading="lazy" style={{ width: '100%', aspectRatio: '2 / 3', objectFit: 'cover', boxShadow: '0 14px 30px rgba(0,0,0,.5)' }} />
      ) : (
        <div aria-hidden style={{ width: '100%', aspectRatio: '2 / 3', boxSizing: 'border-box', border: '1px solid #3A3640', background: NIGHT_CARD, padding: 22, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
          <span style={{ fontFamily: FONT.mono, fontSize: 12, color: '#8C8579' }}>{work.upcoming ? t('en el taller', 'in the workshop') : kindLabel(work.kind, lang)}</span>
          <span style={{ fontFamily: FONT.display, fontStyle: 'italic', fontSize: 24, lineHeight: 1.15, color: CW.textSoft }}>{workTitle(work, lang)}</span>
          {logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={logoUrl} alt="" style={{ width: 28, height: 28, objectFit: 'contain', opacity: 0.6 }} />
          ) : <span />}
        </div>
      )}
      <span style={{ fontFamily: FONT.display, fontSize: 21, lineHeight: 1.2 }}>{workTitle(work, lang)}</span>
      <span style={{ fontFamily: FONT.mono, fontSize: 13, color: state.color }}>{state.text}</span>
    </>
  );
  const style = { display: 'flex', flexDirection: 'column', gap: 12, textDecoration: 'none', color: CW.text } as const;
  return href ? <Link href={href} style={style}>{body}</Link> : <div style={style}>{body}</div>;
}
