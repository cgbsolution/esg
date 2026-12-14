"use client";

import * as React from "react";
import * as P from "@radix-ui/react-label";
import { cn } from "@/lib/utils";

const Label = React.forwardRef<React.ElementRef<typeof P.Root>, React.ComponentPropsWithoutRef<typeof P.Root>>(({ className, ...props }, ref) => (
  <P.Root ref={ref} className={cn("text-[13px] font-semibold leading-snug text-slate-800 peer-disabled:opacity-60", className)} {...props} />
));
Label.displayName = "Label";

export { Label };
