"use client";

// WS6 — the SafeOps360 safety feed: man-hours, injuries and incidents pulled
// monthly over a signed, tenant-scoped link. Every figure lands in the review
// queue (or, for a locked month, as a restatement request); a month SafeOps360
// could not answer for shows a blocker instead of an old value.

import Link from "next/link";
import { Fragment, useState } from "react";
import { AlertTriangle, CheckCircle2, ChevronDown, ChevronRight, CloudOff, RefreshCw, ShieldCheck } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectItem } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useToast } from "@/components/ui/toast";
import { RequirePerm } from "@/components/esg/esg-provider";
import { ActionError, useAction } from "@/components/esg/core";
import { DataState, EmptyState, Spinner } from "@/components/esg/ui";
import { esgApi, useEsg } from "@/lib/esg/api";
import { fmtDateTime, fmtMonth, fmtNum } from "@/lib/esg/format";

type Month = { month: string; status: string; periodStatus: string | null; lastAttemptAt: string; lastSuccessAt: string | null; error: string | null; approvedInSource: boolean; blocker: boolean };
type ReconRow = { site: string; month: string; metric: string | null; safeops360?: number | null; portal?: number | null; portalOrigin?: string | null; portalStatus?: string | null; source?: string; state: string };
type Recon = { summary: Record<string, number>; siteMonths: number; matched?: number; rows?: ReconRow[] };
type Sync = { id: string; trigger: string; by: string; startedAt: string; finishedAt: string | null; status: string; from: string; to: string; error: string | null; counts: Record<string, number>; outcomes?: Outcome[]; reconciliation?: Recon | null };
type Outcome = { site: string; month: string; metric: string; value: number; outcome: string; code?: string; message?: string; recordId?: string; restatementId?: string; before?: number };
type Group = { id: string; periodMonth: string; site: string | null; figures: { metricCode: string; metric: string; newValue: number; unit: string }[] };
type Feed = {
  connected: boolean; enabled: boolean; autoApprove: boolean; schedule: string | null; scheduleText: string | null; tenantRef: string; mock: boolean; instanceUp: boolean | null;
  baseUrl: string | null; webUrl: string | null; keyId: string; secretSet: boolean; secretName: string; months: Month[]; waitingReview: number;
  restatements: Group[]; syncs: Sync[]; canSync: boolean; canConfigure: boolean; canDemo: boolean;
};

const SYNC_TONE: Record<string, string> = {
  DONE: "border-emerald-200 bg-emerald-50 text-emerald-800", PARTIAL: "border-amber-200 bg-amber-50 text-amber-900",
  UNAVAILABLE: "border-rose-200 bg-rose-50 text-rose-800", REFUSED: "border-rose-200 bg-rose-50 text-rose-800", FAILED: "border-rose-200 bg-rose-50 text-rose-800",
  RUNNING: "border-slate-200 bg-slate-50 text-slate-700",
};
const COUNT_LABEL: Record<string, string> = {
  submitted: "sent for review", updated: "changed, sent for review", "auto-approved": "approved by rule", restatement: "restatements requested",
  rejected: "refused", skipped: "skipped", "other-source": "site-months another source supplies (not filed)", attempts: "attempts to reach SafeOps360",
};
// The reconciliation after each sync: SafeOps360's figures against the ledger.
const RECON_LABEL: Record<string, string> = {
  matches: "match the approved ledger", "waiting for review": "same figure, waiting for review", "restatement requested": "closed month: restatement waiting",
  "other source": "site-months another source supplies", differs: "differ from the ledger", "not in the portal": "not in the portal",
  "not in SafeOps360": "in the portal but no longer sent", "unknown site": "unknown site",
};
const RECON_BAD = new Set(["differs", "not in the portal", "not in SafeOps360", "unknown site"]);

export default function SafeOps360Page() {
  return (
    <RequirePerm perm="ESG.READ">
      <SafeOps360 />
    </RequirePerm>
  );
}

