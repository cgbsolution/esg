"use client";

// F5 — reporting periods (status, version, lock) and restatements. A locked
// month changes only through a restatement: reason + a named approver who is
// not the requester; approval creates a new record version and a diff.

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { ChevronRight, FilePenLine, Lock } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectItem } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { RequirePerm, useEsgMe } from "@/components/esg/esg-provider";
import { DataState, EmptyState, LoadingState, Spinner, StatusBadge } from "@/components/esg/ui";
import { ActionError, useAction } from "@/components/esg/core";
import { esgApi, useEsg } from "@/lib/esg/api";
import { fmtDateTime, fmtMonth, fmtNum, fmtValue } from "@/lib/esg/format";
import { approverText, type Restatement } from "@/lib/esg/restatements";
import { type CalcRestatement } from "@/components/esg/scope3";

type Period = { id: string; month: string; label: string; fy: string; status: string; version: number; lockedAt: string | null; lockedBy: string | null; openBlockers: number };
type Metric = { code: string; name: string; unit: string; allowedUnits: string[]; frequency?: string };

/** A month that has not begun can have a row already (an annual form is filed against the year's last month); it is not open. */
const notBegun = (p: Period) => p.status === "OPEN" && new Date(p.month) > new Date();

export default function PeriodsPage() {
  return (
    <RequirePerm perm="ESG.READ">
      <Periods />
    </RequirePerm>
  );
}

