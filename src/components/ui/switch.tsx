"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

export interface SwitchProps extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "onChange"> {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
}

const Switch = React.forwardRef<HTMLButtonElement, SwitchProps>(({ checked, onCheckedChange, className, ...props }, ref) => (
  <button
    ref={ref}
    type="button"
    role="switch"
    aria-checked={checked}
    onClick={() => onCheckedChange(!checked)}
    className={cn("inline-flex h-6 w-11 shrink-0 items-center rounded-md border p-0.5 transition-colors disabled:cursor-not-allowed disabled:opacity-50", checked ? "border-primary-700 bg-primary-700" : "border-slate-400 bg-slate-200", className)}
    {...props}
  >
    <span className={cn("block h-full w-[18px] rounded-sm bg-white transition-transform", checked ? "translate-x-5" : "translate-x-0")} />
  </button>
));
Switch.displayName = "Switch";

export { Switch };
