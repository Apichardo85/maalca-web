'use client';
// src/components/public/templates/Imprint.tsx
//
// Página pública de un sello editorial (BusinessType.Publisher; hoy, Duende Ediciones). Diseño del lienzo de
// CiriWhispers, tablero "Duende Ediciones — página del sello" (2026-11-30): papel y tinta en Caslon, sobrio para
// vender, con carácter en una franja oscura ("el sello") y en el color de cada colección.
// Orden: entrada (titular de Identidad + la novedad) → novedades y próximamente → colecciones → catálogo con
// filtros → el sello (manifiesto) → autores → publicar con nosotros → pie.
//
// Datos: el catálogo es el de WorkService (sus obras y las de autores con contrato activo; cada obra se lee en la
// página de su autor); manifiesto, colecciones y autores salen de LiteraryService. Una sección sin datos no se
// pinta. Es un override deliberado del tema global, como la plantilla de autor: el sello tiene su propia piel.
import { useMemo, useState } from 'react';
import Link from 'next/link';
import localFont from 'next/font/local';
import type { PublicTemplateProps } from '@/lib/templates/registry';
import { useSimpleLanguage } from '@/hooks/useSimpleLanguage';
import { stripRichTextToPlain } from '@/lib/sanitize-html';
import SimpleLanguageToggle from '@/components/ui/SimpleLanguageToggle';
import { SOCIAL_ICON_BY_TIPO } from '@/components/public/SocialIcons';
import { resolveSocialLinks } from '@/lib/public-contact';
import { WORK_KIND_LABELS, kindLabel, pick, readableLabel, workCover, workTitle, type ImprintCollection, type PublicWorkSummary, type WorkKind } from '@/lib/creator';
import { authorHref } from '@/components/public/creator/CreatorChrome';

const caslonDisplay = localFont({ src: '../../../fonts/libre-caslon-display-latin-400-normal.woff2', weight: '400', variable: '--font-dd-display', display: 'swap' });
const caslonText = localFont({
  src: [
    { path: '../../../fonts/libre-caslon-text-latin-400-normal.woff2', style: 'normal', weight: '400' },
    { path: '../../../fonts/libre-caslon-text-latin-400-italic.woff2', style: 'italic', weight: '400' },
  ],
  variable: '--font-dd-text',
  display: 'swap',
});
const inter = localFont({ src: '../../../fonts/inter-latin-wght-normal.woff2', weight: '100 900', variable: '--font-dd-ui', display: 'swap' });

const DD = {
  paper: '#F6F3EC',
  paperDeep: '#EFEBE2',
  card: '#FFFFFF',
  coverBed: '#E9E3D6',
  ink: '#17161A',
  text: '#3A3740',
  muted: '#4A4650',
  faint: '#6B6672',
  line: '#DED8CB',
  field: '#CFC8B8',
  dashed: '#B9B1A0',
  onInk: '#DCD6CA',
  onInkMuted: '#A9A296',
  accentOnInk: '#D9AE6B',
  defaultAccent: '#7A4E16',
} as const;
const F = {
  display: 'var(--font-dd-display), "Libre Caslon Display", Georgia, serif',
  text: 'var(--font-dd-text), "Libre Caslon Text", Georgia, serif',
  ui: 'var(--font-dd-ui), Inter, system-ui, sans-serif',
} as const;

const wrap = { maxWidth: 1240, margin: '0 auto', padding: '88px 24px' } as const;
const h2 = { margin: 0, fontFamily: F.display, fontWeight: 400, fontSize: 'clamp(34px, 4vw, 44px)', lineHeight: 1.08 } as const;
const kicker = { fontFamily: F.ui, fontSize: 12, fontWeight: 600, letterSpacing: '0.16em', textTransform: 'uppercase' } as const;

