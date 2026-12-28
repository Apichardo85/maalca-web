'use client';

// Marco de las páginas de Embarques para el cliente final: encabezado del negocio, idioma y tema. Los neutros son los
// tokens semánticos del sitio; el acento (--eb-*) sale de la marca, con su versión para tema oscuro.
import Link from 'next/link';
import type { ReactNode } from 'react';
import PublicThemeToggle from '@/components/public/PublicThemeToggle';
import SimpleLanguageToggle from '@/components/ui/SimpleLanguageToggle';
import { brandPaletteCss, deriveBrandPalette, deriveDarkBrandPalette } from '@/lib/brand-palette';
import type { PublicBusiness } from '@/lib/pickup-public';

export const accentBtn =
  'inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-[var(--eb-accent)] px-6 text-sm font-semibold text-[var(--eb-on-accent)] disabled:opacity-60';
export const ghostBtn =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-border px-4 text-sm font-semibold text-text-primary hover:bg-surface-muted disabled:opacity-60';
export const panel = 'rounded-2xl border border-border bg-surface p-4 sm:p-5';
// 16 px: con menos, Safari en iPhone hace zoom al tocar el campo.
export const field =
  'mt-1 min-h-12 w-full rounded-xl border border-border bg-surface px-3 py-2.5 text-base text-text-primary placeholder:text-text-muted aria-[invalid=true]:border-red-500 dark:[color-scheme:dark]';

export function PickupShell({ business, children }: { business: PublicBusiness; children: ReactNode }) {
  const css = brandPaletteCss('eb-scope', 'eb', deriveBrandPalette(business.brandColor), deriveDarkBrandPalette(business.brandColor));
  return (
    <div className="eb-scope min-h-screen bg-background text-text-primary">
      <style dangerouslySetInnerHTML={{ __html: css }} />
      <header className="border-b border-border bg-surface">
        <div className="mx-auto flex max-w-xl items-center justify-between gap-3 px-4 py-3">
          <Link href={`/${business.slug}`} className="flex min-w-0 items-center gap-3">
            {business.logoUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={business.logoUrl} alt="" className="h-10 w-10 shrink-0 rounded-lg bg-white object-contain" />
            )}
            <span className="truncate font-bold">{business.name}</span>
          </Link>
          <div className="flex shrink-0 items-center gap-2">
            <SimpleLanguageToggle />
            <PublicThemeToggle />
          </div>
        </div>
      </header>
      {children}
    </div>
  );
}
