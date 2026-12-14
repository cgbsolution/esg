"use client";

import * as React from "react";
import * as P from "@radix-ui/react-slider";
import { cn } from "@/lib/utils";

const Slider = React.forwardRef<React.ElementRef<typeof P.Root>, React.ComponentPropsWithoutRef<typeof P.Root>>(({ className, ...props }, ref) => (
  <P.Root ref={ref} className={cn("relative flex w-full touch-none select-none items-center py-2", className)} {...props}>
    <P.Track className="relative h-1 w-full grow bg-slate-300">
      <P.Range className="absolute h-full bg-primary-700" />
    </P.Track>
    {(props.value ?? props.defaultValue ?? [0]).map((_, i) => (
      <P.Thumb key={i} className="block h-5 w-3 rounded-sm bg-primary-700 transition-colors hover:bg-primary-900 disabled:pointer-events-none disabled:opacity-50" />
    ))}
  </P.Root>
));
Slider.displayName = "Slider";

export { Slider };
