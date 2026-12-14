"use client";

// Short confirmations, bottom left, dismissed after 4.5 seconds.

import { createContext, useCallback, useContext, useState } from "react";
import { CheckCircle2, AlertCircle, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

type Variant = "default" | "success" | "error";
type Toast = { id: number; title?: string; description?: string; variant?: Variant };

type ToastCtx = {
  toasts: Toast[];
  toast: (t: Omit<Toast, "id">) => void;
  dismiss: (id: number) => void;
};

const Ctx = createContext<ToastCtx | null>(null);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const dismiss = useCallback((id: number) => {
    setToasts((p) => p.filter((x) => x.id !== id));
  }, []);

  const toast = useCallback((t: Omit<Toast, "id">) => {
    const id = Date.now() + Math.random();
    setToasts((p) => [...p, { ...t, id }]);
    setTimeout(() => setToasts((p) => p.filter((x) => x.id !== id)), 4500);
  }, []);

  return (
    <Ctx.Provider value={{ toasts, toast, dismiss }}>
      {children}
      <Toaster toasts={toasts} dismiss={dismiss} />
    </Ctx.Provider>
  );
}

function Toaster({ toasts, dismiss }: { toasts: Toast[]; dismiss: (id: number) => void }) {
  return (
    <div className="pointer-events-none fixed inset-x-4 bottom-4 z-[90] flex flex-col gap-2 sm:right-auto sm:w-96">
      {toasts.map((t) => (
        <ToastCard key={t.id} t={t} onClose={() => dismiss(t.id)} />
      ))}
    </div>
  );
}

function ToastCard({ t, onClose }: { t: Toast; onClose: () => void }) {
  const variant = t.variant ?? "default";
  const styles = {
    default: "border-l-slate-500",
    success: "border-l-emerald-500",
    error: "border-l-rose-500",
  };
  const Icon = variant === "success" ? CheckCircle2 : variant === "error" ? AlertCircle : null;
  const iconColor = variant === "success" ? "text-emerald-600" : variant === "error" ? "text-rose-600" : "";
  return (
    <div
      role="status"
      className={cn(
        "pointer-events-auto flex animate-fade-in items-start gap-3 rounded-md border border-l-4 bg-white px-4 py-3 shadow-pop",
        styles[variant]
      )}
    >
      {Icon && <Icon size={18} className={cn("mt-0.5 shrink-0", iconColor)} />}
      <div className="flex-1 min-w-0">
        {t.title && <div className="text-sm font-semibold text-slate-900">{t.title}</div>}
        {t.description && <div className="text-sm text-slate-700 mt-0.5 break-words">{t.description}</div>}
      </div>
      <Button
        type="button"
        variant="bare"
        onClick={onClose}
        className="text-slate-400 hover:text-slate-700 shrink-0"
        aria-label="Dismiss"
      >
        <X size={14} />
      </Button>
    </div>
  );
}

export function useToast() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useToast must be used inside <ToastProvider>");
  return ctx;
}
