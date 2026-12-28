'use client';

import { useEffect, useRef, useState } from 'react';
import { dropClaim, readClaims } from '@/lib/pickup-public';
import type { UseStoreAccount } from '@/lib/store-account';

export interface ClaimedPickup {
  displayCode: string;
  trackingToken: string;
  estimatedTotal: number;
}

/**
 * Pasa a la cuenta del cliente las solicitudes que envió desde este navegador, en cuanto el negocio la tenga aprobada. La
 * llave es el token de reclamo, nunca el teléfono ni el correo. `run` cambia para volver a intentar tras un envío nuevo.
 */
export function usePickupClaims(slug: string, account: Pick<UseStoreAccount, 'token' | 'me'>, run: unknown = null): ClaimedPickup[] {
  const [claimed, setClaimed] = useState<ClaimedPickup[]>([]);
  const busy = useRef(false);
  const { token, me } = account;
  const approved = me?.status === 'approved';

  useEffect(() => {
    if (!token || !approved || busy.current) return;
    const pending = readClaims(slug);
    if (pending.length === 0) return;
    busy.current = true;
    (async () => {
      for (const c of pending) {
        try {
          const res = await fetch(`/api/public/affiliates/${encodeURIComponent(slug)}/pickup/claim`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
            body: JSON.stringify({ claimToken: c.claimToken }),
          });
          if (res.ok) {
            const done: ClaimedPickup = await res.json();
            setClaimed((list) => [...list, done]);
          }
          // 409 se deja guardado: también significa "tu cuenta todavía no está lista" y se reintenta en la próxima visita.
          if (res.ok || res.status === 404) dropClaim(slug, c.claimToken);
        } catch {
          /* sin red: sigue guardada para la próxima visita */
        }
      }
      busy.current = false;
    })();
  }, [slug, token, approved, run]);

  return claimed;
}
