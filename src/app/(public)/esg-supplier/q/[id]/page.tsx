// One data request, answered a section at a time (WS7). Built for a phone on a
// slow connection: one section per page, answers saved as they are typed,
// photos made smaller before they are sent.

import type { Metadata } from "next";
import { SupplierQuestionnaire } from "./wizard";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Supplier portal: data request", robots: { index: false, follow: false } };

export default async function Page(props: { params: Promise<{ id: string }> }) {
  const { id } = await props.params;
  return <SupplierQuestionnaire id={id} />;
}
