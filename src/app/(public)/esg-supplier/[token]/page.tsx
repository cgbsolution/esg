// Supplier questionnaire, reached by a one-time link. No sign-in and no portal
// navigation. The browser calls the same-origin API route, which sends no
// credentials for anything under /portal.

import type { Metadata } from "next";
import { SupplierEsgPortal } from "./portal";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Supplier ESG questionnaire",
  robots: { index: false, follow: false },
};

export default async function SupplierEsgPage(props: { params: Promise<{ token: string }> }) {
  const { token } = await props.params;
  return <SupplierEsgPortal token={token} />;
}
