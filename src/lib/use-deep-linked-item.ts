'use client';
import { useCallback, useEffect, useRef, useState } from 'react';

/** Id del item en /{slug}/p/{id}; null = ruta normal. Solo en el navegador. */
export function itemIdFromPath(pathname: string): string | null {
  const m = pathname.match(/\/p\/([^/?#]+)\/?$/);
  if (!m) return null;
  try {
    return decodeURIComponent(m[1]);
  } catch {
    return m[1];
  }
}

/**
 * ¿Estamos en la página pública real del negocio? Las plantillas también se pintan dentro del editor de Diseño
 * (/space/…) y en /preview: ahí abrir un producto no puede cambiar la dirección.
 */
export function canRouteItems(slug: string): boolean {
  if (typeof window === 'undefined') return false;
  const base = `/${slug}`;
  const path = window.location.pathname.replace(/\/$/, '');
  return path === base || path.startsWith(`${base}/p/`);
}

/**
 * Id del producto/servicio al que apunta la URL (/{slug}/p/{id}): enlace compartido, o Atrás/Adelante del navegador.
 * Se lee en el cliente (la página es la misma para todos los productos), y las plantillas abren con él el detalle.
 */
export function useDeepLinkedItemId(): string | null {
  const [id, setId] = useState<string | null>(null);
  useEffect(() => {
    const read = () => setId(itemIdFromPath(window.location.pathname));
    // La redirección de /{slug}?p={id} deja la query puesta; la dirección que se comparte es la limpia.
    const url = new URL(window.location.href);
    if (itemIdFromPath(url.pathname) && url.searchParams.has('p')) {
      url.searchParams.delete('p');
      window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
    }
    read();
    window.addEventListener('popstate', read);
    return () => window.removeEventListener('popstate', read);
  }, []);
  return id;
}

/**
 * Le da URL propia al detalle de un item mientras está abierto: al abrir apila /{slug}/p/{id}; Atrás lo cierra; cerrarlo
 * con la ✕ vuelve a la dirección anterior sin dejar entradas repetidas en el historial. Sin `shareUrl` no hace nada.
 *
 * Devuelve `keepPlace`: se llama antes de cerrar para llevar al visitante a otra parte de la página (ej. "Reservar"),
 * porque volver en el historial restauraría la posición anterior y desharía ese desplazamiento.
 */
export function useItemRoute(open: boolean, shareUrl: string | undefined, onClose: () => void): () => void {
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });
  const keep = useRef(false);
  const leaving = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!open || !shareUrl) return;
    const path = new URL(shareUrl).pathname;
    const base = path.replace(/\/p\/[^/]+$/, '');
    if (!canRouteItems(base.slice(1))) return;
    // En desarrollo React monta los efectos dos veces: se cancela la salida que programó el primer desmontaje.
    if (leaving.current) clearTimeout(leaving.current);
    leaving.current = null;
    keep.current = false;

    // Llegar desde un enlace compartido no apila nada: la dirección ya es la del producto.
    if (window.location.pathname !== path) window.history.pushState({ pubItem: true }, '', path);
    const onPop = () => {
      if (window.location.pathname !== path) onCloseRef.current();
    };
    window.addEventListener('popstate', onPop);
    return () => {
      window.removeEventListener('popstate', onPop);
      leaving.current = setTimeout(() => {
        leaving.current = null;
        if (window.location.pathname !== path) return; // lo cerró Atrás, u otra vista ya cambió la dirección
        const pushed = (window.history.state as { pubItem?: boolean } | null)?.pubItem === true;
        if (pushed && !keep.current) window.history.back();
        else window.history.replaceState(null, '', base);
      }, 0);
    };
  }, [open, shareUrl]);

  return useCallback(() => {
    keep.current = true;
  }, []);
}
