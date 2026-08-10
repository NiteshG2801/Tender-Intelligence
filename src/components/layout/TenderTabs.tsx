'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/cn';

export function TenderTabs({ tenderId }: { tenderId: string }) {
  const pathname = usePathname();
  const base = `/tenders/${tenderId}`;
  const tabs = [
    { label: 'Upload & Map', href: `${base}/upload` },
    { label: 'Screening', href: `${base}/screening` },
    { label: 'Checklist', href: `${base}/checklist` },
    { label: 'Technical Review', href: `${base}/technical-review` },
    { label: 'Documents', href: `${base}/documents` },
    { label: 'Risks & Clarifications', href: `${base}/risks` },
    { label: 'Report', href: `${base}/report` }
  ];

  return (
    <nav className="flex flex-wrap gap-2 max-w-5xl mx-auto px-6">
      {tabs.map((tab) => {
        const active = pathname === tab.href;
        return (
          <Link
            key={tab.href}
            href={tab.href}
            className={cn(
              'text-xs font-medium px-4 py-2 rounded-xl2 transition-all',
              active ? 'bg-base shadow-pressed-sm text-accent-600' : 'text-ink-soft hover:text-ink'
            )}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
