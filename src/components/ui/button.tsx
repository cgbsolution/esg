"use client";

import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const focus = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600";

const buttonVariants = cva(
  `inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-semibold transition-colors disabled:pointer-events-none disabled:opacity-45 ${focus}`,
  {
    variants: {
      variant: {
        default: "bg-primary-700 text-white hover:bg-primary-900",
        destructive: "bg-rose-600 text-white hover:bg-rose-800",
        outline: "border border-slate-400/70 bg-white text-slate-900 hover:border-slate-900",
        secondary: "bg-slate-200 text-slate-900 hover:bg-slate-300",
        ghost: "text-slate-800 hover:bg-slate-200/60",
        link: "text-river-700 underline decoration-river-300 underline-offset-4 hover:decoration-river-700",
        success: "bg-emerald-600 text-white hover:bg-emerald-800",
        // Tiles and row toggles that bring their own layout.
        bare: "",
      },
      size: { default: "h-10 px-4", sm: "h-8 px-3 text-[13px]", lg: "h-12 px-6 text-[15px]", icon: "h-10 w-10", bare: "" },
    },
    defaultVariants: { variant: "default", size: "default" },
  },
);

const bareClasses = `transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${focus}`;

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(({ className, variant, size, asChild = false, ...props }, ref) => {
  const Comp = asChild ? Slot : "button";
  return <Comp ref={ref} className={cn(variant === "bare" ? bareClasses : buttonVariants({ variant, size }), className)} {...props} />;
});
Button.displayName = "Button";

export { Button, buttonVariants };
