"use client";

// WP09 — safety figures with and without SafeOps360. Where each site's figures come from; for a site on the monthly
// return, its light incident register and the return filed from it (the injury counts are the register's, worked
// out with the same rules SafeOps360 uses; the hours are entered); the safety ledger of a year with each figure's
// source, reference, arrival time and approver; and the safety import. SafeOps360 figures are read-only here.

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Fragment, Suspense, useEffect, useMemo, useState } from "react";
import { AlertTriangle, ChevronDown, ChevronRight, Download, ExternalLink, Lock, Upload } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectItem } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/components/ui/toast";
import { RequirePerm } from "@/components/esg/esg-provider";
import { ActionError, useAction } from "@/components/esg/core";
import { SafetyOverview, SafetySources, SourceBadge } from "@/components/esg/safety-sources";
import { DataState, EmptyState, Spinner } from "@/components/esg/ui";
import { esgApi, esgDownload, esgUpload, useEsg } from "@/lib/esg/api";
import { STATUS_LABEL, fmtDate, fmtDateTime, fmtMonth, fmtNum } from "@/lib/esg/format";

type Fig = { recordId: string; value: number; status: string; origin: string; source: string; sourceRef: string | null; syncedAt: string | null; maker: string | null; approvedBy: string | null; version: number; readOnly: boolean; incidents: { ref: string; title: string | null; url: string | null }[] };
type Incident = { id: string; ref: string; plantId: string; date: string; category: string; group: string; employment: string; highConsequence: boolean; title: string; status: string; voidReason: string | null; recordedBy?: string | null };
type MonthState = {
  plantId: string; site: string; siteName: string; month: string; source: string; label: string; fromMonth: string | null; periodStatus: string | null;
  incidents: Incident[]; register: Record<string, number>; registerRefs: Record<string, string[]>; registerChanged: string[];
  hours: Record<string, number | null>; hsTrained: number | null; figures: Record<string, Fig>; canRecord: boolean; canFile: boolean; readOnly: boolean;
};
type LedgerRow = { plantId: string; site: string; month: string; source: string; label: string; periodStatus: string | null; figures: Record<string, Fig>; approved: boolean; mixed: boolean; origins: string[] };
type Ledger = { fy: string; codes: { code: string; name: string; unit: string }[]; rows: LedgerRow[] };

const CATEGORY: Record<string, string> = {
  FATALITY: "Fatality", LTI: "Lost-time injury", MTC: "Medical treatment case", RWC: "Restricted work case", FAC: "First aid case", NEAR_MISS: "Near miss", PROPERTY: "Property damage",
};
const GROUP: Record<string, string> = { EMP: "Employee", WRK: "Worker" };
const BUCKETS: [string, string][] = [["EMP_PERM", "Permanent employees"], ["EMP_OTHER", "Other employees"], ["WRK_PERM", "Permanent workers"], ["WRK_OTHER", "Other workers"]];
const COUNTS: [string, string][] = [
  ["LTI_EMP_COUNT", "Lost-time injuries, employees"], ["LTI_WRK_COUNT", "Lost-time injuries, workers"], ["FATALITY_EMP_COUNT", "Fatalities, employees"],
  ["FATALITY_WRK_COUNT", "Fatalities, workers"], ["HCI_EMP_COUNT", "High-consequence injuries, employees"], ["HCI_WRK_COUNT", "High-consequence injuries, workers"],
  ["RECORDABLE_EMP_COUNT", "Recordable injuries, employees"], ["RECORDABLE_WRK_COUNT", "Recordable injuries, workers"], ["SAFETY_INCIDENT_COUNT", "Safety incidents"],
  ["NEAR_MISS_COUNT", "Near misses"],
];
const ORIGIN: Record<string, string> = { safeops360: "SafeOps360", register: "Monthly return", import: "Safety import", module: "Safety module" };
const fyOf = (iso: string) => { const y = Number(iso.slice(0, 4)), m = Number(iso.slice(5, 7)); const s = m >= 4 ? y : y - 1; return `FY ${s}-${String((s + 1) % 100).padStart(2, "0")}`; };

