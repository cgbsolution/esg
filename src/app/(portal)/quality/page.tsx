"use client";

// F3 — data-quality issues (filters: month, severity, status, site) and the
// named rule catalogue. "Run checks" re-evaluates every rule. With anomaly checks
// on, checks on a single value live with the value (flags on entries, and their
// thresholds); the issues here are the ones across values, sites and periods.

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ChevronRight, PlayCircle, RefreshCw } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Select, SelectItem } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { RequirePerm, useEsgMe } from "@/components/esg/esg-provider";
import { DataState, EmptyState, SeverityBadge, Spinner, StatusBadge } from "@/components/esg/ui";
import { ActionError, useAction } from "@/components/esg/core";
import { esgApi, useEsg } from "@/lib/esg/api";
import { usePeriod } from "@/lib/esg/period";
import { count } from "@/lib/esg/format";
import { defineMessages, useMessages } from "@/lib/esg/messages";
import { EntryFlags, Thresholds } from "@/components/esg/quality-anomalies";

const QM = defineMessages({
  en: { entryFlags: "Flags on entries", thresholds: "Thresholds" },
  hi: { entryFlags: "प्रविष्टियों पर चेतावनियाँ", thresholds: "सीमाएँ" },
});

export type Issue = {
  id: string; ruleCode: string; ruleTitle: string; severity: string; plantId: string | null; siteName: string | null; siteCode: string | null;
  periodMonth: string | null; periodLabel: string | null; metricCode: string | null; metricName: string | null; recordIds: string[]; message: string;
  status: string; resolutionType: string | null; resolution: string | null; resolvedBy: string | null; resolvedAt: string | null; detail: any;
};
type Rule = { code: string; severity: string; title: string; template: string };

export default function QualityPage() {
  return (
    <RequirePerm perm="ESG.READ">
      <Quality />
    </RequirePerm>
  );
}

