"use client";

import * as React from "react";
import * as P from "@radix-ui/react-tooltip";
import { cn } from "@/lib/utils";

const TooltipProvider = P.Provider;
const Tooltip = P.Root;
const TooltipTrigger = P.Trigger;

const TooltipContent = React.forwardRef<React.ElementRef<typeof P.Content>, React.ComponentPropsWithoutRef<typeof P.Content>>(({ className, sideOffset = 6, ...props }, ref) => (
  <P.Portal>
    <P.Content ref={ref} sideOffset={sideOffset} collisionPadding={12} className={cn("z-[70] max-w-sm rounded-md bg-primary-950 px-3 py-2 text-[13px] leading-snug text-white animate-fade-in", className)} {...props} />
  </P.Portal>
));
TooltipContent.displayName = "TooltipContent";

export { Tooltip, TooltipTrigger, TooltipContent, TooltipProvider };
