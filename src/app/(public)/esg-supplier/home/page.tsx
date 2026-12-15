// A supplier contact's data requests (WS7), after signing in by email link.

import type { Metadata } from "next";
import { SupplierHome } from "./home";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Supplier portal", robots: { index: false, follow: false } };

export default function Page() {
  return <SupplierHome />;
}
