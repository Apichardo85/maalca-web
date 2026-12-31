import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

// Cabecera de página del panel (docs/design/biblia.md §3 y §4). En escritorio: título a la izquierda y acciones
// a la derecha en una fila. En celular apila: título arriba y acciones debajo, con la principal a lo ancho y las
// secundarias en una fila que salta de línea. Nunca desborda la pantalla (antes Clientes medía 445 px en 390).
//
// Uso: pasar la acción principal en `primaryAction` y las demás en `actions`.

interface Props {
  title: ReactNode;
  description?: ReactNode;
  /** La acción principal (un Button variant="primary"). */
  primaryAction?: ReactNode;
  /** Acciones secundarias (Button variant="secondary" o "ghost"). */
  actions?: ReactNode;
  className?: string;
}

export function PageHeader({ title, description, primaryAction, actions, className }: Props) {
  return (
    <div className={cn('mb-6 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between', className)}>
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold text-neutral-900 dark:text-white sm:text-3xl">{title}</h1>
        {description && <p className="mt-1 max-w-2xl text-sm text-neutral-600 dark:text-neutral-400">{description}</p>}
      </div>
      {(primaryAction || actions) && (
        <div className="flex flex-col-reverse gap-2 sm:flex-shrink-0 sm:flex-row sm:flex-wrap sm:items-center sm:justify-end">
          {actions && <div className="flex flex-wrap gap-2 [&>*]:flex-1 sm:[&>*]:flex-none">{actions}</div>}
          {primaryAction && <div className="flex [&>*]:w-full sm:[&>*]:w-auto">{primaryAction}</div>}
        </div>
      )}
    </div>
  );
}
