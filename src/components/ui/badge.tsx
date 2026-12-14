import * as React from "react";
import { cn } from "@/lib/utils";

/** A small square tag. Tone comes from the caller's classes. */
function Badge({ className, ...props }: React.HTMLAttributes<HTMLSpanElement>) {
  return (
    <span
      className={cn("inline-flex items-center gap-1 whitespace-nowrap rounded-sm border px-1.5 py-[3px] text-[11.5px] font-medium leading-none", className)}
      {...props}
    />
  );
}

export { Badge };
