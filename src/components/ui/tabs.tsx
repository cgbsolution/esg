"use client";

import * as React from "react";
import * as P from "@radix-ui/react-tabs";
import { cn } from "@/lib/utils";

const Tabs = P.Root;

const TabsList = React.forwardRef<React.ElementRef<typeof P.List>, React.ComponentPropsWithoutRef<typeof P.List>>(({ className, ...props }, ref) => (
  <P.List ref={ref} className={cn("flex w-full gap-6 overflow-x-auto border-b border-slate-300", className)} {...props} />
));
TabsList.displayName = "TabsList";

const TabsTrigger = React.forwardRef<React.ElementRef<typeof P.Trigger>, React.ComponentPropsWithoutRef<typeof P.Trigger>>(({ className, ...props }, ref) => (
  <P.Trigger
    ref={ref}
    className={cn("-mb-px inline-flex items-center gap-2 whitespace-nowrap border-b-[3px] border-transparent pb-2 pt-1 text-sm font-medium text-slate-500 transition-colors hover:text-slate-900 disabled:pointer-events-none disabled:opacity-50 data-[state=active]:border-primary-700 data-[state=active]:font-semibold data-[state=active]:text-slate-900", className)}
    {...props}
  />
));
TabsTrigger.displayName = "TabsTrigger";

const TabsContent = React.forwardRef<React.ElementRef<typeof P.Content>, React.ComponentPropsWithoutRef<typeof P.Content>>(({ className, ...props }, ref) => (
  <P.Content ref={ref} className={cn("mt-5", className)} {...props} />
));
TabsContent.displayName = "TabsContent";

export { Tabs, TabsList, TabsTrigger, TabsContent };