/** Acento (ocre por defecto) del color primario de Identidad; solo hex de 6 dígitos y oscuro para leerse sobre papel. */
function imprintAccent(primary?: string | null): string {
  if (!primary || !/^#[0-9a-f]{6}$/i.test(primary)) return DD.defaultAccent;
  const n = parseInt(primary.slice(1), 16);
  const lum = (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
  return lum < 0.5 ? primary : DD.defaultAccent;
}

/** "Duende Ediciones" → "Duende" grande y "EDICIONES" espaciado. Un nombre de una palabra queda entero. */
function splitName(name: string): { main: string; sub: string | null } {
  const parts = name.trim().split(/\s+/);
  return parts.length > 1 ? { main: parts[0], sub: parts.slice(1).join(' ') } : { main: name, sub: null };
}

function splitDescription(html?: string | null): { headline: string | null; rest: string | null } {
  const plain = stripRichTextToPlain(html ?? '').replace(/\s+/g, ' ').trim();
  if (!plain) return { headline: null, rest: null };
  const m = plain.match(/^(.{8,140}?[.!?…])\s+(.+)$/);
  return m ? { headline: m[1], rest: m[2] } : { headline: plain.length <= 140 ? plain : null, rest: plain.length <= 140 ? null : plain };
}

export function ImprintTemplate({ business, items }: PublicTemplateProps) {
  const { language } = useSimpleLanguage();
  const lang: 'es' | 'en' = language === 'es' ? 'es' : 'en';
  const t = (es: string, en: string) => (lang === 'es' ? es : en);
  const accent = imprintAccent(business.primary_color);

  const works = business.works ?? [];
  const literary = business.literary ?? null;
  const collections = literary?.collections ?? [];
  const authors = literary?.authors ?? [];
  const manifesto = pick(lang, literary?.manifesto, literary?.manifestoEn);
  const submissions = pick(lang, literary?.submissionsText, literary?.submissionsTextEn);
  const submissionsEmail = literary?.submissionsEmail ?? null;

  const catalogWorks = works.filter((w) => !w.upcoming);
  const upcoming = works.filter((w) => w.upcoming);
  const hero = catalogWorks.find((w) => w.featured) ?? catalogWorks[0] ?? null;
  const news = [...catalogWorks.filter((w) => w.id !== hero?.id).slice(0, 3), ...upcoming].slice(0, 4);
  const workHref = (w: PublicWorkSummary) => authorHref(w.authorSlug || business.slug, `/obras/${w.slug}`);
  const collectionOf = (w: PublicWorkSummary) => collections.find((c) => c.id === w.collectionId) ?? null;
  const [collectionFilter, setCollectionFilter] = useState('');

  const description = lang === 'en' && business.descriptionEn ? business.descriptionEn : business.description;
  const { headline, rest } = splitDescription(description);
  const name = splitName(business.name);
  const services = items.filter((i) => (i.status == null || i.status.toLowerCase() === 'active') && !i.is_demo);
  const social = resolveSocialLinks({ canales: business.canales });
  const contactEmail = submissionsEmail ?? business.contactEmail ?? null;

  return (
    <div
      className={`${caslonDisplay.variable} ${caslonText.variable} ${inter.variable} dd-root`}
      style={{ fontFamily: F.text, color: DD.ink, backgroundColor: DD.paper, minHeight: '100vh', ['--dd-accent' as string]: accent }}
    >
      <style>{`
.dd-root a{color:inherit}
.dd-root .dd-btn{display:inline-flex;align-items:center;justify-content:center;min-height:48px;text-decoration:none;padding:0 26px;border-radius:4px;font-family:${F.ui};font-size:15px;font-weight:500;transition:opacity .15s}
.dd-root .dd-btn:hover{opacity:.88}
.dd-root .dd-link{color:var(--dd-accent);text-decoration:none;font-family:${F.ui};font-weight:500}
.dd-root .dd-link:hover{text-decoration:underline}
.dd-root :focus-visible{outline:2px solid var(--dd-accent);outline-offset:3px}
`}</style>

      {/* ── Barra ───────────────────────────────────────────────── */}
      <header style={{ borderBottom: `1px solid ${DD.line}` }}>
        <nav aria-label={t('Principal', 'Main')} style={{ maxWidth: 1240, margin: '0 auto', padding: '16px 24px', display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}>
          <Link href={authorHref(business.slug)} style={{ display: 'flex', alignItems: 'center', gap: 14, textDecoration: 'none' }}>
            {business.logo_url && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={business.logo_url} alt="" width={46} height={46} style={{ width: 46, height: 46, objectFit: 'contain' }} />
            )}
            <Wordmark name={name} size={28} />
          </Link>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 24, fontFamily: F.ui, fontSize: 15 }}>
            {catalogWorks.length > 0 && <a href="#catalogo" style={{ textDecoration: 'none', padding: '12px 0' }}>{t('Catálogo', 'Catalog')}</a>}
            {collections.length > 0 && <a href="#colecciones" style={{ textDecoration: 'none', padding: '12px 0' }}>{t('Colecciones', 'Collections')}</a>}
            {authors.length > 0 && <a href="#autores" style={{ textDecoration: 'none', padding: '12px 0' }}>{t('Autores', 'Authors')}</a>}
            {manifesto && <a href="#sello" style={{ textDecoration: 'none', padding: '12px 0' }}>{t('El sello', 'About')}</a>}
            {(submissions || contactEmail) && <a href="#publicar" style={{ textDecoration: 'none', padding: '12px 0' }}>{t('Publicar', 'Submit')}</a>}
            <SimpleLanguageToggle />
          </div>
        </nav>
      </header>

      {/* ── Entrada ─────────────────────────────────────────────── */}
      <section>
        <div style={{ ...wrap, paddingTop: 96, paddingBottom: 104, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 360px), 1fr))', gap: 72, alignItems: 'center' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 28 }}>
            <span style={{ ...kicker, fontSize: 13, letterSpacing: '0.18em', color: accent }}>{t('Sello editorial', 'Publisher')}</span>
            <h1 style={{ margin: 0, fontFamily: F.display, fontWeight: 400, fontSize: 'clamp(44px, 6vw, 76px)', lineHeight: 1.02 }}>{headline ?? business.name}</h1>
            {rest && <p style={{ margin: 0, fontSize: 20, lineHeight: 1.7, color: DD.text, maxWidth: 540 }}>{rest}</p>}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
              {catalogWorks.length > 0 && <a href="#catalogo" className="dd-btn" style={{ background: DD.ink, color: DD.paper }}>{t('Ver el catálogo', 'Browse the catalog')}</a>}
              {manifesto && <a href="#sello" className="dd-btn" style={{ border: `1px solid ${DD.ink}`, color: DD.ink }}>{t('Conocer el sello', 'About the imprint')}</a>}
            </div>
          </div>
          {hero && (
            <Link href={workHref(hero)} style={{ display: 'flex', flexDirection: 'column', gap: 16, textDecoration: 'none', width: '100%', maxWidth: 360, justifySelf: 'center' }}>
              <div style={{ background: DD.coverBed, padding: '36px 40px 40px', display: 'flex', justifyContent: 'center' }}>
                <Cover work={hero} lang={lang} shadow="0 24px 48px rgba(23,22,26,.35)" />
              </div>
              <span style={{ ...kicker, color: accent }}>{t('Novedad', 'New')}</span>
              <span style={{ fontFamily: F.display, fontSize: 30, lineHeight: 1.1 }}>{workTitle(hero, lang)}</span>
              <span style={{ fontFamily: F.ui, fontSize: 15, color: DD.muted }}>
                {[hero.authorName, kindLabel(hero.kind, lang), hero.readableNow !== 'none' ? readableLabel(hero, lang) : null].filter(Boolean).join(' · ')}
              </span>
            </Link>
          )}
        </div>
      </section>

      {/* ── Novedades y próximamente ────────────────────────────── */}
      {news.length > 0 && (
        <section style={{ borderTop: `1px solid ${DD.line}` }}>
          <div style={{ ...wrap, display: 'flex', flexDirection: 'column', gap: 36 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'baseline', gap: 16 }}>
              <h2 style={h2}>{upcoming.length > 0 ? t('Novedades y próximamente', 'New and coming soon') : t('Novedades', 'New')}</h2>
              {catalogWorks.length > 0 && <a href="#catalogo" className="dd-link" style={{ fontSize: 15 }}>{t('Todo el catálogo →', 'Full catalog →')}</a>}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 210px), 1fr))', gap: 32 }}>
              {news.map((w) => {
                const tag = w.upcoming ? t('Próximamente', 'Coming soon') : (w.languages?.length ?? 1) > 1 ? t('En español e inglés', 'Spanish & English') : kindLabel(w.kind, lang);
                const body = (
                  <>
                    <Cover work={w} lang={lang} shadow="0 12px 28px rgba(23,22,26,.22)" />
                    <span style={{ ...kicker, color: accent }}>{tag}</span>
                    <span style={{ fontFamily: F.display, fontSize: 22, lineHeight: 1.15 }}>{workTitle(w, lang)}</span>
                    {w.authorName && <span style={{ fontFamily: F.ui, fontSize: 14, color: DD.muted }}>{w.authorName}</span>}
                  </>
                );
                const style = { display: 'flex', flexDirection: 'column', gap: 12, textDecoration: 'none' } as const;
                return w.upcoming ? <div key={w.id} style={style}>{body}</div> : <Link key={w.id} href={workHref(w)} style={style}>{body}</Link>;
              })}
            </div>
          </div>
        </section>
      )}

      {/* ── Colecciones ─────────────────────────────────────────── */}
      {collections.length > 0 && (
        <section id="colecciones" style={{ background: DD.paperDeep, borderTop: `1px solid ${DD.line}` }}>
          <div style={{ ...wrap, display: 'flex', flexDirection: 'column', gap: 36 }}>
            <h2 style={h2}>{t('Colecciones', 'Collections')}</h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))', gap: 24 }}>
              {collections.map((c) => (
                <CollectionCard key={c.id} c={c} lang={lang} accent={accent} onPick={() => setCollectionFilter(c.id)} />
              ))}
            </div>
          </div>
        </section>
      )}

      {/* ── Catálogo ────────────────────────────────────────────── */}
      {catalogWorks.length > 0 && (
        <Catalog works={catalogWorks} collections={collections} collectionOf={collectionOf} workHref={workHref} lang={lang} collection={collectionFilter} setCollection={setCollectionFilter} />
      )}

      {/* ── El sello ────────────────────────────────────────────── */}
      {manifesto && (
        <section id="sello" style={{ background: DD.ink, color: DD.paper }}>
          <div style={{ ...wrap, paddingTop: 120, paddingBottom: 120, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 340px), 1fr))', gap: 72, alignItems: 'center' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
              <span style={{ ...kicker, fontSize: 13, color: DD.accentOnInk }}>{t('El sello', 'The imprint')}</span>
              <h2 style={{ ...h2, fontSize: 'clamp(40px, 5vw, 56px)' }}>{business.name}</h2>
            </div>
            <p style={{ margin: 0, fontSize: 19, lineHeight: 1.75, color: DD.onInk, whiteSpace: 'pre-line' }}>{manifesto}</p>
          </div>
        </section>
      )}

      {/* ── Autores ─────────────────────────────────────────────── */}
      {authors.length > 0 && (
        <section id="autores">
          <div style={{ ...wrap, display: 'flex', flexDirection: 'column', gap: 36 }}>
            <h2 style={h2}>{t('Autores', 'Authors')}</h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))', gap: 24 }}>
              {authors.map((a) => {
                const img = a.photoUrl || a.logoUrl;
                const inner = (
                  <>
                    {img ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={img} alt="" width={84} height={84} style={{ width: 84, height: 84, borderRadius: '50%', objectFit: 'cover', flex: 'none', background: DD.ink }} />
                    ) : (
                      <span aria-hidden style={{ width: 84, height: 84, borderRadius: '50%', flex: 'none', background: DD.ink, color: DD.paper, display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: F.display, fontSize: 36 }}>{a.name.charAt(0)}</span>
                    )}
                    <span style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 }}>
                      <span style={{ fontFamily: F.display, fontSize: 26 }}>{a.name}</span>
                      <span style={{ fontFamily: F.ui, fontSize: 14, color: DD.muted }}>
                        {a.workCount === 1 ? t('1 título', '1 title') : t(`${a.workCount} títulos`, `${a.workCount} titles`)}
                      </span>
                      {a.slug && <span className="dd-link" style={{ fontSize: 14 }}>{t('Visitar su espacio →', 'Visit their space →')}</span>}
                    </span>
                  </>
                );
                const style = { display: 'flex', gap: 20, alignItems: 'center', padding: 24, background: DD.card, border: `1px solid ${DD.line}`, textDecoration: 'none' } as const;
                return a.slug ? <Link key={a.name} href={authorHref(a.slug)} style={style}>{inner}</Link> : <div key={a.name} style={style}>{inner}</div>;
              })}
            </div>
          </div>
        </section>
      )}

      {/* ── Publicar con nosotros ───────────────────────────────── */}
      {(submissions || services.length > 0) && (
        <section id="publicar" style={{ background: DD.paperDeep, borderTop: `1px solid ${DD.line}` }}>
          <div style={{ ...wrap, paddingTop: 96, paddingBottom: 96, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 340px), 1fr))', gap: 64 }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
              <h2 style={{ ...h2, fontSize: 'clamp(36px, 4.4vw, 48px)' }}>{t('Publicar con nosotros', 'Publish with us')}</h2>
              {submissions && <p style={{ margin: 0, fontSize: 19, lineHeight: 1.7, color: DD.text, whiteSpace: 'pre-line' }}>{submissions}</p>}
              {contactEmail && (
                <a href={`mailto:${contactEmail}`} className="dd-btn" style={{ alignSelf: 'flex-start', background: DD.ink, color: DD.paper }}>
                  {t('Escribir al sello', 'Write to the imprint')}
                </a>
              )}
            </div>
            {services.length > 0 && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 220px), 1fr))', gap: 20, fontFamily: F.ui, alignContent: 'start' }}>
                {services.map((i) => {
                  const sName = lang === 'en' && i.nameEn ? i.nameEn : i.name;
                  const sDesc = stripRichTextToPlain((lang === 'en' && i.descriptionEn ? i.descriptionEn : i.description) ?? '');
                  return (
                    <div key={i.id} style={{ borderTop: `2px solid ${DD.ink}`, paddingTop: 14, display: 'flex', flexDirection: 'column', gap: 6 }}>
                      <span style={{ fontSize: 16, fontWeight: 600 }}>{sName}</span>
                      {sDesc && <span style={{ fontSize: 14, lineHeight: 1.55, color: DD.muted }}>{sDesc}</span>}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      )}

      {/* ── Pie ─────────────────────────────────────────────────── */}
      <footer style={{ background: DD.ink, color: '#CFC8BC' }}>
        <div style={{ maxWidth: 1240, margin: '0 auto', padding: '48px 24px', display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 24, fontFamily: F.ui, fontSize: 14 }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: 12, color: DD.paper }}>
            {business.logo_url && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={business.logo_url} alt="" width={34} height={34} style={{ width: 34, height: 34, objectFit: 'contain', filter: 'invert(1) brightness(.95)' }} />
            )}
            <span style={{ fontFamily: F.display, fontSize: 20 }}>{business.name}</span>
          </span>
          {social.length > 0 && (
            <span style={{ display: 'flex', gap: 16 }}>
              {social.map((s) => {
                const Icon = SOCIAL_ICON_BY_TIPO[s.tipo];
                return (
                  <a key={s.tipo} href={s.href} target="_blank" rel="noopener noreferrer" aria-label={s.tipo} style={{ display: 'inline-flex', padding: 6 }}>
                    {Icon ? <Icon size={18} /> : s.tipo}
                  </a>
                );
              })}
            </span>
          )}
          <span style={{ display: 'flex', flexWrap: 'wrap', gap: 20 }}>
            {contactEmail && <a href={`mailto:${contactEmail}`}>{t('Contacto', 'Contact')}</a>}
            <span>© {new Date().getFullYear()} {business.name}</span>
          </span>
        </div>
      </footer>
    </div>
  );
}

