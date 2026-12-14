"use client";

import * as React from "react";
import * as P from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

const Dialog = P.Root;
const DialogTrigger = P.Trigger;
const DialogPortal = P.Portal;
const DialogClose = P.Close;

const DialogOverlay = React.forwardRef<React.ElementRef<typeof P.Overlay>, React.ComponentPropsWithoutRef<typeof P.Overlay>>(({ className, ...props }, ref) => (
  <P.Overlay ref={ref} className={cn("fixed inset-0 z-50 bg-primary-950/45 data-[state=open]:animate-fade-in", className)} {...props} />
));
DialogOverlay.displayName = "DialogOverlay";

const DialogContent = React.forwardRef<React.ElementRef<typeof P.Content>, React.ComponentPropsWithoutRef<typeof P.Content>>(({ className, children, ...props }, ref) => (
  <DialogPortal>
    <DialogOverlay />
    <P.Content
      ref={ref}
      className={cn(
        "fixed left-1/2 top-1/2 z-50 grid max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 gap-4 overflow-y-auto rounded-lg border-t-4 border-t-primary-700 bg-white p-6 shadow-pop data-[state=open]:animate-fade-in",
        className,
      )}
      {...props}
    >
      {children}
      <P.Close className="absolute right-3 top-3 rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900">
        <X className="h-4 w-4" />
        <span className="sr-only">Close</span>
      </P.Close>
    </P.Content>
  </DialogPortal>
));
DialogContent.displayName = "DialogContent";

const DialogHeader = ({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) => <div className={cn("flex flex-col gap-1.5 pr-6 text-left", className)} {...props} />;
const DialogFooter = ({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) => (
  <div className={cn("flex flex-col-reverse gap-2 sm:flex-row sm:justify-end", className)} {...props} />
);

const DialogTitle = React.forwardRef<React.ElementRef<typeof P.Title>, React.ComponentPropsWithoutRef<typeof P.Title>>(({ className, ...props }, ref) => (
  <P.Title ref={ref} className={cn("text-lg font-semibold leading-snug tracking-[-0.01em] text-slate-900", className)} {...props} />
));
DialogTitle.displayName = "DialogTitle";

const DialogDescription = React.forwardRef<React.ElementRef<typeof P.Description>, React.ComponentPropsWithoutRef<typeof P.Description>>(({ className, ...props }, ref) => (
  <P.Description ref={ref} className={cn("text-sm leading-relaxed text-slate-600", className)} {...props} />
));
DialogDescription.displayName = "DialogDescription";

export { Dialog, DialogPortal, DialogOverlay, DialogTrigger, DialogClose, DialogContent, DialogHeader, DialogFooter, DialogTitle, DialogDescription };
