import type { ReactNode } from "react";
import { EsgProvider } from "@/components/esg/esg-provider";
import { Shell } from "@/components/shell/shell";

export const dynamic = "force-dynamic";

export default function PortalLayout({ children }: { children: ReactNode }) {
  return <EsgProvider><Shell>{children}</Shell></EsgProvider>;
}
