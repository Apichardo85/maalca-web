import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { buttonClasses } from '@/components/ds/Button';

interface Props {
  slug: string;
}

/** Shown instead of the generic error message when a catalog save/update
 *  is rejected because the Free plan's 10-item limit was reached. */
export function PlanLimitNotice({ slug }: Props) {
  return (
    <div className="rounded-lg border border-red-200 dark:border-red-900/40 bg-red-50 dark:bg-red-900/20 px-4 py-3 space-y-2">
      <p className="text-sm text-red-700 dark:text-red-400">
        Llegaste al límite de 10 items de tu plan gratis. Mejora a Growth para agregar más.
      </p>
      <Link
        href={`/space/${slug}/settings`}
        className={buttonClasses('primary', 'sm')}
      >
        Mejorar a Growth
        <ArrowRight className="h-4 w-4 flex-shrink-0" strokeWidth={1.75} aria-hidden="true" />
      </Link>
    </div>
  );
}
