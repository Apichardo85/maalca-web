'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { isSpaceNavActive, type SpaceNavSection } from '@/lib/space-nav';
import { useNotifications } from './NotificationsProvider';
import { cn } from '@/lib/utils';

/** Lista de navegación del panel, agrupada por secciones. La dibujan igual la barra lateral (escritorio)
 *  y el menú del celular; los datos salen de buildSpaceNav (lib/space-nav.ts). */
export function SpaceNavList({ sections, slug, className }: { sections: SpaceNavSection[]; slug: string; className?: string }) {
  const pathname = usePathname();
  const { badgeForHref } = useNotifications();

  return (
    <nav className={cn('space-y-4 px-2 py-3', className)}>
      {sections.map((section) => (
        <div key={section.key}>
          {section.label && (
            <p className="px-3 pb-1 text-xs font-medium uppercase tracking-wide text-neutral-500 dark:text-neutral-400">
              {section.label}
            </p>
          )}
          <ul className="space-y-0.5">
            {section.items.map((item) => {
              const active = isSpaceNavActive(pathname, item.href, slug);
              const badge = badgeForHref(item.href);
              const Icon = item.icon;
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                      'flex min-h-10 items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                      active
                        ? 'bg-brand-primary/10 text-brand-primary dark:bg-brand-primary/20 dark:text-white'
                        : 'text-neutral-700 hover:bg-neutral-100 hover:text-neutral-900 dark:text-neutral-300 dark:hover:bg-neutral-800 dark:hover:text-white',
                    )}
                  >
                    <Icon className="h-5 w-5 flex-shrink-0" strokeWidth={1.75} aria-hidden="true" />
                    <span className="flex-1 truncate">{item.label}</span>
                    {badge > 0 && (
                      <span className="ml-auto min-w-[1.25rem] rounded-full bg-red-600 px-1.5 text-center text-xs font-semibold leading-5 text-white">
                        {badge}
                      </span>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}
