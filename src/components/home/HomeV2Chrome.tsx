"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { createBrowserClient } from "@supabase/ssr";
import SimpleLanguageToggle from "@/components/ui/SimpleLanguageToggle";

// Header y footer propios de la home nueva. El header y el footer globales (components/layout) se ocultan
// cuando la página trae [data-home-v2]: llevan a /casos, /docs y anclas de la home vieja que aquí no existen.
// Sin vitrina de clientes: solo producto, tipos de negocio, facturación fiscal (si está visible) y precios.

type Tx = (key: string) => string;

const NAV_LINK = "rounded-lg px-3 py-2 text-[15px] font-medium text-[#DCE3F7] transition-colors hover:text-white";

function useSignedIn(): boolean {
  const [signedIn, setSignedIn] = useState(false);
  useEffect(() => {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !key) return;
    const supabase = createBrowserClient(url, key);
    supabase.auth.getSession().then(({ data }) => setSignedIn(!!data.session));
    const { data } = supabase.auth.onAuthStateChange((_e, session) => setSignedIn(!!session));
    return () => data.subscription.unsubscribe();
  }, []);
  return signedIn;
}

export function HomeHeader({ tx, showFiscal }: { tx: Tx; showFiscal: boolean }) {
  const [open, setOpen] = useState(false);
  const signedIn = useSignedIn();

  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [open]);

  const links = [
    { href: "#producto", label: tx("home.v2.nav.product") },
    { href: "#tipos", label: tx("home.v2.nav.types") },
    ...(showFiscal ? [{ href: "#fiscal", label: tx("home.v2.nav.fiscal") }] : []),
    { href: "/servicios", label: tx("home.v2.nav.pricing") },
  ];
  const account = signedIn
    ? { href: "/me", label: tx("home.v2.nav.account") }
    : { href: "/login", label: tx("home.v2.nav.login") };

  return (
    <header className="sticky top-0 z-50 border-b border-[#1B2445] bg-[#0B1020]/95 backdrop-blur">
      <div className="mx-auto flex h-16 w-full max-w-[1200px] items-center justify-between gap-4 px-5 md:h-[72px] md:px-8">
        <Link href="/" className="flex items-center" aria-label="MaalCa">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo/maalca-full-dark.png" alt="MaalCa" width={808} height={179} className="h-8 w-auto md:h-9" />
        </Link>

        <nav aria-label={tx("home.v2.nav.label")} className="hidden items-center gap-1 lg:flex">
          {links.map((l) => (
            <a key={l.href} href={l.href} className={NAV_LINK}>
              {l.label}
            </a>
          ))}
        </nav>

        <div className="hidden items-center gap-3 lg:flex">
          <SimpleLanguageToggle variant="dark" />
          <Link href={account.href} className={NAV_LINK}>
            {account.label}
          </Link>
          <Link
            href="/onboarding"
            className="inline-flex min-h-[44px] items-center rounded-xl bg-brand-primary px-5 text-[15px] font-bold text-white transition-colors hover:bg-brand-primary-hover"
          >
            {tx("home.v2.nav.create")}
          </Link>
        </div>

        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          aria-controls="home-menu"
          aria-label={open ? tx("home.v2.nav.close") : tx("home.v2.nav.open")}
          className="flex h-11 w-11 items-center justify-center rounded-lg text-white lg:hidden"
        >
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            {open ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
          </svg>
        </button>
      </div>

      {open && (
        <div id="home-menu" className="border-t border-[#1B2445] bg-[#0B1020] lg:hidden">
          <nav aria-label={tx("home.v2.nav.label")} className="mx-auto flex max-w-[1200px] flex-col px-5 py-4">
            {links.map((l) => (
              <a key={l.href} href={l.href} onClick={() => setOpen(false)} className="rounded-lg px-2 py-3 text-lg font-medium text-[#F4F6FF]">
                {l.label}
              </a>
            ))}
            <Link href={account.href} onClick={() => setOpen(false)} className="rounded-lg px-2 py-3 text-lg font-medium text-[#F4F6FF]">
              {account.label}
            </Link>
            <Link
              href="/onboarding"
              onClick={() => setOpen(false)}
              className="mt-3 inline-flex min-h-[48px] items-center justify-center rounded-xl bg-brand-primary px-5 text-base font-bold text-white"
            >
              {tx("home.v2.nav.create")}
            </Link>
            <div className="mt-5">
              <SimpleLanguageToggle variant="dark" />
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}

export function HomeFooter({ tx, showFiscal }: { tx: Tx; showFiscal: boolean }) {
  const col = "flex flex-col gap-2.5";
  const head = "mb-1.5 text-xs font-semibold uppercase tracking-wider text-text-muted";
  const link = "text-sm text-text-secondary transition-colors hover:text-text-primary";
  return (
    <footer className="border-t border-border bg-surface py-12">
      <div className="mx-auto grid w-full max-w-[1200px] grid-cols-2 gap-8 px-5 md:grid-cols-4 md:px-8">
        <div className="col-span-2 md:col-span-1">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo/maalca-full-light.png" alt="MaalCa" width={810} height={175} className="h-8 w-auto dark:hidden" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo/maalca-full-dark.png" alt="MaalCa" width={808} height={179} className="hidden h-8 w-auto dark:block" />
          <p className="mt-4 max-w-[260px] text-sm text-text-secondary">{tx("home.v2.footer.tagline")}</p>
        </div>
        <div className={col}>
          <p className={head}>{tx("home.v2.footer.product")}</p>
          <a href="#producto" className={link}>{tx("home.v2.nav.product")}</a>
          <a href="#tipos" className={link}>{tx("home.v2.nav.types")}</a>
          {showFiscal && <a href="#fiscal" className={link}>{tx("home.v2.nav.fiscal")}</a>}
          <Link href="/servicios" className={link}>{tx("home.v2.nav.pricing")}</Link>
        </div>
        <div className={col}>
          <p className={head}>{tx("home.v2.footer.company")}</p>
          <Link href="/contacto" className={link}>{tx("home.v2.footer.contact")}</Link>
          <Link href="/privacidad" className={link}>{tx("home.v2.footer.privacy")}</Link>
          <Link href="/terminos" className={link}>{tx("home.v2.footer.terms")}</Link>
        </div>
        <div className={col}>
          <p className={head}>{tx("home.v2.footer.connect")}</p>
          <a href="mailto:hello@maalca.com" className={link}>hello@maalca.com</a>
          <a href="https://www.instagram.com/maalca_llc" target="_blank" rel="noopener noreferrer" className={link}>Instagram</a>
        </div>
      </div>
      <p className="mx-auto mt-10 w-full max-w-[1200px] px-5 text-xs text-text-muted md:px-8">
        {tx("home.v2.footer.made")} · © {new Date().getFullYear()} MaalCa LLC
      </p>
    </footer>
  );
}
