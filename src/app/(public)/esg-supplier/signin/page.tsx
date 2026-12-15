// Supplier sign-in (WS7). Reached from the emailed link (?t=…), which works once,
// or directly to ask for a new link. No password and no staff account.

import type { Metadata } from "next";
import { SupplierSignIn } from "./signin";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Supplier portal: sign in", robots: { index: false, follow: false } };

type Search = Promise<Record<string, string | string[] | undefined>>;

export default async function Page(props: { searchParams: Search }) {
  const q = await props.searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? null;
  return <SupplierSignIn token={one(q.t)} why={one(q.why)} />;
}
