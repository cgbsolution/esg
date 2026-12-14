// Stakeholder materiality survey — reached by an unguessable link, no login.
// The token authenticates at the API (`/api/esg/portal/survey/{token}`), which
// stores only its SHA-256. No internal navigation is rendered here.

import type { Metadata } from "next";
import { SurveyView } from "./survey-view";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Stakeholder survey — sustainability priorities",
  robots: { index: false, follow: false },
};

export default async function EsgSurveyPage(props: { params: Promise<{ token: string }> }) {
  const { token } = await props.params;
  return <SurveyView token={token} />;
}
