"use client";

import * as React from "react";
import * as P from "@radix-ui/react-radio-group";
import { cn } from "@/lib/utils";

const RadioGroup = React.forwardRef<React.ElementRef<typeof P.Root>, React.ComponentPropsWithoutRef<typeof P.Root>>(({ className, ...props }, ref) => (
  <P.Root ref={ref} className={cn("grid gap-2", className)} {...props} />
));
RadioGroup.displayName = "RadioGroup";

const RadioGroupItem = React.forwardRef<React.ElementRef<typeof P.Item>, React.ComponentPropsWithoutRef<typeof P.Item>>(({ className, ...props }, ref) => (
  <P.Item
    ref={ref}
    className={cn("grid h-[18px] w-[18px] shrink-0 place-items-center rounded-full border border-slate-400 bg-white hover:border-slate-700 disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:border-primary-700 data-[state=checked]:bg-primary-700", className)}
    {...props}
  >
    <P.Indicator className="h-1.5 w-1.5 rounded-full bg-white" />
  </P.Item>
));
RadioGroupItem.displayName = "RadioGroupItem";

export { RadioGroup, RadioGroupItem };