export default function SafetyPage() {
  return (
    <RequirePerm perm="ESG.READ">
      <Suspense>
        <Safety />
      </Suspense>
    </RequirePerm>
  );
}

function Safety() {
  const st = useEsg<SafetyOverview>("/safety");
  const sp = useSearchParams();
  const router = useRouter();
  const tab = sp.get("tab") ?? "return";
  const setTab = (t: string) => { const q = new URLSearchParams(sp.toString()); q.set("tab", t); router.replace(`/safety?${q}`); };
  return (
    <div className="space-y-5">
      <PageHeader
        title="Safety"
        description="Hours worked, injuries and incidents for BRSR Principle 3, split into employees and workers, permanent and other. Each site's figures come from one source a month: SafeOps360, the site's monthly return from its incident register, or the safety import."
        breadcrumbs={[{ label: "Safety" }]}
      />
      <DataState state={st} rows={6}>
        {(d) => (
          <div className="space-y-5">
            <SafetySources data={d} onChanged={st.reload} />
            <Tabs value={tab} onValueChange={setTab}>
              <TabsList>
                <TabsTrigger value="return" data-testid="tab-return">Monthly return</TabsTrigger>
                <TabsTrigger value="ledger" data-testid="tab-ledger">Safety ledger</TabsTrigger>
                <TabsTrigger value="import" data-testid="tab-import">Import</TabsTrigger>
              </TabsList>
              <TabsContent value="return" className="pt-4"><MonthlyReturn d={d} /></TabsContent>
              <TabsContent value="ledger" className="pt-4"><SafetyLedger d={d} /></TabsContent>
              <TabsContent value="import" className="pt-4"><SafetyImport d={d} /></TabsContent>
            </Tabs>
          </div>
        )}
      </DataState>
    </div>
  );
}

// ── one site-month: the register and the return ────────────────────────────
function MonthlyReturn({ d }: { d: SafetyOverview }) {
  const sp = useSearchParams();
  const router = useRouter();
  // the latest open month that has ended (its return is due), else the latest open month
  const recent = useMemo(() => [...d.openMonths].reverse(), [d.openMonths]);
  const ended = (iso: string) => new Date(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)), 1) <= new Date();
  const site = sp.get("site") ?? d.sites.find((s) => s.source === "MANUAL")?.plantId ?? d.sites[0]?.plantId ?? "";
  const month = sp.get("month") ?? (recent.find(ended) ?? recent[0] ?? "").slice(0, 7);
  const go = (k: string, v: string) => { const q = new URLSearchParams(sp.toString()); q.set(k, v); q.set("tab", "return"); router.replace(`/safety?${q}`); };
  const st = useEsg<MonthState>(site && month ? `/safety/months/${site}/${month}` : null);
  if (!d.sites.length) return <EmptyState title="No site reports safety yet" description="Manufacturing sites report hours worked and injuries every month." />;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="space-y-1.5" data-testid="return-site">
          <Label htmlFor="r-site">Site</Label>
          <Select id="r-site" value={site} onValueChange={(v) => go("site", v)}>
            {d.sites.map((s) => <SelectItem key={s.plantId} value={s.plantId}>{s.code} — {s.name}</SelectItem>)}
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="r-month">Month</Label>
          <Input id="r-month" type="month" value={month} onChange={(e) => e.target.value && go("month", e.target.value)} data-testid="return-month" />
        </div>
      </div>
      {st.data || st.loading || st.error ? <DataState state={st} rows={5}>{(m) => <MonthView m={m} d={d} reload={st.reload} />}</DataState> : null}
    </div>
  );
}

