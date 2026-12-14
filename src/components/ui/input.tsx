import * as React from "react";
import { cn } from "@/lib/utils";

const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(({ className, type, ...props }, ref) => (
  <input
    ref={ref}
    type={type}
    className={cn("flex h-10 w-full px-3 text-sm placeholder:text-slate-400 file:mr-3 file:h-full file:border-0 file:bg-transparent file:text-sm file:font-semibold file:text-river-700 rounded-md border border-slate-400/70 bg-white text-slate-900 hover:border-slate-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-primary-600 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500", className)}
    {...props}
  />
));
Input.displayName = "Input";

export { Input };
