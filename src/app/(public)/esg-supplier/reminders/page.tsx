// The "stop reminders" link at the foot of every supplier reminder email (WS7).
// Opening the page changes nothing: a mail scanner that follows links must not
// turn reminders off. The person confirms with a button.

import type { Metadata } from "next";
import { StopReminders } from "./stop";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Supplier portal: reminder emails", robots: { index: false, follow: false } };

type Search = Promise<Record<string, string | string[] | undefined>>;

export default async function Page(props: { searchParams: Search }) {
  const q = await props.searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
  return <StopReminders c={one(q.c)} e={one(q.e)} s={one(q.s)} />;
}
