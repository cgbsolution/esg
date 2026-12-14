// Pages opened from a private link by people without an account: suppliers and
// survey respondents. No navigation and no session.
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { BrandMark } from "@/components/shell/brand";

export const metadata: Metadata = { robots: { index: false, follow: false } };

export default function PublicLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh">
      <div className="border-b border-slate-300 bg-white px-4 py-3">
        <div className="mx-auto max-w-3xl"><BrandMark className="h-7 w-7" /></div>
      </div>
      {children}
    </div>
  );
}
