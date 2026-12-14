import { cn } from "@/lib/utils";

/** The mark: one thread running from a source, through a check, to a figure. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn("h-8 w-8", className)} aria-hidden>
      <rect width="32" height="32" rx="4" fill="#164c40" />
      <path d="M8 8.5h9.5a4 4 0 0 1 0 8h-3a4 4 0 0 0 0 8H24" fill="none" stroke="#b4d2c7" strokeWidth="2.2" />
      <circle cx="8" cy="8.5" r="2.6" fill="#fff" />
      <circle cx="16" cy="16.5" r="2.6" fill="#fff" />
      <rect x="21.6" y="22" width="5" height="5" fill="#dfbb55" />
    </svg>
  );
}
