import type { ReactNode } from "react";
import { EsgProvider } from "@/components/esg/esg-provider";
import { Shell } from "@/components/shell/shell";
import { PeriodProvider } from "@/lib/esg/period";

export const dynamic = "force-dynamic";

export default function PortalLayout({ children }: { children: ReactNode }) {
  return <EsgProvider><PeriodProvider><Shell>{children}</Shell></PeriodProvider></EsgProvider>;
}
