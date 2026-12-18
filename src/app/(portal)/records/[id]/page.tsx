"use client";

// One ledger record: value + conversion, version chain (supersedes /
// superseded-by), evidence and the hash-chained audit trail.

import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Bot, History, Lock } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { RequirePerm } from "@/components/esg/esg-provider";
import { ErrorState, LoadingState, SourceBadge, StatusBadge } from "@/components/esg/ui";
import { EvidenceViewer, type EvidenceItem } from "@/components/esg/core";
import { useEsg } from "@/lib/esg/api";
import { actionLabel, fmtDateTime, fmtMonth, fmtNum, fmtValue } from "@/lib/esg/format";
import { cn } from "@/lib/utils";

type Rec = {
  id: string; siteCode: string | null; siteName: string | null; periodMonth: string; metricCode: string; metricName: string; value: number; unit: string;
  normalisedValue: number; normalisedUnit: string; conversionNote: string | null; sourceType: string; sourceRef: string | null; makerName: string | null;
  checkerName: string | null; status: string; aiAssisted: boolean; aiFields?: { provider?: string | null } | null; comment: string | null; reviewComment: string | null; version: number;
  supersedesId: string | null; isCurrent: boolean; restatementId: string | null; createdAt: string | null; submittedAt: string | null; reviewedAt: string | null;
};
type Detail = { record: Rec; periodStatus: string; versions: Rec[]; supersededBy: Rec[]; evidence: EvidenceItem[]; audit: { action: string; actor: string; at: string; detail: any; hash: string }[] };

export default function RecordPage() {
  return (
    <RequirePerm perm={["ESG.READ", "ESG.ASSURE"]}>
      <RecordView />
    </RequirePerm>
  );
}

function RecordView() {
  const { id } = useParams<{ id: string }>();
  const st = useEsg<Detail>(`/records/${id}`);
  const d = st.data;
  const r = d?.record;
  return (
    <div className="space-y-5">
      <PageHeader title={r ? `${r.metricName} — ${fmtMonth(r.periodMonth)}` : "Ledger record"} description={r ? `${r.siteName ?? ""} · version ${r.version}${r.isCurrent ? " (current)" : ""}` : undefined}
        breadcrumbs={[{ label: "Calculations", href: "/calculations" }, { label: "Record" }]} />
      {st.loading && !d ? <LoadingState rows={6} /> : st.error ? (
        st.error.status === 403 ? (
          <Alert variant="muted" size="lg"><Lock /><div><AlertTitle>Not available</AlertTitle><AlertDescription>{st.error.message}</AlertDescription></div></Alert>
        ) : <ErrorState error={st.error} onRetry={st.reload} />
      ) : d && r && (
        <>
          {!r.isCurrent && d.supersededBy.length > 0 && (
            <Alert variant="warning" data-testid="record-superseded"><History /><AlertDescription>This version has been superseded by <Link className="font-medium underline" href={`/records/${d.supersededBy[0].id}`}>version {d.supersededBy[0].version}</Link>{d.supersededBy[0].restatementId ? " (restatement)" : ""}.</AlertDescription></Alert>
          )}
          <div className="grid gap-5 lg:grid-cols-5">
            <div className="space-y-5 lg:col-span-2">
              <Card>
                <CardHeader className="pb-2">
                  <div className="flex flex-wrap items-center gap-2"><StatusBadge status={r.status} /><SourceBadge source={r.sourceType} /><StatusBadge status={d.periodStatus} label={`Period ${d.periodStatus.toLowerCase().replace("_", " ")}`} />
                    {r.aiAssisted && <Badge className="border-violet-200 bg-violet-50 text-violet-800"><Bot className="h-3 w-3" /> {(r.aiFields?.provider ?? "mock") === "mock" ? "Read from the bill" : "AI-assisted"}</Badge>}</div>
                  <CardTitle className="mt-2 text-3xl tabular-nums" data-testid="record-value">{fmtValue(r.value, r.unit)}</CardTitle>
                  {r.unit !== r.normalisedUnit && <CardDescription>Converted to {fmtNum(r.normalisedValue)} {r.normalisedUnit}</CardDescription>}
                </CardHeader>
                <CardContent className="space-y-2 text-sm">
                  {r.conversionNote && <p className="rounded bg-slate-50 p-2 font-mono text-xs" data-testid="record-conversion">{r.conversionNote}</p>}
                  <Row k="Maker" v={`${r.makerName ?? "—"} · ${fmtDateTime(r.submittedAt)}`} />
                  <Row k="Checker" v={r.checkerName ? `${r.checkerName} · ${fmtDateTime(r.reviewedAt)}` : "Not reviewed yet"} />
                  {r.sourceRef && <Row k="Source reference" v={r.sourceRef} />}
                  {r.comment && <p className="rounded bg-slate-50 p-2 text-slate-700">{r.comment}</p>}
                  {r.reviewComment && <p className="rounded bg-amber-50 p-2 text-amber-900">Checker: {r.reviewComment}</p>}
                  {r.restatementId && <p><Link href={`/restatements/${r.restatementId}`} className="font-medium text-primary-700 hover:underline">Open the restatement</Link></p>}
                </CardContent>
              </Card>
              <Card>
                <CardHeader className="pb-2"><CardTitle className="text-base">Version chain</CardTitle><CardDescription>Ledger rows are never edited; every change is a new version.</CardDescription></CardHeader>
                <CardContent className="space-y-1.5" data-testid="record-versions">
                  {[...d.supersededBy, ...d.versions].map((v) => (
                    <Link key={v.id} href={`/records/${v.id}`} className={cn("flex items-center justify-between gap-2 rounded-md border px-3 py-2 text-sm hover:bg-slate-50", v.id === r.id && "border-primary-300 bg-primary-50/40")}>
                      <span className="tabular-nums">v{v.version} · {fmtValue(v.value, v.unit)}{v.restatementId ? " · restated" : ""}</span>
                      <StatusBadge status={v.status} />
                    </Link>
                  ))}
                </CardContent>
              </Card>
            </div>
            <Card className="lg:col-span-3">
              <CardHeader className="pb-2"><CardTitle className="text-base">Evidence</CardTitle></CardHeader>
              <CardContent><EvidenceViewer items={d.evidence} /></CardContent>
            </Card>
          </div>
          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-base">Audit trail</CardTitle><CardDescription>Hash-chained entries for every version of this record.</CardDescription></CardHeader>
            <CardContent className="overflow-x-auto">
              {d.audit.length === 0 ? <p className="text-sm text-slate-500">No audit entries (seeded history).</p> : (
                <Table data-testid="record-audit">
                  <TableHeader><TableRow><TableHead>When</TableHead><TableHead>Action</TableHead><TableHead>By</TableHead><TableHead>Hash</TableHead></TableRow></TableHeader>
                  <TableBody>
                    {d.audit.map((a, i) => (
                      <TableRow key={i}><TableCell className="whitespace-nowrap text-sm">{fmtDateTime(a.at)}</TableCell><TableCell className="text-sm">{actionLabel(a.action)}</TableCell><TableCell className="text-sm">{a.actor}</TableCell><TableCell className="font-mono text-xs">{a.hash}</TableCell></TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
          <Button asChild variant="ghost" size="sm"><Link href="/calculations"><ArrowLeft className="h-4 w-4" /> Calculations</Link></Button>
        </>
      )}
    </div>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return <div className="flex justify-between gap-3"><span className="text-slate-500">{k}</span><span className="text-right text-slate-800">{v}</span></div>;
}