function SafeOps360() {
  const st = useEsg<Feed>("/social/safeops360");
  const act = useAction();
  const { toast } = useToast();

  async function syncNow() {
    const s = await act.run("sync", () => esgApi<Sync>("/social/safeops360/sync", { method: "POST", json: {} }));
    if (s) {
      toast({ title: s.status === "DONE" ? "SafeOps360 synced" : `Sync ${s.status.toLowerCase()}`, description: countsText(s.counts), variant: s.status === "DONE" ? "success" : "error" });
      st.reload();
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="SafeOps360 safety feed"
        description="Man-hours, injuries and incidents come from SafeOps360 every month over a signed link, for the sites and months that report through it (see Safety). Figures are read-only here: a wrong one is corrected in SafeOps360. LTIFR is worked out per million man-hours in the calculation."
        breadcrumbs={[{ label: "SafeOps360 safety feed" }]}
        action={st.data?.connected && st.data.canSync && (
          <Button onClick={syncNow} disabled={!!act.busy || !st.data.enabled} data-testid="sync-now">
            {act.busy === "sync" ? <Spinner /> : <RefreshCw className="h-4 w-4" />} Sync now
          </Button>
        )}
      />
      <ActionError error={act.error} title="The sync did not run" />
      <DataState state={st} rows={6}>
        {(d) => !d.connected ? (
          <EmptyState title="SafeOps360 is not connected" description="This company's safety figures come from each site's monthly return or the safety import: see the Safety page." action={<Button asChild variant="outline" size="sm"><Link href="/safety">Open Safety</Link></Button>} />
        ) : <FeedBody d={d} reload={st.reload} />}
      </DataState>
    </div>
  );
}

function countsText(c: Record<string, number>): string {
  const parts = Object.entries(c).filter(([k, n]) => k !== "months" && k !== "unchanged" && n).map(([k, n]) => `${n} ${COUNT_LABEL[k] ?? k}`);
  return parts.length ? parts.join(", ") : "No figure changed.";
}

function FeedBody({ d, reload }: { d: Feed; reload: () => void }) {
  const blockers = d.months.filter((m) => m.blocker);
  return (
    <div className="space-y-5">
      {blockers.length > 0 && (
        <Alert variant="destructive" size="lg" data-testid="safeops360-blocker">
          <CloudOff />
          <div>
            <AlertTitle>SafeOps360 could not be reached for {blockers.map((m) => fmtMonth(m.month)).join(", ")}</AlertTitle>
            <AlertDescription className="mt-1">
              These months cannot be locked until a sync succeeds: the portal shows a blocker rather than keeping figures SafeOps360 has not confirmed.
            </AlertDescription>
          </div>
        </Alert>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader className="pb-2"><CardDescription>Waiting for review</CardDescription></CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold tabular-nums" data-testid="waiting-review">{d.waitingReview}</p>
            <Link href="/review" className="text-sm text-primary-700 hover:underline">Open the review queue</Link>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2"><CardDescription>Restatements from SafeOps360</CardDescription></CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold tabular-nums" data-testid="restatement-count">{d.restatements.length}</p>
            <p className="text-sm text-slate-500">for months already locked</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2"><CardDescription>Link</CardDescription></CardHeader>
          <CardContent className="space-y-1 text-sm">
            <p className="flex items-center gap-2">
              {d.enabled ? <Badge className="border-emerald-200 bg-emerald-50 text-emerald-800">On</Badge> : <Badge className="border-slate-200 bg-slate-100 text-slate-600">Off</Badge>}
              {d.mock && <Badge className="border-amber-200 bg-amber-50 text-amber-900">Sandbox</Badge>}
              {d.mock && d.instanceUp === false && <Badge className="border-rose-200 bg-rose-50 text-rose-800" data-testid="instance-down">Down</Badge>}
            </p>
            {d.mock
              ? <p className="text-slate-600">Sample SafeOps360 inside the portal: no tenant or key to set up.</p>
              : <p className="text-slate-600">Tenant <span className="font-mono text-xs">{d.tenantRef}</span> · key <span className="font-mono text-xs">{d.keyId}</span></p>}
            <p className="text-slate-600">{d.scheduleText ?? "No schedule: sync by hand"}</p>
            <p className="text-slate-600">{d.autoApprove ? "Unchanged figures SafeOps360 has signed off are approved by rule" : "Every figure waits for a reviewer"}</p>
          </CardContent>
        </Card>
      </div>

      {d.restatements.length > 0 && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Restatement requests</CardTitle>
            <CardDescription>SafeOps360 changed figures of a locked month. Anyone who may approve restatements decides; the change reaches LTIFR only when approved.</CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="divide-y divide-slate-100" data-testid="restatement-groups">
              {d.restatements.map((g) => (
                <li key={g.id} className="flex flex-col gap-1 py-2 sm:flex-row sm:items-center sm:justify-between">
                  <span className="text-sm">
                    <span className="font-medium">{g.site ?? "—"} · {fmtMonth(g.periodMonth)}</span>
                    <span className="text-slate-600"> — {g.figures.map((f) => `${f.metric} ${fmtNum(f.newValue, f.unit)}`).join("; ")}</span>
                  </span>
                  <Link href={`/restatements/${g.id}`} className="text-sm text-primary-700 hover:underline">Decide</Link>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Months</CardTitle>
          <CardDescription>What SafeOps360 last said for each month the portal has asked about.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <Table data-testid="months-table">
              <TableHeader>
                <TableRow>
                  <TableHead>Month</TableHead>
                  <TableHead>Feed</TableHead>
                  <TableHead>Period</TableHead>
                  <TableHead>Signed off in SafeOps360</TableHead>
                  <TableHead>Last answer</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {d.months.map((m) => (
                  <TableRow key={m.month} data-month={m.month.slice(0, 7)} data-blocker={m.blocker || undefined}>
                    <TableCell className="whitespace-nowrap font-medium">{fmtMonth(m.month)}</TableCell>
                    <TableCell>
                      {m.blocker ? <Badge className="border-rose-200 bg-rose-50 text-rose-800"><AlertTriangle className="h-3 w-3" /> Blocker</Badge>
                        : m.status === "OK" ? <Badge className="border-emerald-200 bg-emerald-50 text-emerald-800">Up to date</Badge>
                          : <Badge className="border-amber-200 bg-amber-50 text-amber-900">{m.status}</Badge>}
                      {m.error && <span className="block max-w-xs text-xs text-slate-500">{m.error}</span>}
                    </TableCell>
                    <TableCell className="text-sm text-slate-600">{m.periodStatus ? m.periodStatus.replace(/_/g, " ").toLowerCase() : "—"}</TableCell>
                    <TableCell>{m.approvedInSource ? <ShieldCheck className="h-4 w-4 text-emerald-700" aria-label="Signed off" /> : <span className="text-slate-500">—</span>}</TableCell>
                    <TableCell className="whitespace-nowrap text-sm text-slate-600">{fmtDateTime(m.lastSuccessAt ?? m.lastAttemptAt)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <SyncList syncs={d.syncs} />
      {d.canConfigure && <LinkSettings d={d} onSaved={reload} />}
      {d.canDemo && <DemoControls months={d.months.map((m) => m.month.slice(0, 7))} instanceUp={d.instanceUp ?? true} onChanged={reload} />}
    </div>
  );
}

function SyncList({ syncs }: { syncs: Sync[] }) {
  const [open, setOpen] = useState<string | null>(null);
  const detail = useEsg<Sync>(open ? `/social/safeops360/syncs/${open}` : null);
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">Syncs</CardTitle>
        <CardDescription>The last 20 pulls from SafeOps360. Open one to see what each figure did.</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="overflow-x-auto">
          <Table data-testid="syncs-table">
            <TableHeader>
              <TableRow>
                <TableHead className="w-8" />
                <TableHead>Started</TableHead>
                <TableHead>By</TableHead>
                <TableHead>Months</TableHead>
                <TableHead>Result</TableHead>
                <TableHead>What happened</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {syncs.map((s) => (
                <Fragment key={s.id}>
                  <TableRow data-testid={`sync-${s.id}`} className="cursor-pointer" onClick={() => setOpen(open === s.id ? null : s.id)}>
                    <TableCell>{open === s.id ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}</TableCell>
                    <TableCell className="whitespace-nowrap text-sm">{fmtDateTime(s.startedAt)}</TableCell>
                    <TableCell className="text-sm">{s.by}</TableCell>
                    <TableCell className="whitespace-nowrap text-sm">{fmtMonth(s.from)}{s.to !== s.from && <> – {fmtMonth(s.to)}</>}</TableCell>
                    <TableCell><Badge className={SYNC_TONE[s.status] ?? SYNC_TONE.RUNNING}>{s.status.toLowerCase()}</Badge></TableCell>
                    <TableCell className="text-sm text-slate-600">{s.error ?? countsText(s.counts)}</TableCell>
                  </TableRow>
                  {open === s.id && (
                    <TableRow>
                      <TableCell colSpan={6} className="bg-slate-50">
                        <DataState state={detail} rows={3}>
                          {(x) => <>{x.reconciliation && <Reconciliation id={x.id} r={x.reconciliation} />}{!x.outcomes?.length ? <p className="text-sm text-slate-500">Every figure was unchanged.</p> : (
                            <ul className="space-y-1 text-sm" data-testid="sync-outcomes">
                              {x.outcomes.map((o, i) => (
                                <li key={i} className="flex flex-wrap gap-x-2">
                                  <span className="font-medium">{o.site} · {o.month}</span>
                                  <span className="font-mono text-xs text-slate-600">{o.metric}</span>
                                  <span className="tabular-nums">{fmtNum(o.value)}</span>
                                  <span className="text-slate-600">— {COUNT_LABEL[o.outcome] ?? o.outcome}{o.message ? `: ${o.message}` : ""}</span>
                                  {o.restatementId && <Link href={`/restatements/${o.restatementId}`} className="text-primary-700 hover:underline">restatement</Link>}
                                </li>
                              ))}
                            </ul>
                          )}</>}
                        </DataState>
                      </TableCell>
                    </TableRow>
                  )}
                </Fragment>
              ))}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  );
}

function Reconciliation({ id, r }: { id: string; r: Recon }) {
  const parts = Object.entries(r.summary).sort(([a], [b]) => (RECON_BAD.has(b) ? 1 : 0) - (RECON_BAD.has(a) ? 1 : 0));
  const bad = (r.rows ?? []).filter((x) => RECON_BAD.has(x.state));
  return (
    <div className="mb-3 space-y-2 rounded-md border border-slate-200 bg-white p-3" data-testid="reconciliation">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-medium">Reconciliation: {r.siteMonths} site-month{r.siteMonths === 1 ? "" : "s"} compared with the ledger</p>
        <a href={`/api/esg/social/safeops360/syncs/${id}/reconciliation.csv`} className="text-sm text-primary-700 hover:underline" data-testid="reconciliation-csv">Download the report (CSV)</a>
      </div>
      <ul className="flex flex-wrap gap-2 text-xs">
        {parts.map(([k, n]) => (
          <li key={k} data-state={k}><Badge className={RECON_BAD.has(k) ? "border-rose-200 bg-rose-50 text-rose-800" : "border-slate-200 bg-slate-50 text-slate-700"}>{n} {RECON_LABEL[k] ?? k}</Badge></li>
        ))}
      </ul>
      {bad.length > 0 && (
        <ul className="space-y-0.5 text-xs text-slate-700">
          {bad.slice(0, 20).map((x, i) => (
            <li key={i}>{x.site} · {x.month} · {x.metric ?? "—"}: SafeOps360 {x.safeops360 == null ? "—" : fmtNum(x.safeops360)}, portal {x.portal == null ? "—" : fmtNum(x.portal)} ({RECON_LABEL[x.state] ?? x.state})</li>
          ))}
        </ul>
      )}
    </div>
  );
}

function LinkSettings({ d, onSaved }: { d: Feed; onSaved: () => void }) {
  const act = useAction();
  const { toast } = useToast();
  const [enabled, setEnabled] = useState(d.enabled);
  const [autoApprove, setAutoApprove] = useState(d.autoApprove);
  const [schedule, setSchedule] = useState(d.schedule ?? "");
  const [reason, setReason] = useState("");
  async function save() {
    const r = await act.run("link", () => esgApi("/social/safeops360/link", { method: "PUT", json: { enabled, autoApprove, schedule: schedule.trim() || null, reason: reason || null } }));
    if (r) {
      toast({ title: "Link settings saved", variant: "success" });
      setReason("");
      onSaved();
    }
  }
  return (
    <Card data-testid="link-settings">
      <CardHeader className="pb-3">
        <CardTitle className="text-base">Link settings</CardTitle>
        <CardDescription>
          The signing secret is held on the server{d.secretSet ? " and is set" : " and is not set yet: whoever runs the portal adds it for this link"}. It is never shown or stored here.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap gap-6">
          <label className="flex items-center gap-2 text-sm"><Switch checked={enabled} onCheckedChange={setEnabled} data-testid="link-enabled" /> Pull from SafeOps360</label>
          <label className="flex items-center gap-2 text-sm"><Switch checked={autoApprove} onCheckedChange={setAutoApprove} data-testid="link-auto" /> Approve unchanged signed-off figures by rule</label>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="link-schedule">Schedule (cron, IST)</Label>
            <Input id="link-schedule" value={schedule} onChange={(e) => setSchedule(e.target.value)} placeholder="30 6 * * *" className="font-mono" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="link-reason">Reason for the change</Label>
            <Input id="link-reason" value={reason} onChange={(e) => setReason(e.target.value)} />
          </div>
        </div>
        <ActionError error={act.error} />
        <Button onClick={save} disabled={!!act.busy} data-testid="link-save">{act.busy === "link" && <Spinner />} Save</Button>
      </CardContent>
    </Card>
  );
}

type DemoIncident = { ref: string; site: string; date: string; category: string; group: string; employment: string; highConsequence: boolean; title: string; status: string; version: number };
type DemoMonth = { month: string; incidents: DemoIncident[]; sites: { siteCode: string; hours: number; signedOff: string | null }[]; categories: string[] };
const CATEGORY: Record<string, string> = {
  FATALITY: "Fatality", LTI: "Lost-time injury", MTC: "Medical treatment", RWC: "Restricted work", FAC: "First aid", NEAR_MISS: "Near miss", PROPERTY: "Property damage",
};

/** The SafeOps360 sandbox: change what SafeOps360 says, then sync and watch the figures follow. */
function DemoControls({ months, instanceUp, onChanged }: { months: string[]; instanceUp: boolean; onChanged: () => void }) {
  const [month, setMonth] = useState(months[0] ?? "");
  const st = useEsg<DemoMonth>(month ? `/social/safeops360/demo/incidents?month=${month}` : null);
  const act = useAction();
  const after = (p: Promise<unknown>) => p.then((r) => { if (r !== undefined) { st.reload(); onChanged(); } });
  return (
    <Card className="border-dashed" data-testid="demo-controls">
      <CardHeader className="pb-3">
        <CardTitle className="text-base">SafeOps360 sandbox</CardTitle>
        <CardDescription>This company is linked to a SafeOps360 sandbox. Changes here stand for work done in SafeOps360 itself; they reach the portal at the next sync.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap items-end gap-4">
          <div className="space-y-1.5">
            <Label htmlFor="demo-month">Month</Label>
            <Select id="demo-month" value={month} onValueChange={setMonth} className="w-40" data-testid="demo-month">
              {months.map((m) => <SelectItem key={m} value={m}>{fmtMonth(`${m}-01`)}</SelectItem>)}
            </Select>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <Switch checked={instanceUp} data-testid="demo-up"
              onCheckedChange={(v) => after(act.run("up", () => esgApi("/social/safeops360/demo/availability", { method: "POST", json: { available: v } })))} />
            SafeOps360 is up
          </label>
        </div>
        <ActionError error={act.error} />
        <DataState state={st} rows={4}>
          {(d) => (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-2">
                {d.sites.map((s) => (
                  <div key={s.siteCode} className="flex items-center gap-2 rounded-md border border-slate-200 px-3 py-1.5 text-sm">
                    <span className="font-medium">{s.siteCode}</span>
                    <span className="tabular-nums text-slate-600">{fmtNum(s.hours)} h</span>
                    {s.signedOff ? <span className="flex items-center gap-1 text-emerald-800"><CheckCircle2 className="h-3.5 w-3.5" /> signed off</span> : (
                      <Button size="sm" variant="outline" disabled={!!act.busy} data-testid={`demo-signoff-${s.siteCode}`}
                        onClick={() => after(act.run("signoff", () => esgApi("/social/safeops360/demo/signoff", { method: "POST", json: { siteCode: s.siteCode, month: d.month.slice(0, 7) } })))}>
                        Sign off
                      </Button>
                    )}
                  </div>
                ))}
              </div>
              <div className="overflow-x-auto">
                <Table data-testid="demo-incidents">
                  <TableHeader>
                    <TableRow>
                      <TableHead>Incident</TableHead>
                      <TableHead>Site</TableHead>
                      <TableHead>Date</TableHead>
                      <TableHead>Person</TableHead>
                      <TableHead>Category</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {d.incidents.map((i) => (
                      <TableRow key={i.ref} data-ref={i.ref}>
                        <TableCell>
                          <Link href={`/safeops360/incidents/${i.ref}`} className="font-mono text-xs text-primary-700 hover:underline">{i.ref}</Link>
                          <span className="block text-sm text-slate-700">{i.title}</span>
                        </TableCell>
                        <TableCell className="text-sm">{i.site}</TableCell>
                        <TableCell className="whitespace-nowrap text-sm">{i.date}</TableCell>
                        <TableCell className="text-sm">{i.group === "EMP" ? "Employee" : "Worker"}{i.employment === "OTHER" ? " (contract)" : ""}</TableCell>
                        <TableCell>
                          <Select aria-label={`Category of ${i.ref}`} value={i.category} className="w-44" data-testid={`demo-category-${i.ref}`}
                            onValueChange={(v) => after(act.run("cat", () => esgApi(`/social/safeops360/demo/incidents/${i.ref}`, { method: "PATCH", json: { category: v } })))}>
                            {d.categories.map((c) => <SelectItem key={c} value={c}>{CATEGORY[c] ?? c}</SelectItem>)}
                          </Select>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </div>
          )}
        </DataState>
      </CardContent>
    </Card>
  );
}
