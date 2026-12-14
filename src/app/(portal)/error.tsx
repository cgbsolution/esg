"use client";

import { ErrorState } from "@/components/esg/ui";

export default function PortalError({ error, reset }: { error: Error; reset: () => void }) {
  return <ErrorState error={error} onRetry={reset} title="This page stopped working" />;
}
