import Link from "next/link";
import type { ReactNode } from "react";

/** Page title, one line of orientation, and the page's controls. A trail shows only on pages below a list. */
export function PageHeader({ title, titleTooltip, description, breadcrumbs, action }: {
  title: ReactNode; titleTooltip?: string; description?: ReactNode; breadcrumbs?: { label: string; href?: string }[]; action?: ReactNode;
}) {
  const trail = breadcrumbs && breadcrumbs.length > 1 ? breadcrumbs : null;
  return (
    <div className="mb-7">
      {trail && (
        <nav aria-label="Trail" className="mb-1.5 flex flex-wrap gap-x-2 text-[13px] text-slate-500">
          {trail.map((b, i) => (
            <span key={i} className="flex gap-x-2">
              {i > 0 && <span aria-hidden>/</span>}
              {b.href ? <Link href={b.href} className="text-river-700 underline decoration-river-300 underline-offset-4 hover:decoration-river-700">{b.label}</Link> : <span>{b.label}</span>}
            </span>
          ))}
        </nav>
      )}
      <div className="flex flex-col justify-between gap-x-8 gap-y-4 md:flex-row md:items-end">
        <div className="min-w-0">
          <h1 title={titleTooltip} className="text-[26px] font-bold leading-[1.15] tracking-[-0.02em] text-slate-900 sm:text-[32px]">{title}</h1>
          {description && <p className="measure mt-2 text-[15px] leading-relaxed text-slate-600">{description}</p>}
        </div>
        {action && <div className="flex shrink-0 flex-wrap items-center gap-2">{action}</div>}
      </div>
    </div>
  );
}
