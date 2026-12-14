import * as React from "react";
import { cn } from "@/lib/utils";

/** A measured bar, 0 to 100. */
const Progress = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement> & { value?: number; indicatorClassName?: string }>(
  ({ className, value = 0, indicatorClassName, ...props }, ref) => {
    const v = Math.max(0, Math.min(100, value));
    return (
      <div ref={ref} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(v)} className={cn("relative h-2 w-full overflow-hidden rounded-sm bg-slate-200", className)} {...props}>
        <div className={cn("h-full bg-primary-600 transition-[width]", indicatorClassName)} style={{ width: `${v}%` }} />
      </div>
    );
  },
);
Progress.displayName = "Progress";

export { Progress };