function MonthView({ m, d, reload }: { m: MonthState; d: SafetyOverview; reload: () => void }) {
  const locked = m.periodStatus === "LOCKED" || m.periodStatus === "RESTATED";
  return (
    <div className="space-y-4" data-testid="safety-month" data-source={m.source} data-site={m.site} data-month={m.month.slice(0, 7)}>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="font-medium">{m.site} · {fmtMonth(m.month)}</span>
        <SourceBadge source={m.source} />
        {m.periodStatus && <Badge className="border-slate-200 bg-slate-50 text-slate-700">{locked && <Lock className="h-3 w-3" />} {STATUS_LABEL[m.periodStatus] ?? m.periodStatus}</Badge>}
      </div>
      {m.source === "SAFEOPS360" && (
        <Alert data-testid="feed-read-only">
          <AlertTitle>From SafeOps360: read-only here</AlertTitle>
          <AlertDescription>{m.site}&apos;s safety figures for {fmtMonth(m.month)} come from SafeOps360. A wrong figure is corrected in SafeOps360 and the next sync brings the change (for a closed month, as a restatement request). <Link href="/safeops360" className="text-primary-700 underline">SafeOps360 safety feed</Link></AlertDescription>
        </Alert>
      )}
      {m.source === "IMPORT" && (
        <Alert><AlertTitle>From the safety import</AlertTitle><AlertDescription>{m.site} reports {fmtMonth(m.month)} through the safety import: see the Import tab.</AlertDescription></Alert>
      )}
      {locked && m.source === "MANUAL" && (
        <Alert><Lock /><AlertTitle>{fmtMonth(m.month)} is locked</AlertTitle><AlertDescription>The register and the return are kept as they were filed. A correction goes through a restatement.</AlertDescription></Alert>
      )}
      {m.source === "MANUAL" && <Register m={m} d={d} reload={reload} />}
      {m.source === "MANUAL" && <ReturnForm m={m} reload={reload} />}
      <MonthFigures m={m} />
    </div>
  );
}

function Register({ m, d, reload }: { m: MonthState; d: SafetyOverview; reload: () => void }) {
  const [adding, setAdding] = useState(false);
  return (
    <Card data-testid="incident-register">
      <CardHeader className="pb-3">
        <CardTitle className="text-base">Incident register</CardTitle>
        <CardDescription>Every injury, near miss and other incident of the month. The return&apos;s injury counts are worked out from it: a lost-time injury or a fatality counts for its own figure and as recordable, a high-consequence injury is one marked so that is not a fatality, and a near miss is not a safety incident.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {m.incidents.length === 0 ? <p className="text-sm text-slate-600">No incident recorded for {fmtMonth(m.month)}.</p> : (
          <div className="overflow-x-auto">
            <Table data-testid="incidents-table">
              <TableHeader><TableRow><TableHead>Reference</TableHead><TableHead>Date</TableHead><TableHead>What</TableHead><TableHead>Person</TableHead><TableHead>Description</TableHead><TableHead /></TableRow></TableHeader>
              <TableBody>
                {m.incidents.map((i) => <IncidentRow key={i.id} i={i} canEdit={m.canRecord} reload={reload} />)}
              </TableBody>
            </Table>
          </div>
        )}
        {m.canRecord && (adding ? <IncidentForm m={m} d={d} onDone={() => { setAdding(false); reload(); }} /> : (
          <Button variant="outline" size="sm" onClick={() => setAdding(true)} data-testid="incident-add">Record an incident</Button>
        ))}
      </CardContent>
    </Card>
  );
}