function Periods() {
  const { has } = useEsgMe();
  const periods = useEsg<Period[]>("/periods");
  const rs = useEsg<Restatement[]>("/restatements");
  const crs = useEsg<CalcRestatement[]>("/calc/restatements");
  const [open, setOpen] = useState(false);
  const [fy, setFy] = useState("");
  const fys = useMemo(() => Array.from(new Set((periods.data ?? []).map((p) => p.fy))), [periods.data]);
  const shown = (periods.data ?? []).filter((p) => !fy || p.fy === fy);

  return (
    <div className="space-y-5">
      <PageHeader title="Periods and restatements" description="Locked months are immutable. Changes go through a restatement with a reason and a named approver, and leave a before/after diff."
        breadcrumbs={[{ label: "Periods & restatements" }]}
        action={has("ESG.RESTATE_REQUEST") ? <Button onClick={() => setOpen(true)} data-testid="request-restatement"><FilePenLine className="h-4 w-4" /> Request restatement</Button> : undefined} />

      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-base">Restatements</CardTitle><CardDescription>Requests and decisions, newest first.</CardDescription></CardHeader>
        <CardContent>
          <DataState state={rs} rows={3}>
            {(rows) => rows.length === 0 ? <EmptyState title="No restatements yet" description="Restating a locked month starts here." /> : (
              <div className="overflow-x-auto">
                <Table data-testid="restatements-table">
                  <TableHeader><TableRow><TableHead>Period · site</TableHead><TableHead>Metric</TableHead><TableHead className="text-right">New value</TableHead><TableHead>Requested by</TableHead><TableHead>Approver</TableHead><TableHead>Status</TableHead><TableHead className="w-8" /></TableRow></TableHeader>
                  <TableBody>
                    {rows.map((r) => (
                      <TableRow key={r.id} data-testid="restatement-row" data-id={r.id}>
                        <TableCell className="text-sm"><Link href={`/restatements/${r.id}`} className="font-medium text-primary-700 hover:underline">{r.periodLabel}</Link><div className="text-xs text-slate-500">{r.siteName}</div></TableCell>
                        <TableCell className="text-sm">{r.metricName}</TableCell>
                        <TableCell className="text-right tabular-nums text-sm">{fmtNum(r.newValue)} {r.newUnit}</TableCell>
                        <TableCell className="text-sm">{r.requestedBy}<div className="text-xs text-slate-500">{fmtDateTime(r.createdAt)}</div></TableCell>
                        <TableCell className="text-sm">{approverText(r)}{r.origin === "safeops360" && <div className="text-xs text-slate-500">From SafeOps360</div>}</TableCell>
                        <TableCell><StatusBadge status={r.status} /></TableCell>
                        <TableCell><Link href={`/restatements/${r.id}`} aria-label="Open restatement" className="text-slate-400 hover:text-primary-700"><ChevronRight className="h-4 w-4" /></Link></TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </DataState>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-base">Calculation restatements</CardTitle>
          <CardDescription>Figures restated because a factor set, the GWP set, Scope 3 data for a closed year or the calculation method changed. One person asks; the approver they name decides. Asked for on <Link className="underline" href="/calculations">Calculations</Link>.</CardDescription></CardHeader>
        <CardContent>
          <DataState state={crs} rows={2}>
            {(rows) => rows.length === 0 ? <EmptyState title="No calculation restatements yet" description="A factor, GWP or method change is restated from the calculations page." /> : (
              <div className="overflow-x-auto">
                <Table data-testid="calc-restatements-table">
                  <TableHeader><TableRow><TableHead>Restatement</TableHead><TableHead>Years</TableHead><TableHead>Asked for by</TableHead><TableHead>Approver</TableHead><TableHead>Status</TableHead><TableHead className="w-8" /></TableRow></TableHeader>
                  <TableBody>
                    {rows.map((r) => (
                      <TableRow key={r.id} data-testid="calc-restatement-row" data-id={r.id}>
                        <TableCell className="text-sm"><Link href={r.href} className="font-medium text-primary-700 hover:underline">{r.title}</Link><div className="line-clamp-2 text-xs text-slate-500">{r.reason}</div></TableCell>
                        <TableCell className="whitespace-nowrap text-sm">{r.fys.join(", ") || "—"}</TableCell>
                        <TableCell className="text-sm">{r.requestedBy}<div className="text-xs text-slate-500">{fmtDateTime(r.createdAt)}</div></TableCell>
                        <TableCell className="text-sm">{r.approver}{r.decidedAt && <div className="text-xs text-slate-500">{fmtDateTime(r.decidedAt)}</div>}</TableCell>
                        <TableCell><StatusBadge status={r.status} /></TableCell>
                        <TableCell><Link href={r.href} aria-label="Open restatement" className="text-slate-400 hover:text-primary-700"><ChevronRight className="h-4 w-4" /></Link></TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </DataState>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-col gap-2 space-y-0 pb-2 sm:flex-row sm:items-center sm:justify-between">
          <div><CardTitle className="text-base">Reporting periods</CardTitle><CardDescription className="mt-1">Status, version and lock per month.</CardDescription></div>
          {fys.length > 0 && (
            <Select aria-label="Financial year" value={fy} onValueChange={setFy} className="w-44">
              <SelectItem value="">All years</SelectItem>
              {fys.map((f) => <SelectItem key={f} value={f}>{f}</SelectItem>)}
            </Select>
          )}
        </CardHeader>
        <CardContent>
          <DataState state={periods} rows={6} empty={(p) => p.length === 0}>
            {() => (
              <div className="overflow-x-auto">
                <Table data-testid="periods-table">
                  <TableHeader><TableRow><TableHead>Month</TableHead><TableHead>FY</TableHead><TableHead>Status</TableHead><TableHead className="text-right">Version</TableHead><TableHead>Locked</TableHead><TableHead className="text-right">Open blockers</TableHead></TableRow></TableHeader>
                  <TableBody>
                    {shown.map((p) => (
                      <TableRow key={p.id} data-testid={`period-row-${p.month.slice(0, 7)}`} data-status={p.status}>
                        <TableCell className="font-medium">{p.label}</TableCell>
                        <TableCell className="text-sm text-slate-600">{p.fy}</TableCell>
                        <TableCell><StatusBadge status={notBegun(p) ? "FUTURE" : p.status} /></TableCell>
                        <TableCell className="text-right tabular-nums">v{p.version}</TableCell>
                        <TableCell className="text-sm text-slate-600">{p.lockedAt ? <span className="flex items-center gap-1"><Lock className="h-3 w-3" /> {fmtDateTime(p.lockedAt)} · {p.lockedBy}</span> : "—"}</TableCell>
                        <TableCell className="text-right tabular-nums">{p.openBlockers ? <Link className="font-semibold text-rose-700 hover:underline" href={`/quality?month=${p.month.slice(0, 7)}&severity=BLOCKER&state=OPEN`}>{p.openBlockers}</Link> : 0}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </DataState>
        </CardContent>
      </Card>
      {open && <RequestDialog periods={periods.data ?? []} onClose={() => setOpen(false)} />}
    </div>
  );
}

function RequestDialog({ periods, onClose }: { periods: Period[]; onClose: () => void }) {
  const { me } = useEsgMe();
  const router = useRouter();
  const lockedMonths = periods.filter((p) => p.status === "LOCKED" || p.status === "RESTATED").map((p) => p.month.slice(0, 7));
  const metrics = useEsg<Metric[]>("/metrics");
  const approvers = useEsg<{ id: string; name: string; email: string }[]>("/restatements/approvers");
  const [plantId, setPlantId] = useState(me.sites[0]?.id ?? "");
  const [month, setMonth] = useState(lockedMonths[0] ?? "");
  const [metricCode, setMetricCode] = useState("");
  const [newValue, setNewValue] = useState("");
  const [newUnit, setNewUnit] = useState("");
  const [reason, setReason] = useState("");
  const [approverId, setApproverId] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const act = useAction();
  const metric = (metrics.data ?? []).find((m) => m.code === metricCode);
  useEffect(() => {
    if (!metricCode && metrics.data?.length) setMetricCode(metrics.data.find((m) => m.code === "ELEC_GRID_KWH")?.code ?? metrics.data[0].code);
  }, [metrics.data, metricCode]);
  useEffect(() => { if (metric) setNewUnit(metric.unit); }, [metric]);
  useEffect(() => { if (!approverId && approvers.data?.length) setApproverId(approvers.data[0].id); }, [approvers.data, approverId]);
  const cur = useEsg<any[]>(plantId && month && metricCode ? `/records?month=${month}&plantId=${plantId}&metricCode=${metricCode}` : null);
  const current = cur.data?.[0];

  async function submit() {
    setErr(null);
    if (!current) return setErr("There is no current record for this site, month and metric.");
    const v = Number(newValue);
    if (newValue.trim() === "" || Number.isNaN(v)) return setErr("Enter the restated value.");
    if (reason.trim().length < 10) return setErr("The reason must be at least 10 characters.");
    if (!approverId) return setErr("Choose an approver.");
    const r = await act.run("req", () => esgApi<{ id: string }>("/restatements", { method: "POST", json: { recordId: current.id, newValue: v, newUnit, reason: reason.trim(), approverId } }));
    if (r) router.push(`/restatements/${r.id}`);
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-xl overflow-y-auto" data-testid="restatement-dialog">
        <DialogHeader>
          <DialogTitle>Request a restatement</DialogTitle>
          <DialogDescription>Restate one value of a locked month. The approver you name must approve it before anything changes.</DialogDescription>
        </DialogHeader>
        {lockedMonths.length === 0 ? <p className="text-sm text-slate-500">No locked months yet.</p> : (
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5"><Label>Site</Label>
                <Select aria-label="Site" value={plantId} onValueChange={setPlantId} data-testid="rs-site">
                  {me.sites.map((s) => <SelectItem key={s.id} value={s.id}>{s.code} · {s.name}</SelectItem>)}
                </Select></div>
              <div className="space-y-1.5"><Label>Locked month</Label>
                <Select aria-label="Locked month" value={month} onValueChange={setMonth} data-testid="rs-month">
                  {lockedMonths.map((m) => <SelectItem key={m} value={m}>{fmtMonth(m)}</SelectItem>)}
                </Select></div>
            </div>
            <div className="space-y-1.5"><Label>Metric</Label>
              {metrics.loading && !metrics.data ? <LoadingState rows={1} /> : (
                <Select aria-label="Metric" value={metricCode} onValueChange={setMetricCode} data-testid="rs-metric">
                  {(metrics.data ?? []).map((m) => <SelectItem key={m.code} value={m.code}>{m.name}</SelectItem>)}
                </Select>
              )}</div>
            <div className="rounded-md border bg-slate-50 p-3 text-sm" data-testid="rs-current">
              {cur.loading ? <span className="flex items-center gap-2 text-slate-500"><Spinner /> Looking up the current record…</span>
                : current ? <span>Current value: <strong className="tabular-nums">{fmtValue(current.value, current.unit)}</strong> · v{current.version} · <StatusBadge status={current.status} /></span>
                  : <span className="text-slate-500">No current record for this combination.</span>}
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div className="col-span-2 space-y-1.5"><Label htmlFor="rs-value">Restated value</Label>
                <Input id="rs-value" type="number" step="any" value={newValue} onChange={(e) => setNewValue(e.target.value)} data-testid="rs-value" /></div>
              <div className="space-y-1.5"><Label>Unit</Label>
                <Select aria-label="Unit" value={newUnit} onValueChange={setNewUnit} data-testid="rs-unit">
                  {(metric?.allowedUnits ?? [newUnit]).filter(Boolean).map((u) => <SelectItem key={u} value={u}>{u}</SelectItem>)}
                </Select></div>
            </div>
            <div className="space-y-1.5"><Label htmlFor="rs-reason">Reason (at least 10 characters)</Label>
              <Textarea id="rs-reason" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} data-testid="rs-reason" /></div>
            <div className="space-y-1.5"><Label>Approver</Label>
              {approvers.data && approvers.data.length === 0 ? <p className="text-sm text-rose-700">No other person can approve restatements.</p> : (
                <Select aria-label="Approver" value={approverId} onValueChange={setApproverId} data-testid="rs-approver">
                  {(approvers.data ?? []).map((a) => <SelectItem key={a.id} value={a.id}>{a.name} · {a.email}</SelectItem>)}
                </Select>
              )}</div>
          </div>
        )}
        {err && <p className="text-sm text-rose-700" data-testid="rs-error">{err}</p>}
        <ActionError error={act.error} />
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={submit} disabled={!!act.busy || lockedMonths.length === 0} data-testid="rs-submit">{act.busy ? <Spinner /> : <FilePenLine className="h-4 w-4" />} Send for approval</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
