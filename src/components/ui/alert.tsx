import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

// A notice is a tinted strip with a heavy leading edge, not a boxed card.
const alertVariants = cva(
  "relative w-full border-l-[3px] [&>svg]:size-4 [&>svg]:shrink-0 [&:has(>svg)]:grid [&:has(>svg)]:grid-cols-[auto_1fr] [&:has(>svg)]:items-start [&:has(>svg)]:gap-x-2.5",
  {
    variants: {
      variant: {
        info: "border-river-500 bg-river-50 text-river-900 [&>svg]:text-river-600",
        warning: "border-amber-500 bg-amber-50 text-amber-900 [&>svg]:text-amber-600",
        destructive: "border-rose-500 bg-rose-50 text-rose-900 [&>svg]:text-rose-600",
        success: "border-emerald-500 bg-emerald-50 text-emerald-900 [&>svg]:text-emerald-600",
        muted: "border-slate-400 bg-slate-100 text-slate-700 [&>svg]:text-slate-500",
        brand: "border-violet-500 bg-violet-50 text-violet-900 [&>svg]:text-violet-600",
      },
      size: { default: "px-3 py-2 text-[13px]", lg: "px-4 py-3 text-sm" },
    },
    defaultVariants: { variant: "info", size: "default" },
  },
);

const Alert = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement> & VariantProps<typeof alertVariants>>(
  ({ className, variant, size, ...props }, ref) => <div ref={ref} role="alert" className={cn(alertVariants({ variant, size }), className)} {...props} />,
);
Alert.displayName = "Alert";

const AlertTitle = React.forwardRef<HTMLParagraphElement, React.HTMLAttributes<HTMLParagraphElement>>(({ className, ...props }, ref) => (
  <p ref={ref} className={cn("font-semibold leading-snug", className)} {...props} />
));
AlertTitle.displayName = "AlertTitle";

const AlertDescription = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(({ className, ...props }, ref) => (
  <div ref={ref} className={cn("measure leading-relaxed", className)} {...props} />
));
AlertDescription.displayName = "AlertDescription";

export { Alert, AlertTitle, AlertDescription, alertVariants };