function IncidentRow({ i, canEdit, reload }: { i: Incident; canEdit: boolean; reload: () => void }) {
  const act = useAction();
  const [voiding, setVoiding] = useState(false);
  const [reason, setReason] = useState("");
  async function doVoid() {
    if (await act.run("void", () => esgApi(`/safety/incidents/${i.id}/void`, { method: "POST", json: { reason } }))) { setVoiding(false); reload(); }
  }
  const voided = i.status === "VOID";
  return (
    <TableRow data-testid="incident-row" data-ref={i.ref} data-category={i.category} data-status={i.status} className={voided ? "text-slate-400 line-through" : undefined}>
      <TableCell className="whitespace-nowrap font-mono text-xs">{i.ref}</TableCell>
      <TableCell className="whitespace-nowrap text-sm">{fmtDate(i.date)}</TableCell>
      <TableCell className="text-sm">{CATEGORY[i.category] ?? i.category}{i.highConsequence && <Badge className="ml-1 border-rose-200 bg-rose-50 text-rose-800">high consequence</Badge>}</TableCell>
      <TableCell className="whitespace-nowrap text-sm">{GROUP[i.group]}, {i.employment === "PERM" ? "permanent" : "other"}</TableCell>
      <TableCell className="text-sm">{i.title}{voided && i.voidReason && <span className="block text-xs no-underline">Voided: {i.voidReason}</span>}</TableCell>
      <TableCell className="text-right">
        {canEdit && !voided && (voiding ? (
          <span className="flex items-center gap-1">
            <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Why it is void" className="h-8 w-40" data-testid="incident-void-reason" />
            <Button size="sm" variant="outline" onClick={doVoid} disabled={reason.trim().length < 3 || !!act.busy} data-testid="incident-void-confirm">Void</Button>
          </span>
        ) : <Button size="sm" variant="ghost" onClick={() => setVoiding(true)} data-testid="incident-void">Void</Button>)}
        <ActionError error={act.error} title="Not voided" />
      </TableCell>
    </TableRow>
  );
}

function IncidentForm({ m, d, onDone }: { m: MonthState; d: SafetyOverview; onDone: () => void }) {
  const act = useAction();
  const [f, setF] = useState({ occurredOn: m.month.slice(0, 8) + "01", category: "MTC", personGroup: "WRK", employment: "PERM", highConsequence: false, title: "" });
  async function save() {
    if (await act.run("add", () => esgApi("/safety/incidents", { method: "POST", json: { ...f, plantId: m.plantId } }))) onDone();
  }
  return (
    <div className="space-y-3 rounded-md border border-slate-200 p-3" data-testid="incident-form">
      <div className="grid gap-3 sm:grid-cols-4">
        <div className="space-y-1.5"><Label htmlFor="i-date">Date</Label><Input id="i-date" type="date" value={f.occurredOn} onChange={(e) => setF({ ...f, occurredOn: e.target.value })} data-testid="incident-date" /></div>
        <div className="space-y-1.5" data-testid="incident-category"><Label htmlFor="i-cat">What happened</Label>
          <Select id="i-cat" value={f.category} onValueChange={(v) => setF({ ...f, category: v })}>{d.categories.map((c) => <SelectItem key={c} value={c}>{CATEGORY[c] ?? c}</SelectItem>)}</Select></div>
        <div className="space-y-1.5" data-testid="incident-group"><Label htmlFor="i-grp">Person</Label>
          <Select id="i-grp" value={f.personGroup} onValueChange={(v) => setF({ ...f, personGroup: v })}><SelectItem value="EMP">Employee</SelectItem><SelectItem value="WRK">Worker</SelectItem></Select></div>
        <div className="space-y-1.5" data-testid="incident-employment"><Label htmlFor="i-emp">Employment</Label>
          <Select id="i-emp" value={f.employment} onValueChange={(v) => setF({ ...f, employment: v })}><SelectItem value="PERM">Permanent</SelectItem><SelectItem value="OTHER">Other than permanent</SelectItem></Select></div>
      </div>
      <div className="space-y-1.5"><Label htmlFor="i-title">Description</Label><Input id="i-title" value={f.title} maxLength={200} onChange={(e) => setF({ ...f, title: e.target.value })} data-testid="incident-title" /></div>
      <label className="flex items-center gap-2 text-sm"><Checkbox checked={f.highConsequence} onCheckedChange={(v) => setF({ ...f, highConsequence: v === true })} data-testid="incident-hci" /> High-consequence injury (one the person does not recover from fully within six months)</label>
      <div className="flex gap-2">
        <Button size="sm" onClick={save} disabled={f.title.trim().length < 3 || !!act.busy} data-testid="incident-save">{act.busy ? <Spinner /> : null} Record</Button>
        <Button size="sm" variant="ghost" onClick={onDone}>Cancel</Button>
      </div>
      <ActionError error={act.error} title="Not recorded" />
    </div>
  );
}

