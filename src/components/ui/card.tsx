import * as React from "react";
import { cn } from "@/lib/utils";

// A sheet of paper on the desk: white, hairline edge, no shadow.
const div = (name: string, base: string) => {
  const C = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(({ className, ...props }, ref) => (
    <div ref={ref} className={cn(base, className)} {...props} />
  ));
  C.displayName = name;
  return C;
};

const Card = div("Card", "rounded-lg border bg-card text-card-foreground");
const CardHeader = div("CardHeader", "flex flex-col space-y-1 px-5 pb-3 pt-4");
const CardContent = div("CardContent", "px-5 pb-5 pt-0");
const CardFooter = div("CardFooter", "flex items-center px-5 pb-5 pt-0");

const CardTitle = React.forwardRef<HTMLHeadingElement, React.HTMLAttributes<HTMLHeadingElement>>(({ className, ...props }, ref) => (
  <h3 ref={ref} className={cn("text-base font-semibold leading-snug tracking-[-0.01em] text-slate-900", className)} {...props} />
));
CardTitle.displayName = "CardTitle";

const CardDescription = React.forwardRef<HTMLParagraphElement, React.HTMLAttributes<HTMLParagraphElement>>(({ className, ...props }, ref) => (
  <p ref={ref} className={cn("measure text-[13px] leading-relaxed text-slate-500", className)} {...props} />
));
CardDescription.displayName = "CardDescription";

export { Card, CardHeader, CardFooter, CardTitle, CardDescription, CardContent };