function Quality() {
  const { me, has, flag } = useEsgMe();
  const qm = useMessages(QM);
  // Month and year come from the period control in the header; the rest are this page's filters.
  const period = usePeriod();
  const [f0, setF] = useState({ severity: "", state: "OPEN", plantId: "" });
  const f = { ...f0, month: period.month ? period.month.slice(0, 7) : "" };
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    setF((x) => ({ severity: q.get("severity") ?? x.severity, state: q.get("state") ?? x.state, plantId: q.get("plantId") ?? x.plantId }));
    setReady(true);
  }, []);
  const qs = useMemo(() => {
    const p = new URLSearchParams();
    if (f.month) p.set("month", f.month);
    else if (period.fy) p.set("fy", period.fy);
    if (f.severity) p.set("severity", f.severity);
    if (f.state) p.set("state", f.state);
    if (f.plantId) p.set("plantId", f.plantId);
    return p.toString();
  }, [f.month, f.severity, f.state, f.plantId, period.fy]);
  const issues = useEsg<Issue[]>(ready ? `/dq/issues?${qs}` : null);
  const rules = useEsg<Rule[]>("/dq/rules");
  const act = useAction();
  const [ok, setOk] = useState<string | null>(null);
  const set = (k: keyof typeof f0) => (v: string) => setF((x) => ({ ...x, [k]: v }));

  async function runChecks() {
    setOk(null);
    const r = await act.run("dq", () => esgApi<any>("/dq/run", { method: "POST", json: f.month ? { months: [f.month] } : {} }));
    if (r) { setOk(`Checks re-run: ${count(r.evaluated, "finding")}, ${r.created} new, ${r.autoCleared} cleared automatically.`); issues.reload(); }
  }

  // Values submitted while anomaly checks were off, or before a threshold changed, are scored here
  // at once instead of at the nightly run. Audited by the API.
  async function rescore() {
    setOk(null);
    const r = await act.run("rescore", () => esgApi<{ entries: number; blocking: number; warnings: number }>("/quality/rescore", { method: "POST", json: {} }));
    if (r) setOk(`Re-scored ${count(r.entries, "waiting value")}: ${count(r.blocking, "blocked value")}, ${count(r.warnings, "warning")}.`);
  }

  return (
    <div className="space-y-5">
      <PageHeader title="Data quality" description="Every finding comes from a named, deterministic rule. Resolve each one by correcting the value, justifying it, or accepting it with a reason."
        breadcrumbs={[{ label: "Data quality" }]}
        action={has("ESG.CLOSE") ? (
          <div className="flex flex-wrap gap-2">
            {flag("ff_anomaly") && (
              <Button variant="outline" onClick={rescore} disabled={!!act.busy} data-testid="dq-rescore">{act.busy === "rescore" ? <Spinner /> : <RefreshCw className="h-4 w-4" />} Re-score waiting values</Button>
            )}
            <Button variant="outline" onClick={runChecks} disabled={!!act.busy} data-testid="dq-run">{act.busy === "dq" ? <Spinner /> : <PlayCircle className="h-4 w-4" />} Run checks</Button>
          </div>
        ) : undefined} />
      {ok && <Alert variant="success"><AlertDescription>{ok}</AlertDescription></Alert>}
      <ActionError error={act.error} />
      <Tabs defaultValue="issues">
        <TabsList>
          <TabsTrigger value="issues">Issues</TabsTrigger>
          {flag("ff_anomaly") && <TabsTrigger value="flags" data-testid="tab-flags">{qm("entryFlags")}</TabsTrigger>}
          <TabsTrigger value="rules" data-testid="tab-rules">Rule catalogue</TabsTrigger>
          {flag("ff_anomaly") && <TabsTrigger value="thresholds" data-testid="tab-thresholds">{qm("thresholds")}</TabsTrigger>}
        </TabsList>
        {flag("ff_anomaly") && (
          <TabsContent value="flags"><EntryFlags month={f.month} fy={period.fy} /></TabsContent>
        )}
        {flag("ff_anomaly") && (
          <TabsContent value="thresholds"><Thresholds /></TabsContent>
        )}
        <TabsContent value="issues" className="space-y-4">
          <Card>
            <CardContent className="grid gap-3 pt-6 sm:grid-cols-2 lg:grid-cols-4">
              <Select aria-label="Severity" value={f.severity} onValueChange={set("severity")} data-testid="dq-filter-severity">
                <SelectItem value="">All severities</SelectItem>
                <SelectItem value="BLOCKER">Blocker</SelectItem>
                <SelectItem value="WARN">Warning</SelectItem>
                <SelectItem value="INFO">Info</SelectItem>
              </Select>
              <Select aria-label="Status" value={f.state} onValueChange={set("state")} data-testid="dq-filter-state">
                <SelectItem value="">All statuses</SelectItem>
                <SelectItem value="OPEN">Open</SelectItem>
                <SelectItem value="RESOLVED">Resolved</SelectItem>
                <SelectItem value="ACCEPTED">Accepted / justified</SelectItem>
              </Select>
              <Select aria-label="Site" value={f.plantId} onValueChange={set("plantId")} data-testid="dq-filter-site">
                <SelectItem value="">All sites</SelectItem>
                {me.sites.map((s) => <SelectItem key={s.id} value={s.id}>{s.code} · {s.name}</SelectItem>)}
              </Select>
            </CardContent>
          </Card>
          <DataState state={issues} rows={6}>
            {(rows) => rows.length === 0 ? <EmptyState title="No issues match these filters" description="Change the filters, or run the checks again." /> : (
              <Card>
                <CardContent className="overflow-x-auto pt-6">
                  <Table data-testid="dq-table">
                    <TableHeader>
                      <TableRow>
                        <TableHead>Severity</TableHead>
                        <TableHead>Rule</TableHead>
                        <TableHead>Site · month</TableHead>
                        <TableHead className="min-w-[280px]">Finding</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead className="w-8" />
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {rows.map((i) => (
                        <TableRow key={i.id} data-testid={`dq-row-${i.ruleCode}`} data-issue-id={i.id} data-site={i.siteCode ?? ""}>
                          <TableCell><SeverityBadge severity={i.severity} /></TableCell>
                          <TableCell title={i.ruleCode}><div className="text-xs text-slate-700">{i.ruleTitle}</div></TableCell>
                          <TableCell className="whitespace-nowrap text-sm">{i.siteCode ?? "Entity"}<div className="text-xs text-slate-500">{i.periodLabel ?? "—"}</div></TableCell>
                          <TableCell className="text-sm text-slate-700">
                            <Link href={`/quality/${i.id}`} className="hover:text-primary-700 hover:underline" data-testid="dq-link">{i.message}</Link>
                            {i.resolution && <div className="mt-1 text-xs text-slate-500">{i.resolutionType}: {i.resolution}</div>}
                          </TableCell>
                          <TableCell><StatusBadge status={i.status} /></TableCell>
                          <TableCell><Link href={`/quality/${i.id}`} aria-label="Open issue" className="text-slate-400 hover:text-primary-700"><ChevronRight className="h-4 w-4" /></Link></TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            )}
          </DataState>
        </TabsContent>
        <TabsContent value="rules">
          <DataState state={rules} rows={6} empty={(r) => r.length === 0}>
            {(rs) => (
              <Card>
                <CardContent className="overflow-x-auto pt-6">
                  <Table data-testid="dq-rules">
                    <TableHeader><TableRow><TableHead>Code</TableHead><TableHead>Severity</TableHead><TableHead>Rule</TableHead><TableHead>Message template</TableHead></TableRow></TableHeader>
                    <TableBody>
                      {rs.map((r) => (
                        <TableRow key={r.code}>
                          <TableCell className="font-mono text-xs">{r.code}</TableCell>
                          <TableCell><SeverityBadge severity={r.severity} /></TableCell>
                          <TableCell className="text-sm font-medium">{r.title}</TableCell>
                          <TableCell className="text-xs text-slate-600"><RuleTemplate text={r.template} /></TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            )}
          </DataState>
        </TabsContent>
      </Tabs>
    </div>
  );
}

/** "{metric} has not been reported for {site}, {month}." with each placeholder shown as the word it stands for. */
function RuleTemplate({ text }: { text: string }) {
  return (
    <>
      {text.split(/(\{[a-zA-Z]\w*\})/).map((part, i) => /^\{\w+\}$/.test(part)
        ? <span key={i} className="rounded bg-slate-100 px-1 font-medium text-slate-700">{part.slice(1, -1)}</span>
        : part)}
    </>
  );
}