function ReturnForm({ m, reload }: { m: MonthState; reload: () => void }) {
  const act = useAction();
  const { toast } = useToast();
  const [h, setH] = useState<Record<string, string>>({});
  const [trained, setTrained] = useState("");
  const [note, setNote] = useState("");
  useEffect(() => {
    setH(Object.fromEntries(BUCKETS.map(([k]) => [k, m.hours[k] == null ? "" : String(m.hours[k])])));
    setTrained(m.hsTrained == null ? "" : String(m.hsTrained));
  }, [m.plantId, m.month, m.hours, m.hsTrained]);
  const total = BUCKETS.reduce((a, [k]) => a + (Number(h[k]) || 0), 0);
  const ready = BUCKETS.every(([k]) => h[k] !== "" && Number(h[k]) >= 0) && trained !== "";
  const filedAll = Object.keys(m.figures).length > 0;
  async function file() {
    const r = await act.run("file", () => esgApi<{ filed: number; unchanged: number }>(`/safety/months/${m.plantId}/${m.month.slice(0, 7)}/return`, {
      method: "POST", json: { ...Object.fromEntries(BUCKETS.map(([k]) => [k, Number(h[k])])), hsTrained: Number(trained), note: note || null },
    }));
    if (r) {
      toast({ title: r.filed ? `Return filed: ${r.filed} figure${r.filed === 1 ? "" : "s"} sent for review` : "Nothing changed", description: r.unchanged ? `${r.unchanged} approved figures unchanged.` : undefined, variant: "success" });
      setNote("");
      reload();
    }
  }
  return (
    <Card data-testid="return-form">
      <CardHeader className="pb-3">
        <CardTitle className="text-base">Monthly safety return</CardTitle>
        <CardDescription>The hours worked and the people trained as the site records them; the injury counts as the register gives them. Each new or changed figure waits for review by someone else, with the register extract as its evidence.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {m.registerChanged.length > 0 && (
          <Alert variant="warning" data-testid="register-changed"><AlertTriangle /><AlertTitle>The register changed since the return was filed</AlertTitle><AlertDescription>File the return again so the counts follow the register ({m.registerChanged.length} figure{m.registerChanged.length === 1 ? "" : "s"} differ).</AlertDescription></Alert>
        )}
        <div className="grid gap-3 sm:grid-cols-5">
          {BUCKETS.map(([k, label]) => (
            <div key={k} className="space-y-1.5">
              <Label htmlFor={`h-${k}`}>Hours, {label.toLowerCase()}</Label>
              <Input id={`h-${k}`} inputMode="decimal" value={h[k] ?? ""} disabled={!m.canFile} onChange={(e) => setH({ ...h, [k]: e.target.value })} data-testid={`hours-${k}`} />
            </div>
          ))}
          <div className="space-y-1.5">
            <Label htmlFor="h-trained">People trained on safety</Label>
            <Input id="h-trained" inputMode="numeric" value={trained} disabled={!m.canFile} onChange={(e) => setTrained(e.target.value)} data-testid="hours-trained" />
          </div>
        </div>
        <p className="text-sm text-slate-600">Hours worked in all: <span className="font-medium tabular-nums" data-testid="hours-total">{fmtNum(total, "h")}</span></p>
        <div className="overflow-x-auto">
          <Table data-testid="register-counts">
            <TableHeader><TableRow><TableHead>From the register</TableHead><TableHead className="text-right">Count</TableHead><TableHead>Incidents</TableHead></TableRow></TableHeader>
            <TableBody>
              {COUNTS.map(([k, label]) => (
                <TableRow key={k} data-code={k}>
                  <TableCell className="text-sm">{label}</TableCell>
                  <TableCell className="text-right tabular-nums">{fmtNum(m.register[k] ?? 0)}</TableCell>
                  <TableCell className="font-mono text-xs text-slate-600">{(m.registerRefs[k] ?? []).join(" ")}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        {m.canFile && (
          <div className="flex flex-wrap items-end gap-3">
            <div className="min-w-64 flex-1 space-y-1.5"><Label htmlFor="r-note">Note for the reviewer</Label><Input id="r-note" value={note} maxLength={1000} onChange={(e) => setNote(e.target.value)} /></div>
            <Button onClick={file} disabled={!ready || !!act.busy} data-testid="return-file">{act.busy ? <Spinner /> : null} {filedAll ? "File the return again" : "File the return"}</Button>
          </div>
        )}
        <ActionError error={act.error} title="The return was not filed" />
      </CardContent>
    </Card>
  );
}

function MonthFigures({ m }: { m: MonthState }) {
  const codes = Object.keys(m.figures);
  if (!codes.length) return <p className="text-sm text-slate-600" data-testid="no-figures">No safety figure in the ledger for {m.site}, {fmtMonth(m.month)} yet.</p>;
  return (
    <Card>
      <CardHeader className="pb-3"><CardTitle className="text-base">In the ledger</CardTitle><CardDescription>Each figure with where it came from, when it arrived and who approved it.</CardDescription></CardHeader>
      <CardContent className="overflow-x-auto">
        <FigureTable figs={m.figures} />
      </CardContent>
    </Card>
  );
}

const NAMES: Record<string, string> = {
  MANHOURS_H: "Hours worked", MANHOURS_EMP_PERM_H: "Hours, permanent employees", MANHOURS_EMP_OTHER_H: "Hours, other employees", MANHOURS_WRK_PERM_H: "Hours, permanent workers",
  MANHOURS_WRK_OTHER_H: "Hours, other workers", LTI_COUNT: "Lost-time injuries", FATALITY_COUNT: "Fatalities", RECORDABLE_COUNT: "Recordable injuries", HS_TRAINED_COUNT: "People trained on safety",
  ...Object.fromEntries(COUNTS),
};

function FigureTable({ figs }: { figs: Record<string, Fig> }) {
  return (
    <Table data-testid="figure-table">
      <TableHeader><TableRow><TableHead>Figure</TableHead><TableHead className="text-right">Value</TableHead><TableHead>Status</TableHead><TableHead>Source</TableHead><TableHead>Arrived</TableHead><TableHead>Approved by</TableHead><TableHead>Incidents</TableHead></TableRow></TableHeader>
      <TableBody>
        {Object.entries(figs).sort(([a], [b]) => a.localeCompare(b)).map(([code, f]) => (
          <TableRow key={code} data-testid="figure-row" data-code={code} data-origin={f.origin} data-readonly={f.readOnly || undefined}>
            <TableCell className="text-sm">{NAMES[code] ?? code}</TableCell>
            <TableCell className="text-right tabular-nums">{fmtNum(f.value)}</TableCell>
            <TableCell className="text-sm">{STATUS_LABEL[f.status] ?? f.status}</TableCell>
            <TableCell className="text-sm">{ORIGIN[f.origin] ?? f.origin}{f.readOnly && <Lock className="ml-1 inline h-3 w-3 text-slate-400" aria-label="Read-only" />}<span className="block font-mono text-[11px] text-slate-500">{f.sourceRef}</span></TableCell>
            <TableCell className="whitespace-nowrap text-sm text-slate-600">{fmtDateTime(f.syncedAt)}</TableCell>
            <TableCell className="text-sm">{f.approvedBy ?? "—"}</TableCell>
            <TableCell className="text-xs">
              {f.incidents.map((i) => f.origin === "safeops360"
                ? <Link key={i.ref} href={`/safeops360/incidents/${encodeURIComponent(i.ref)}`} className="mr-2 font-mono text-primary-700 hover:underline" data-testid="drill-incident">{i.ref}</Link>
                : <span key={i.ref} className="mr-2 font-mono text-slate-600">{i.ref}</span>)}
              <Link href={`/records/${f.recordId}`} className="text-primary-700 hover:underline" aria-label="Open the entry"><ExternalLink className="inline h-3 w-3" /></Link>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

// ── the ledger ──────────────────────────────────────────────────────────────
function SafetyLedger({ d }: { d: SafetyOverview }) {
  const now = new Date().toISOString().slice(0, 10);
  const [fy, setFy] = useState(fyOf(d.openMonths[0] ?? now));
  const [site, setSite] = useState("");
  const st = useEsg<Ledger>(`/safety/ledger?fy=${encodeURIComponent(fy)}${site ? `&site=${site}` : ""}`);
  const [open, setOpen] = useState<string | null>(null);
  const start = Number(fyOf(now).slice(3, 7));
  const fys = [0, 1, 2, 3].map((k) => `FY ${start - k}-${String((start - k + 1) % 100).padStart(2, "0")}`);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-3">
        <div className="space-y-1.5" data-testid="ledger-fy"><Label htmlFor="l-fy">Year</Label>
          <Select id="l-fy" value={fy} onValueChange={setFy}>{fys.map((f) => <SelectItem key={f} value={f}>{f}</SelectItem>)}</Select></div>
        <div className="space-y-1.5" data-testid="ledger-site"><Label htmlFor="l-site">Site</Label>
          <Select id="l-site" value={site} onValueChange={setSite}><SelectItem value="">All sites</SelectItem>{d.sites.map((s) => <SelectItem key={s.plantId} value={s.plantId}>{s.code}</SelectItem>)}</Select></div>
      </div>
      <DataState state={st} rows={8} empty={(x) => !x.rows.length}>
        {(l) => (
          <div className="overflow-x-auto">
            <Table data-testid="safety-ledger">
              <TableHeader>
                <TableRow>
                  <TableHead className="w-8" /><TableHead>Month</TableHead><TableHead>Site</TableHead><TableHead>Source</TableHead>
                  <TableHead className="text-right">Hours</TableHead><TableHead className="text-right">LTI (emp / wrk)</TableHead><TableHead className="text-right">Fatalities</TableHead>
                  <TableHead className="text-right">Recordable</TableHead><TableHead className="text-right">High-consequence</TableHead><TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {l.rows.map((r) => {
                  const k = `${r.plantId}:${r.month}`, v = (c: string) => r.figures[c]?.value;
                  return (
                    <Fragment key={k}>
                      <TableRow data-testid="ledger-row" data-site={r.site} data-month={r.month.slice(0, 7)} data-source={r.source} data-origins={r.origins.join(" ")} data-mixed={r.mixed || undefined}
                        className="cursor-pointer" onClick={() => setOpen(open === k ? null : k)}>
                        <TableCell>{open === k ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}</TableCell>
                        <TableCell className="whitespace-nowrap text-sm">{fmtMonth(r.month)}</TableCell>
                        <TableCell className="text-sm font-medium">{r.site}</TableCell>
                        <TableCell><SourceBadge source={r.source} />{r.mixed && <Badge className="ml-1 border-amber-200 bg-amber-50 text-amber-900">mixed</Badge>}</TableCell>
                        <TableCell className="text-right tabular-nums">{fmtNum(v("MANHOURS_H"))}</TableCell>
                        <TableCell className="text-right tabular-nums">{fmtNum(v("LTI_EMP_COUNT"))} / {fmtNum(v("LTI_WRK_COUNT"))}</TableCell>
                        <TableCell className="text-right tabular-nums">{fmtNum(v("FATALITY_COUNT"))}</TableCell>
                        <TableCell className="text-right tabular-nums">{fmtNum(v("RECORDABLE_COUNT"))}</TableCell>
                        <TableCell className="text-right tabular-nums">{fmtNum((v("HCI_EMP_COUNT") ?? 0) + (v("HCI_WRK_COUNT") ?? 0))}</TableCell>
                        <TableCell className="text-sm">{r.approved ? "Approved" : "Waiting for review"}</TableCell>
                      </TableRow>
                      {open === k && (
                        <TableRow><TableCell colSpan={10} className="bg-slate-50">
                          <FigureTable figs={r.figures} />
                          {r.source === "MANUAL" && <Link href={`/safety?tab=return&site=${r.plantId}&month=${r.month.slice(0, 7)}`} className="text-sm text-primary-700 hover:underline">Open the register and the return</Link>}
                        </TableCell></TableRow>
                      )}
                    </Fragment>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </DataState>
    </div>
  );
}

// ── the import ──────────────────────────────────────────────────────────────
type ImportResult = { file: string; lines: number; filed: number; unchanged: number; results: { site: string; month: string; filed: number; unchanged: number }[] };

function SafetyImport({ d }: { d: SafetyOverview }) {
  const act = useAction();
  const { toast } = useToast();
  const [file, setFile] = useState<File | null>(null);
  const [res, setRes] = useState<ImportResult | null>(null);
  const onImport = d.sites.some((s) => s.source === "IMPORT" || s.next?.source === "IMPORT");
  async function upload() {
    if (!file) return;
    const r = await act.run("up", () => esgUpload<ImportResult>("/safety/import", file));
    if (r) { setRes(r); toast({ title: `${r.filed} figures sent for review`, description: `${r.lines} site-months read from ${r.file}.`, variant: "success" }); }
  }
  const problems: string[] = (act.error as any)?.detail?.problems ?? [];
  return (
    <Card data-testid="safety-import">
      <CardHeader className="pb-3">
        <CardTitle className="text-base">Safety import</CardTitle>
        <CardDescription>For sites whose source is the safety import: one line per site and month with the hours of each group, the people trained and the injury counts. Every line is checked first; nothing is filed if one is wrong. Each new or changed figure then waits for review by someone else.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {!onImport && <p className="text-sm text-slate-600" data-testid="import-no-site">No site reports through the safety import. An administrator chooses it as a site&apos;s source above.</p>}
        <p className="text-sm text-slate-600">Columns: <span className="font-mono text-xs">{d.importColumns.join(", ")}</span></p>
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="outline" size="sm" onClick={() => esgDownload("/safety/import/template", "safety-import.csv")} data-testid="import-template"><Download className="h-4 w-4" /> Template</Button>
          {d.canImport && <>
            <Input type="file" accept=".csv,text/csv" className="max-w-xs" onChange={(e) => setFile(e.target.files?.[0] ?? null)} data-testid="import-file" />
            <Button size="sm" onClick={upload} disabled={!file || !!act.busy} data-testid="import-upload">{act.busy ? <Spinner /> : <Upload className="h-4 w-4" />} Import</Button>
          </>}
        </div>
        <ActionError error={act.error} title="Nothing was filed" />
        {problems.length > 0 && <ul className="list-disc pl-5 text-sm text-rose-800" data-testid="import-problems">{problems.map((p, i) => <li key={i}>{p}</li>)}</ul>}
        {res && (
          <ul className="text-sm" data-testid="import-results">
            {res.results.map((r) => <li key={`${r.site}-${r.month}`}>{r.site} · {r.month}: {r.filed} sent for review, {r.unchanged} unchanged</li>)}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