function Wordmark({ name, size }: { name: { main: string; sub: string | null }; size: number }) {
  return (
    <span style={{ display: 'flex', flexDirection: 'column', lineHeight: 1 }}>
      <span style={{ fontFamily: F.display, fontSize: size, color: DD.ink }}>{name.main}</span>
      {name.sub && (
        <span style={{ fontFamily: F.ui, fontSize: Math.round(size * 0.4), fontWeight: 600, letterSpacing: '0.32em', textTransform: 'uppercase', color: DD.muted, marginTop: 4 }}>{name.sub}</span>
      )}
    </span>
  );
}

/** Portada 2:3; sin portada, una tapa tipográfica (el título en Caslon sobre tinta). */
function Cover({ work, lang, shadow, maxWidth }: { work: PublicWorkSummary; lang: 'es' | 'en'; shadow: string; maxWidth?: number }) {
  const src = workCover(work, lang);
  const box = { width: '100%', maxWidth, aspectRatio: '2 / 3', boxShadow: shadow } as const;
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt="" loading="lazy" style={{ ...box, objectFit: 'cover', display: 'block' }} />;
  }
  return (
    <div aria-hidden style={{ ...box, boxSizing: 'border-box', background: DD.ink, color: DD.paper, padding: '14% 12%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
      <span style={{ fontFamily: F.ui, fontSize: 11, letterSpacing: '0.16em', textTransform: 'uppercase', color: DD.accentOnInk }}>{work.authorName}</span>
      <span style={{ fontFamily: F.display, fontSize: 24, lineHeight: 1.12 }}>{workTitle(work, lang)}</span>
    </div>
  );
}

function CollectionCard({ c, lang, accent, onPick }: { c: ImprintCollection; lang: 'es' | 'en'; accent: string; onPick: () => void }) {
  const t = (es: string, en: string) => (lang === 'es' ? es : en);
  const genre = pick(lang, c.genre, c.genreEn);
  const desc = pick(lang, c.description, c.descriptionEn);
  return (
    <a href="#catalogo" onClick={onPick} style={{ display: 'flex', flexDirection: 'column', textDecoration: 'none', background: '#FBF9F4', border: `1px solid ${DD.line}` }}>
      <div style={{ background: c.color, color: DD.paper, padding: '30px 28px', minHeight: 150, boxSizing: 'border-box', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 16 }}>
        {genre && <span style={{ ...kicker }}>{genre}</span>}
        <span style={{ fontFamily: F.display, fontSize: 34, lineHeight: 1.05 }}>{pick(lang, c.name, c.nameEn)}</span>
      </div>
      <div style={{ padding: '18px 28px 20px', display: 'flex', flexDirection: 'column', gap: 10 }}>
        {desc && <span style={{ fontSize: 15, lineHeight: 1.55, color: DD.text }}>{desc}</span>}
        <span style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontFamily: F.ui, fontSize: 14, color: DD.muted }}>
          <span>{c.workCount === 0 ? t('Próximamente', 'Coming soon') : c.workCount === 1 ? t('1 título', '1 title') : t(`${c.workCount} títulos`, `${c.workCount} titles`)}</span>
          <span style={{ color: accent, fontWeight: 500 }}>{t('Ver en el catálogo →', 'See in the catalog →')}</span>
        </span>
      </div>
    </a>
  );
}

