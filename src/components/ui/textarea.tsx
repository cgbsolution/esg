import * as React from "react";
import { cn } from "@/lib/utils";

const Textarea = React.forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(({ className, ...props }, ref) => (
  <textarea ref={ref} className={cn("flex min-h-[84px] w-full px-3 py-2 text-sm leading-relaxed placeholder:text-slate-400 rounded-md border border-slate-400/70 bg-white text-slate-900 hover:border-slate-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-primary-600 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500", className)} {...props} />
));
Textarea.displayName = "Textarea";

export { Textarea };
