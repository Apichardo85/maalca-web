import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { buttonClasses } from '@/components/ds/Button';

interface Props {
  slug: string;
}

/** Shown instead of the generic error message when a save is rejected because the Free
 *  plan's 30-day trial expired — distinct from PlanLimitNotice (10-item cap). Same shape,
 *  different condition: the user needs to know which one it is. */
export function TrialExpiredNotice({ slug }: Props) {
  return (
    <div className="rounded-lg border border-red-200 dark:border-red-900/40 bg-red-50 dark:bg-red-900/20 px-4 py-3 space-y-2">
      <p className="text-sm text-red-700 dark:text-red-400">
        Tu prueba de 30 días terminó. Sigues en Starter con tu página, catálogo y código QR; para esto necesitas Growth.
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