function Catalog({ works, collections, collectionOf, workHref, lang, collection, setCollection }: {
  works: PublicWorkSummary[];
  collections: ImprintCollection[];
  collectionOf: (w: PublicWorkSummary) => ImprintCollection | null;
  workHref: (w: PublicWorkSummary) => string;
  lang: 'es' | 'en';
  /** Filtro de colección: lo comparte con las tarjetas de Colecciones (clic → catálogo filtrado). */
  collection: string;
  setCollection: (id: string) => void;
}) {
  const t = (es: string, en: string) => (lang === 'es' ? es : en);
  const [q, setQ] = useState('');
  const [kind, setKind] = useState<WorkKind | ''>('');
  const [language, setLanguage] = useState<'' | 'es' | 'en'>('');

  const kinds = useMemo(() => Array.from(new Set(works.map((w) => w.kind))), [works]);
  const hasEnglish = works.some((w) => w.languages?.includes('en'));
  const needle = q.trim().toLowerCase();
  const shown = works.filter((w) =>
    (!needle || `${w.title} ${w.titleEn ?? ''} ${w.authorName ?? ''}`.toLowerCase().includes(needle))
    && (!kind || w.kind === kind)
    && (!collection || w.collectionId === collection)
    && (!language || (w.languages ?? ['es']).includes(language)));

  const field = { font: `15px ${F.ui}`, padding: '0 12px', minHeight: 46, border: `1px solid ${DD.field}`, borderRadius: 4, background: '#FFFFFF', color: DD.ink } as const;
  const label = { fontSize: 13, fontWeight: 500, color: DD.muted } as const;

  return (
    <section id="catalogo" style={{ borderTop: `1px solid ${DD.line}` }}>
      <div style={{ ...wrap, display: 'flex', flexDirection: 'column', gap: 32 }}>
        <h2 style={h2}>{t('Catálogo', 'Catalog')}</h2>
        {works.length > 3 || collections.length > 0 || hasEnglish ? (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'flex-end', fontFamily: F.ui }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, flex: '1 1 240px' }}>
              <label htmlFor="dd-q" style={label}>{t('Buscar', 'Search')}</label>
              <input id="dd-q" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('Título o autor', 'Title or author')} style={{ ...field, padding: '0 14px' }} />
            </div>
            {kinds.length > 1 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <label htmlFor="dd-kind" style={label}>{t('Género', 'Genre')}</label>
                <select id="dd-kind" value={kind} onChange={(e) => setKind(e.target.value as WorkKind | '')} style={field}>
                  <option value="">{t('Todos', 'All')}</option>
                  {kinds.map((k) => <option key={k} value={k}>{(WORK_KIND_LABELS[k] ?? WORK_KIND_LABELS.other)[lang]}</option>)}
                </select>
              </div>
            )}
            {collections.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <label htmlFor="dd-col" style={label}>{t('Colección', 'Collection')}</label>
                <select id="dd-col" value={collection} onChange={(e) => setCollection(e.target.value)} style={field}>
                  <option value="">{t('Todas', 'All')}</option>
                  {collections.map((c) => <option key={c.id} value={c.id}>{pick(lang, c.name, c.nameEn)}</option>)}
                </select>
              </div>
            )}
            {hasEnglish && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <label htmlFor="dd-lang" style={label}>{t('Idioma', 'Language')}</label>
                <select id="dd-lang" value={language} onChange={(e) => setLanguage(e.target.value as '' | 'es' | 'en')} style={field}>
                  <option value="">{t('Español e inglés', 'Spanish & English')}</option>
                  <option value="es">{t('Español', 'Spanish')}</option>
                  <option value="en">{t('Inglés', 'English')}</option>
                </select>
              </div>
            )}
          </div>
        ) : null}
        {shown.length === 0 ? (
          <p style={{ margin: 0, fontFamily: F.ui, fontSize: 15, color: DD.muted }}>{t('Nada con esos filtros.', 'Nothing matches those filters.')}</p>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 250px), 1fr))', gap: 28 }}>
            {shown.map((w) => {
              const col = collectionOf(w);
              const buy = w.buyLinks[0] ?? null;
              const langs = (w.languages ?? ['es']).map((l) => (l === 'en' ? t('Inglés', 'English') : t('Español', 'Spanish')));
              return (
                <article key={w.id} style={{ background: '#FFFFFF', border: `1px solid ${DD.line}`, display: 'flex', flexDirection: 'column' }}>
                  {col && <span aria-hidden style={{ height: 6, background: col.color }} />}
                  <Link href={workHref(w)} style={{ background: DD.paperDeep, padding: '28px 40px', display: 'flex', justifyContent: 'center' }}>
                    <Cover work={w} lang={lang} shadow="0 10px 24px rgba(23,22,26,.25)" maxWidth={180} />
                  </Link>
                  <div style={{ padding: 22, display: 'flex', flexDirection: 'column', gap: 10, flex: 1 }}>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, fontFamily: F.ui, fontSize: 12, fontWeight: 500 }}>
                      {[kindLabel(w.kind, lang), ...langs, col ? pick(lang, col.name, col.nameEn) : null].filter(Boolean).map((chip) => (
                        <span key={chip} style={{ background: DD.paperDeep, color: DD.text, padding: '4px 9px', borderRadius: 999 }}>{chip}</span>
                      ))}
                    </div>
                    <Link href={workHref(w)} style={{ fontFamily: F.display, fontSize: 24, lineHeight: 1.15, textDecoration: 'none' }}>{workTitle(w, lang)}</Link>
                    {w.authorName && <span style={{ fontFamily: F.ui, fontSize: 14, color: DD.muted }}>{w.authorName}</span>}
                    <div style={{ marginTop: 'auto', paddingTop: 12, display: 'flex', gap: 8 }}>
                      <Link href={workHref(w)} className="dd-btn" style={{ flex: 1, padding: '0 10px', fontSize: 14, border: `1px solid ${DD.ink}`, color: DD.ink }}>
                        {w.readableNow === 'full' ? t('Leer gratis', 'Read free') : w.readableNow === 'sample' ? t('Leer muestra', 'Read sample') : t('Ver la obra', 'See the work')}
                      </Link>
                      {buy && (
                        <a href={buy.url} target="_blank" rel="noopener noreferrer" className="dd-btn" style={{ flex: 1, padding: '0 10px', fontSize: 14, background: DD.ink, color: DD.paper }}>
                          {buy.label || t('Comprar', 'Buy')}
                        </a>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
        <span style={{ fontFamily: F.ui, fontSize: 13, color: DD.faint }}>
          {t('Cada libro se lee en la página de su autor.', 'Each book is read on its author’s page.')}
        </span>
      </div>
    </section>
  );
}
