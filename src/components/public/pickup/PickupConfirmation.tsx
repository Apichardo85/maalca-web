'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { StoreAccountSheet } from '@/components/public/StoreAccountSheet';
import { useSimpleLanguage } from '@/hooks/useSimpleLanguage';
import { useStoreAccount } from '@/lib/store-account';
import { moneyFormat, type PendingClaim, type PublicBusiness } from '@/lib/pickup-public';
import { NotifyOptIn } from './NotifyOptIn';
import { accentBtn, ghostBtn, panel } from './PickupShell';
import { usePickupClaims } from './usePickupClaims';

interface Props {
  business: PublicBusiness;
  result: PendingClaim;
  /** Volvió de iniciar sesión: la hoja de cuenta se abre sola para terminar el registro. */
  openAccount: boolean;
  /** El correo que escribió en el formulario: prellena el aviso, no lo activa solo. */
  email?: string;
  onAnother: () => void;
}

export function PickupConfirmation({ business, result, openAccount, email, onAnother }: Props) {
  const { language } = useSimpleLanguage();
  const getText = (es: string, en: string) => (language === 'es' ? es : en);
  const money = moneyFormat(business.currency);
  const account = useStoreAccount(business.slug, true);
  const claimed = usePickupClaims(business.slug, account, result.claimToken).find((c) => c.trackingToken === result.trackingToken);
  const [sheet, setSheet] = useState(openAccount);
  const [copied, setCopied] = useState(false);
  const path = `/t/${result.trackingToken}`;
  const total = claimed?.estimatedTotal ?? result.estimatedTotal;
  const saves = result.registeredTotal !== null && result.registeredTotal < result.estimatedTotal;

  // Al quedar la solicitud en su cuenta ya no hay nada más que hacer en la hoja.
  useEffect(() => {
    if (claimed) setSheet(false);
  }, [claimed]);

  async function share() {
    const url = `${window.location.origin}${path}`;
    const text = getText(`Mi envío ${result.displayCode} con ${business.name}`, `My shipment ${result.displayCode} with ${business.name}`);
    try {
      if (navigator.share) await navigator.share({ title: text, text, url });
      else {
        await navigator.clipboard.writeText(url);
        setCopied(true);
      }
    } catch {
      /* cerró el menú de compartir */
    }
  }

  return (
    <main className="mx-auto max-w-xl space-y-4 px-4 py-6">
      <section className={`${panel} text-center`}>
        <h1 className="text-xl font-bold">{getText('Recibimos tu solicitud', 'We got your request')}</h1>
        <p className="mt-3 text-sm text-text-secondary">{getText('Tu número', 'Your number')}</p>
        <p className="text-4xl font-extrabold tracking-tight text-[var(--eb-accent-text)]">{result.displayCode}</p>
        <p className="mt-3 text-sm text-text-secondary">
          {getText('Estimado', 'Estimate')}: <strong className="text-text-primary">{money.format(total)}</strong>
          {result.needsQuote && ` ${getText('+ por cotizar', '+ to be quoted')}`}
        </p>
        <p className="mt-1 text-xs text-text-muted">{getText('El total final se confirma al recoger.', 'The final total is confirmed at pickup.')}</p>
        {result.trackingToken && (
          <div className="mt-5 grid gap-2">
            <Link href={path} className={accentBtn}>{getText('Seguir mi envío', 'Track my shipment')}</Link>
            <button type="button" onClick={share} className={ghostBtn}>
              {copied ? getText('Enlace copiado', 'Link copied') : getText('Compartir el enlace de seguimiento', 'Share the tracking link')}
            </button>
          </div>
        )}
      </section>

      {result.trackingToken && <NotifyOptIn token={result.trackingToken} defaultEmail={email} />}

      {claimed ? (
        <p role="status" className={`${panel} text-sm font-medium text-green-700 dark:text-green-400`}>
          ✓ {getText('Este envío ya está en tu cuenta.', 'This shipment is now in your account.')}
        </p>
      ) : (
        result.claimToken && (
          <section className={panel}>
            <h2 className="font-semibold">{getText(`Crea tu cuenta en ${business.name}`, `Create your ${business.name} account`)}</h2>
            <p className="mt-1 text-sm text-text-secondary">
              {account.me?.status === 'pending'
                ? getText('Tu cuenta está en revisión. Cuando la aprueben, entra desde este navegador y este envío quedará en ella.', 'Your account is under review. Once approved, sign in from this browser and this shipment will be added to it.')
                : saves
                  ? getText(`Con cuenta, este envío baja a ${money.format(result.registeredTotal!)}.`, `With an account, this shipment drops to ${money.format(result.registeredTotal!)}.`)
                  : getText('Es opcional: guarda este envío a tu nombre para el próximo.', 'Optional: keep this shipment under your name for next time.')}
            </p>
            <button type="button" onClick={() => setSheet(true)} className={`${ghostBtn} mt-3 w-full`}>
              {account.token ? getText('Continuar con mi cuenta', 'Continue with my account') : getText('Crear cuenta o entrar', 'Create account or sign in')}
            </button>
          </section>
        )
      )}

      <button type="button" onClick={onAnother} className={`${ghostBtn} w-full`}>{getText('Enviar otra solicitud', 'Send another request')}</button>

      <StoreAccountSheet
        open={sheet}
        onClose={() => setSheet(false)}
        account={account}
        businessName={business.name}
        getText={getText}
        language={language}
        accent="var(--eb-accent)"
        onAccent="var(--eb-on-accent)"
        ink="var(--text-primary)"
        muted="var(--text-muted)"
        surface="var(--surface)"
        border="var(--border)"
        currency={business.currency}
      />
    </main>
  );
}
