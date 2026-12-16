"use client";

// WS6 — one SafeOps360 incident, read from SafeOps360 itself: what a lineage
// deep link opens. Lists the portal entries that counted it, version by version.

import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { RequirePerm } from "@/components/esg/esg-provider";
import { DataState, StatusBadge } from "@/components/esg/ui";
import { useEsg } from "@/lib/esg/api";
import { fmtDate, fmtDateTime, fmtNum } from "@/lib/esg/format";

type Incident = {
  ref: string; site: string; date: string; category: string; group: string; employment: string; highConsequence: boolean; title: string;
  status: string; version: number; updatedAt: string;
};
type Entry = { recordId: string; metricCode: string; metric: string; value: number; status: string; isCurrent: boolean; version: number; site: string | null };
type Out = { incident: Incident; entries: Entry[]; openInSafeOps360: string | null };

const CATEGORY: Record<string, string> = {
  FATALITY: "Fatality", LTI: "Lost-time injury", MTC: "Medical treatment case", RWC: "Restricted work case", FAC: "First aid case",
  NEAR_MISS: "Near miss", PROPERTY: "Property damage",
};

export default function IncidentPage() {
  return (
    <RequirePerm perm="ESG.READ">
      <IncidentView />
    </RequirePerm>
  );
}

function IncidentView() {
  const { ref } = useParams<{ ref: string }>();
  const st = useEsg<Out>(`/social/safeops360/incidents/${encodeURIComponent(ref)}`);
  return (
    <div className="space-y-5">
      <PageHeader
        title={ref}
        description="As SafeOps360 records it now. The figures below are the portal entries that counted this incident."
        breadcrumbs={[{ label: "SafeOps360 safety feed", href: "/safeops360" }, { label: ref }]}
        action={st.data?.openInSafeOps360 && (
          <Button asChild variant="outline"><a href={st.data.openInSafeOps360} target="_blank" rel="noreferrer"><ExternalLink className="h-4 w-4" /> Open in SafeOps360</a></Button>
        )}
      />
      <DataState state={st} rows={5}>
        {(d) => (
          <div className="space-y-5">
            <Card data-testid="incident">
              <CardHeader className="pb-3">
                <CardTitle className="text-base">{d.incident.title}</CardTitle>
                <CardDescription>{d.incident.site} · {fmtDate(d.incident.date)} · version {d.incident.version}, changed {fmtDateTime(d.incident.updatedAt)}</CardDescription>
              </CardHeader>
              <CardContent className="flex flex-wrap gap-2 text-sm">
                <Badge className="border-slate-300 bg-white text-slate-800" data-testid="incident-category" data-category={d.incident.category}>{CATEGORY[d.incident.category] ?? d.incident.category}</Badge>
                <Badge className="border-slate-200 bg-slate-50 text-slate-700">{d.incident.group === "EMP" ? "Employee" : "Worker"}, {d.incident.employment === "OTHER" ? "other than permanent" : "permanent"}</Badge>
                {d.incident.highConsequence && <Badge className="border-rose-200 bg-rose-50 text-rose-800">High-consequence injury</Badge>}
                <Badge className="border-slate-200 bg-slate-50 text-slate-700">{d.incident.status.toLowerCase()}</Badge>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Entries that counted it</CardTitle>
                <CardDescription>A change in SafeOps360 makes a new version; the earlier one stays, superseded, for the audit trail.</CardDescription>
              </CardHeader>
              <CardContent>
                {d.entries.length === 0 ? <p className="text-sm text-slate-500">No portal entry counts this incident yet: it reaches the portal at the next sync.</p> : (
                  <div className="overflow-x-auto">
                    <Table data-testid="incident-entries">
                      <TableHeader>
                        <TableRow>
                          <TableHead>Figure</TableHead>
                          <TableHead>Site</TableHead>
                          <TableHead className="text-right">Value</TableHead>
                          <TableHead>Version</TableHead>
                          <TableHead>Status</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {d.entries.map((e) => (
                          <TableRow key={e.recordId} data-metric={e.metricCode} data-current={e.isCurrent || undefined}>
                            <TableCell className="text-sm">
                              <Link href={`/records/${e.recordId}`} className="text-primary-700 hover:underline">{e.metric}</Link>
                              <span className="block font-mono text-xs text-slate-500">{e.metricCode}</span>
                            </TableCell>
                            <TableCell className="text-sm">{e.site ?? "—"}</TableCell>
                            <TableCell className="text-right tabular-nums">{fmtNum(e.value)}</TableCell>
                            <TableCell className="text-sm">v{e.version}{e.isCurrent && <span className="text-slate-500"> (current)</span>}</TableCell>
                            <TableCell><StatusBadge status={e.status} /></TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        )}
      </DataState>
      <Button asChild variant="ghost" size="sm"><Link href="/safeops360"><ArrowLeft className="h-4 w-4" /> SafeOps360 safety feed</Link></Button>
    </div>
  );
}
