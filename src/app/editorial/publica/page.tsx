"use client";
import { useEffect, useState } from "react";
import { useTranslation, useSimpleLanguage } from "@/hooks/useSimpleLanguage";
import { EDITORIAL_ASSISTED_PRICE_DISPLAY } from "@/config/editorial-pricing";
import { useEditorialCatalog } from "@/hooks/useEditorialCatalog";

const assistedBulletKeys = [
  'publica.assisted.b1',
  'publica.assisted.b2',
  'publica.assisted.b3',
  'publica.assisted.b4',
  'publica.assisted.b5',
  'publica.assisted.b6',
];

const curatedBulletKeys = [
  'publica.curated.b1',
  'publica.curated.b2',
  'publica.curated.b3',
  'publica.curated.b4',
  'publica.curated.b5',
];

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8080";

/** Paquete de publicación asistida: un extra de plataforma con clave "editorial-…" que el dueño crea en /ops/precios. */
interface Package {
  key: string;
  name: { es: string; en: string };
  desc: { es: string; en: string };
  price: number;
  unit: string;
}

export default function PublicaPage() {
  const { t } = useTranslation();
  // Correo de manuscritos del sello de /editorial (su página de sello); sin sello configurado, el de MaalCa.
  const { imprint } = useEditorialCatalog();
  const mail = imprint?.submissionsEmail || "editorial@maalca.com";
  const { language } = useSimpleLanguage();
  const L = (v: { es: string; en: string }) => (language === "en" ? v.en || v.es : v.es || v.en);

  // Paquetes y precios desde /ops/precios; sin paquetes se queda el Track Asistido de precio único.
  const [packages, setPackages] = useState<Package[]>([]);
  const [translation, setTranslation] = useState<Package | null>(null);
  useEffect(() => {
    let cancelled = false;
    fetch(`${API_BASE}/api/public/platform-addons`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data: Package[] | null) => {
        if (!cancelled && Array.isArray(data)) {
          const editorial = data.filter((a) => a.key.startsWith("editorial-"));
          setPackages(editorial.filter((a) => a.unit === "OneTime"));
          setTranslation(editorial.find((a) => a.unit === "Per1000Words") ?? null);
        }
      })
      .catch(() => { /* sin API: Track Asistido de respaldo */ });
    return () => { cancelled = true; };
  }, []);
  const fromPrice = packages.length ? Math.min(...packages.map((p) => p.price)) : null;

  return (
    <main className="min-h-screen bg-background text-foreground">
      {/* Hero */}
      <section className="py-16 md:py-24 bg-stone-50 dark:bg-stone-950">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <p className="text-sm font-medium text-amber-600 dark:text-amber-500 uppercase tracking-widest mb-4">
            {t('publica.eyebrow')}
          </p>
          <h1 className="font-serif text-4xl md:text-5xl font-bold text-stone-900 dark:text-stone-100 mb-6 leading-tight">
            {t('publica.hero.title')}
            <span className="block text-amber-600 dark:text-amber-400">
              {t('editorial.tracks.title')}.
            </span>
          </h1>
          <p className="text-lg text-stone-600 dark:text-stone-400 leading-relaxed">
            {t('publica.hero.subtitle')}
          </p>
        </div>
      </section>

      {/* Tracks */}
      <section className="py-16 bg-white dark:bg-stone-900">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            {/* Track Asistido */}
            <div className="rounded-2xl border-2 border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-8">
              <div className="mb-6">
                <p className="text-xs font-semibold text-amber-600 dark:text-amber-500 uppercase tracking-widest mb-2">
                  {t('editorial.track.assisted.title')}
                </p>
                <p className="font-serif text-3xl font-bold text-stone-900 dark:text-stone-100">
                  {fromPrice !== null ? `${language === "en" ? "From" : "Desde"} $${fromPrice.toLocaleString("en-US")} USD` : EDITORIAL_ASSISTED_PRICE_DISPLAY}
                </p>
                <p className="text-sm text-stone-500 dark:text-stone-500 mt-1">
                  {t('publica.assisted.payment')}
                </p>
              </div>
              <p className="text-stone-700 dark:text-stone-300 mb-6 leading-relaxed">
                {t('publica.assisted.desc')}
              </p>
              <ul className="space-y-3 mb-8">
                {assistedBulletKeys.map((k) => (
                  <li key={k} className="flex items-start gap-2.5 text-sm text-stone-700 dark:text-stone-300">
                    <span className="text-amber-500 mt-0.5 flex-shrink-0">✓</span>
                    {t(k)}
                  </li>
                ))}
              </ul>
              <a
                href={`mailto:${mail}?subject=Track Asistido — quiero publicar`}
                className="block w-full text-center bg-amber-600 hover:bg-amber-700 text-white font-semibold py-3 px-6 rounded-xl transition-colors"
              >
                {t('publica.assisted.cta')}
              </a>
            </div>

            {/* Track Curado */}
            <div className="rounded-2xl border-2 border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 p-8">
              <div className="mb-6">
                <p className="text-xs font-semibold text-stone-500 dark:text-stone-400 uppercase tracking-widest mb-2">
                  {t('editorial.track.curated.title')}
                </p>
                <p className="font-serif text-3xl font-bold text-stone-900 dark:text-stone-100">
                  {t('editorial.track.curated.price')}
                </p>
                <p className="text-sm text-stone-500 dark:text-stone-500 mt-1">
                  {t('publica.curated.payment')}
                </p>
              </div>
              <p className="text-stone-700 dark:text-stone-300 mb-6 leading-relaxed">
                {t('publica.curated.desc')}
              </p>
              <ul className="space-y-3 mb-8">
                {curatedBulletKeys.map((k) => (
                  <li key={k} className="flex items-start gap-2.5 text-sm text-stone-700 dark:text-stone-300">
                    <span className="text-stone-400 mt-0.5 flex-shrink-0">✓</span>
                    {t(k)}
                  </li>
                ))}
              </ul>
              <a
                href={`mailto:${mail}?subject=Track Curado — envío de manuscrito`}
                className="block w-full text-center border-2 border-stone-800 dark:border-stone-300 text-stone-800 dark:text-stone-300 hover:bg-stone-800 dark:hover:bg-stone-300 hover:text-white dark:hover:text-stone-900 font-semibold py-3 px-6 rounded-xl transition-colors"
              >
                {t('publica.curated.cta')}
              </a>
            </div>
          </div>

          {packages.length > 0 && (
            <div id="paquetes" className="mt-12">
              <h2 className="font-serif text-2xl font-bold text-stone-900 dark:text-stone-100 text-center mb-2">
                {language === "en" ? "Assisted publishing packages" : "Paquetes de publicación asistida"}
              </h2>
              <p className="text-center text-sm text-stone-500 dark:text-stone-400 mb-8">
                {language === "en"
                  ? "One-time payment. Your rights and your royalties stay yours."
                  : "Pago único. Los derechos y las regalías siguen siendo tuyos."}
              </p>
              <div className={`grid grid-cols-1 gap-6 ${packages.length >= 3 ? "md:grid-cols-3" : "md:grid-cols-2"}`}>
                {packages.map((p) => {
                  const lines = L(p.desc).split("\n").map((x) => x.replace(/^[-•✓]\s*/, "").trim()).filter(Boolean);
                  return (
                    <div key={p.key} className="flex flex-col rounded-2xl border-2 border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-6">
                      <p className="text-xs font-semibold text-amber-600 dark:text-amber-500 uppercase tracking-widest mb-2">{L(p.name)}</p>
                      <p className="font-serif text-3xl font-bold text-stone-900 dark:text-stone-100">${p.price.toLocaleString("en-US")}</p>
                      <p className="text-xs text-stone-500 mt-1 mb-4">{language === "en" ? "one-time" : "pago único"}</p>
                      <ul className="space-y-2 mb-6 flex-1">
                        {lines.map((x) => (
                          <li key={x} className="flex items-start gap-2 text-sm text-stone-700 dark:text-stone-300">
                            <span className="text-amber-500 mt-0.5 flex-shrink-0">✓</span>
                            {x}
                          </li>
                        ))}
                      </ul>
                      <a
                        href={`mailto:${mail}?subject=${encodeURIComponent(`${L(p.name)} — ${language === "en" ? "I want to publish" : "quiero publicar"}`)}`}
                        className="block w-full text-center bg-amber-600 hover:bg-amber-700 text-white font-semibold py-3 px-6 rounded-xl transition-colors"
                      >
                        {language === "en" ? "I want this package" : "Quiero este paquete"}
                      </a>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {translation && (
            <div className="mt-8 rounded-2xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 p-6 md:flex md:items-center md:justify-between md:gap-6">
              <div>
                <p className="text-xs font-semibold text-amber-600 dark:text-amber-500 uppercase tracking-widest mb-1">{L(translation.name)}</p>
                <p className="text-sm text-stone-700 dark:text-stone-300 whitespace-pre-line">{L(translation.desc)}</p>
              </div>
              <div className="mt-4 md:mt-0 md:text-right flex-shrink-0">
                <p className="font-serif text-2xl font-bold text-stone-900 dark:text-stone-100">${translation.price.toLocaleString("en-US")}</p>
                <p className="text-xs text-stone-500">{language === "en" ? "per 1,000 words" : "por cada 1,000 palabras"}</p>
                <a href={`mailto:${mail}?subject=${encodeURIComponent(L(translation.name))}`} className="mt-2 inline-block text-sm font-semibold text-amber-600 hover:underline">
                  {language === "en" ? "Request a quote →" : "Pedir cotización →"}
                </a>
              </div>
            </div>
          )}

          <p className="text-center text-sm text-stone-400 dark:text-stone-600 mt-8">
            {t('publica.contact')}{' '}
            <a href={`mailto:${mail}`} className="text-amber-600 hover:underline">
              {mail}
            </a>
          </p>
        </div>
      </section>
    </main>
  );
}
