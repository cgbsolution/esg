"use client";

// F12 — apparel chemistry: inventory screened against the RSL / MRSL,
// conformance per site, failures raised as CAPAs, wastewater results per
// facility and the input-certificate validity tracker.

import { useState } from "react";
import { AlertTriangle, CalendarClock, CheckCircle2, FlaskConical, PlayCircle, ShieldAlert, XCircle } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Select, SelectItem } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { RequirePerm } from "@/components/esg/esg-provider";
import { DataState, EmptyState, Section, Spinner } from "@/components/esg/ui";
import { CountCard } from "../value-chain/parts";
import { esgApi, EsgApiError, useEsg } from "@/lib/esg/api";
import { count, fmtDate, fmtDateTime, fmtNum, fmtValue } from "@/lib/esg/format";

type SiteRow = {
  plantId: string; siteCode: string; siteName: string; total: number; conformant: number; nonConformant: number; unscreened: number;
  screenedAt: string | null; status: string; screenedPct: number; openCapas: number; wastewaterTests: number; wastewaterFailures: number;
};
type Summary = {
  sites: SiteRow[]; lastScreenedAt: string | null; rslVersion: string | null;
  totals: { sites: number; chemicals: number; conformant: number; nonConformant: number; unscreened: number; sitesNonConformant: number;
    openCapas: number; wastewaterFailures: number; certificatesExpiring: number; certificatesExpired: number };
};
type Chem = {
  id: string; plantId: string; siteCode: string; productName: string; supplierName: string; casNumber: string | null; usage: string; quantityKg: number;
  conformance: string; screenedAt: string | null;
  matchedSubstance: { id: string; substance: string; listCode: string; substanceGroup: string; limitValue: number | null; limitUnit: string | null } | null;
  capa: { id: string; refNo: string; status: string; dueDate: string } | null;
};
type Capa = {
  id: string; refNo: string; siteCode: string; title: string; action: string; ownerName: string; dueDate: string; status: string; overdue: boolean;
  createdAt: string; chemical: { productName: string; casNumber: string; conformance: string } | null;
};
type Screen = { screened: number; conformant: number; nonConformant: number; unscreened: number; capasCreated: string[]; screenedAt: string };
type Ww = {
  facilities: { plantId: string; siteCode: string; siteName: string; tests: number; failures: number; samples: number; lastSample: string }[];
  items: { id: string; siteCode: string; sampleDate: string; labName: string; parameter: string; value: number; unit: string; limitValue: number; passed: boolean; exceedancePct: number | null }[];
  failures: number;
};
type Certs = {
  asOf: string; counts: { VALID: number; EXPIRING: number; EXPIRED: number };
  items: { id: string; partnerName: string; certType: string; certNumber: string; scope: string | null; validFrom: string; validUntil: string; status: string; daysToExpiry: number }[];
};

function ConformanceBadge({ status }: { status: string }) {
  if (status === "NON_CONFORMANT") return <Badge className="border-rose-200 bg-rose-50 text-rose-800"><XCircle className="h-3 w-3" /> Non-conformant</Badge>;
  if (status === "CONFORMANT") return <Badge className="border-emerald-200 bg-emerald-50 text-emerald-800"><CheckCircle2 className="h-3 w-3" /> Conformant</Badge>;
  if (status === "UNSCREENED") return <Badge className="border-slate-200 bg-slate-50 text-slate-600">No CAS — unscreened</Badge>;
  return <Badge className="border-slate-200 bg-white text-slate-500">Not screened</Badge>;
}

function CertStatus({ status, days }: { status: string; days: number }) {
  if (status === "EXPIRED") return <Badge className="border-rose-200 bg-rose-50 text-rose-800" data-testid="cert-expired">Expired {Math.abs(days)} d ago</Badge>;
  if (status === "EXPIRING") return <Badge className="border-amber-200 bg-amber-50 text-amber-900" data-testid="cert-expiring">Expires in {days} d</Badge>;
  return <Badge className="border-emerald-200 bg-emerald-50 text-emerald-800">Valid · {days} d left</Badge>;
}

export default function ChemistryPage() {
  return (
    <RequirePerm perm="ESG.CHEMISTRY">
      <Chemistry />
    </RequirePerm>
  );
}

function Chemistry() {
  const summary = useEsg<Summary>("/chemistry/summary");
  const failures = useEsg<{ items: Chem[] }>("/chemistry/inventory?conformance=NON_CONFORMANT");
  const capas = useEsg<{ items: Capa[] }>("/chemistry/capas");
  const [tab, setTab] = useState("board");
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<Screen | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const run = async () => {
    setRunning(true);
    setErr(null);
    try {
      const r = await esgApi<Screen>("/chemistry/screen", { method: "POST" });
      setResult(r);
      summary.reload();
      failures.reload();
      capas.reload();
    } catch (e) {
      setErr(e instanceof EsgApiError ? e.message : String(e));
    } finally {
      setRunning(false);
    }
  };

  const t = summary.data?.totals;
  return (
    <div className="space-y-6">
      <PageHeader
        title="Apparel chemistry"
        description="Site chemical inventories screened by CAS number against the restricted-substance lists (RSL / MRSL). Every non-conformant formulation is raised as a CAPA; wastewater results and input certificates are tracked alongside."
        breadcrumbs={[{ label: "Apparel Chemistry" }]}
        action={<Button onClick={run} disabled={running} data-testid="run-screening">{running ? <Spinner /> : <PlayCircle className="h-4 w-4" />} Run screening</Button>}
      />

      {err && <Alert variant="destructive" size="lg"><AlertTriangle /><AlertDescription>{err}</AlertDescription></Alert>}
      {result && (
        <Alert variant={result.nonConformant ? "warning" : "success"} size="lg" data-testid="screening-result">
          <FlaskConical />
          <div>
            <AlertTitle>Screening complete — {fmtNum(result.screened, "count")} inventory lines at {fmtDateTime(result.screenedAt)}</AlertTitle>
            <AlertDescription className="mt-1">
              {result.conformant} conformant · <span className="font-semibold">{result.nonConformant} non-conformant</span> · {result.unscreened} without a CAS number (unscreened).{" "}
              {result.capasCreated.length ? `New CAPAs raised: ${result.capasCreated.join(", ")}.` : "No new CAPAs — every failure already has one."}
            </AlertDescription>
          </div>
        </Alert>
      )}

      {t && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <CountCard label="Inventory lines" value={t.chemicals} unit="lines" sub={`${count(t.sites, "site")} · ${summary.data?.rslVersion ?? "RSL"}`} />
          <CountCard label="Non-conformant" value={t.nonConformant} unit="lines" tone={t.nonConformant ? "bad" : "good"} sub={`${count(t.sitesNonConformant, "site")} affected`} />
          <CountCard label="Open CAPAs" value={t.openCapas} unit="CAPAs" tone={t.openCapas ? "bad" : "good"} sub="Chemistry non-conformances" />
          <CountCard label="Wastewater exceedances" value={t.wastewaterFailures} unit="results" tone={t.wastewaterFailures ? "bad" : "good"} sub="Above the discharge limit" />
          <CountCard label="Certificates expiring / expired" value={t.certificatesExpiring + t.certificatesExpired} unit="certificates" tone={t.certificatesExpired ? "bad" : "neutral"}
            sub={`${t.certificatesExpiring} within 30 days · ${t.certificatesExpired} expired`} />
        </div>
      )}

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="h-auto flex-wrap justify-start">
          <TabsTrigger value="board" data-testid="tab-board">Conformance by site</TabsTrigger>
          <TabsTrigger value="failures" data-testid="tab-failures">Failures & CAPAs</TabsTrigger>
          <TabsTrigger value="rsl" data-testid="tab-rsl">RSL / MRSL</TabsTrigger>
          <TabsTrigger value="wastewater" data-testid="tab-wastewater">Wastewater</TabsTrigger>
          <TabsTrigger value="certificates" data-testid="tab-certificates">Certificates</TabsTrigger>
        </TabsList>

        <TabsContent value="board">
          <DataState state={summary} rows={6} empty={(d) => d.sites.length === 0}>
            {(d) => (
              <>
                <p className="mb-3 text-xs text-slate-500">{d.lastScreenedAt ? `Last screened ${fmtDateTime(d.lastScreenedAt)} against ${d.rslVersion}.` : "Inventories have not been screened yet — use “Run screening”."}</p>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4" data-testid="site-board">
                  {d.sites.map((s) => (
                    <Card key={s.plantId} data-testid="site-card" data-site={s.siteCode} data-status={s.status}
                      className={s.status === "NON_CONFORMANT" ? "border-rose-300" : undefined}>
                      <CardHeader className="pb-2">
                        <div className="flex items-start justify-between gap-2">
                          <CardTitle className="text-sm">{s.siteCode}</CardTitle>
                          <ConformanceBadge status={s.status} />
                        </div>
                        <p className="text-xs text-slate-500">{s.siteName}</p>
                      </CardHeader>
                      <CardContent className="space-y-2 text-xs">
                        <div className="flex justify-between text-slate-600"><span>Screened</span><span>{s.screenedPct}%</span></div>
                        <Progress value={s.screenedPct} />
                        <div className="grid grid-cols-3 gap-1 pt-1 text-center">
                          <div><div className="text-base font-semibold text-emerald-700">{s.conformant}</div>conformant</div>
                          <div><div className={`text-base font-semibold ${s.nonConformant ? "text-rose-700" : "text-slate-400"}`}>{s.nonConformant}</div>failing</div>
                          <div><div className="text-base font-semibold text-slate-500">{s.unscreened}</div>{s.screenedPct > 0 ? "no CAS" : "to screen"}</div>
                        </div>
                        <div className="flex justify-between border-t pt-2 text-slate-600">
                          <span>{s.openCapas} open CAPA{s.openCapas === 1 ? "" : "s"}</span>
                          <span className={s.wastewaterFailures ? "font-medium text-rose-700" : ""}>{s.wastewaterFailures} wastewater exceedance{s.wastewaterFailures === 1 ? "" : "s"}</span>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </>
            )}
          </DataState>
        </TabsContent>

        <TabsContent value="failures" className="space-y-6">
          <Section title="Non-conformant formulations" description="Inventory lines whose CAS number is on the RSL or MRSL.">
            <DataState state={failures} rows={3}>
              {(d) => d.items.length === 0 ? (
                <EmptyState title="No failures" description={summary.data?.lastScreenedAt ? "Every screened formulation conforms." : "Run screening to check the inventories."} icon={<ShieldAlert className="h-8 w-8" />} />
              ) : (
                <Table data-testid="failures-table">
                  <TableHeader><TableRow><TableHead>Site</TableHead><TableHead>Formulation</TableHead><TableHead>CAS</TableHead><TableHead>Restricted substance</TableHead><TableHead className="hidden md:table-cell text-right">Quantity</TableHead><TableHead>CAPA</TableHead></TableRow></TableHeader>
                  <TableBody>
                    {d.items.map((c) => (
                      <TableRow key={c.id} data-testid="failure-row" data-site={c.siteCode} data-cas={c.casNumber ?? ""}>
                        <TableCell className="font-medium">{c.siteCode}</TableCell>
                        <TableCell className="text-sm">{c.productName}<div className="text-xs text-slate-500">{c.supplierName} · {c.usage.toLowerCase()}</div></TableCell>
                        <TableCell className="font-mono text-xs">{c.casNumber}</TableCell>
                        <TableCell className="text-sm">{c.matchedSubstance?.substance}<div className="text-xs text-slate-500">{c.matchedSubstance?.listCode} · limit {c.matchedSubstance?.limitValue} {c.matchedSubstance?.limitUnit}</div></TableCell>
                        <TableCell className="hidden md:table-cell text-right tabular-nums text-sm">{fmtNum(c.quantityKg)} kg</TableCell>
                        <TableCell>
                          {c.capa ? (
                            <a href={`#capa-${c.capa.refNo}`} className="font-mono text-xs font-medium text-primary-700 hover:underline" data-testid="capa-link">{c.capa.refNo}</a>
                          ) : <span className="text-xs text-slate-400">—</span>}
                          {c.capa && <div className="text-xs text-slate-500">{c.capa.status === "OPEN" ? `due ${fmtDate(c.capa.dueDate)}` : "closed"}</div>}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </DataState>
          </Section>
          <Section title="Corrective actions (CAPA)" description="One CAPA per non-conformant formulation, owned by the site's ESG checker, due 30 days from detection.">
            <DataState state={capas} rows={3}>
              {(d) => d.items.length === 0 ? <EmptyState title="No CAPAs raised" /> : (
                <Table data-testid="capas-table">
                  <TableHeader><TableRow><TableHead>Ref</TableHead><TableHead>Site</TableHead><TableHead>Issue & action</TableHead><TableHead>Owner</TableHead><TableHead>Due</TableHead><TableHead>Status</TableHead><TableHead /></TableRow></TableHeader>
                  <TableBody>
                    {d.items.map((c) => <CapaRow key={c.id} c={c} onClosed={() => { capas.reload(); failures.reload(); summary.reload(); }} />)}
                  </TableBody>
                </Table>
              )}
            </DataState>
          </Section>
        </TabsContent>

        <TabsContent value="rsl"><RslTab /></TabsContent>
        <TabsContent value="wastewater"><WastewaterTab /></TabsContent>
        <TabsContent value="certificates"><CertificatesTab /></TabsContent>
      </Tabs>
    </div>
  );
}

function CapaRow({ c, onClosed }: { c: Capa; onClosed: () => void }) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const close = async () => {
    setBusy(true);
    setErr(null);
    try {
      await esgApi(`/chemistry/capas/${c.id}/close`, { method: "POST", json: { note } });
      setOpen(false);
      onClosed();
    } catch (e) {
      setErr(e instanceof EsgApiError ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <TableRow id={`capa-${c.refNo}`} data-testid="capa-row" data-ref={c.refNo} data-status={c.status} className="scroll-mt-24 target:bg-amber-50">
      <TableCell className="font-mono text-xs font-medium">{c.refNo}</TableCell>
      <TableCell className="text-sm">{c.siteCode}</TableCell>
      <TableCell className="max-w-md text-sm"><div className="font-medium text-slate-800">{c.title}</div><div className="mt-0.5 whitespace-pre-line text-xs text-slate-500">{c.action}</div></TableCell>
      <TableCell className="text-sm">{c.ownerName}</TableCell>
      <TableCell className={`text-sm ${c.overdue ? "font-medium text-rose-700" : ""}`}>{fmtDate(c.dueDate)}{c.overdue && " (overdue)"}</TableCell>
      <TableCell>{c.status === "OPEN" ? <Badge className="border-amber-200 bg-amber-50 text-amber-900">Open</Badge> : <Badge className="border-emerald-200 bg-emerald-50 text-emerald-800">Closed</Badge>}</TableCell>
      <TableCell className="text-right">
        {c.status === "OPEN" && <Button size="sm" variant="outline" onClick={() => setOpen(true)} data-testid="capa-close">Close</Button>}
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Close {c.refNo}</DialogTitle>
              <DialogDescription>Record how the non-conformance was resolved (substitute, test result, disposal). The note goes into the audit log.</DialogDescription>
            </DialogHeader>
            <div className="space-y-1.5">
              <Label htmlFor={`note-${c.id}`}>Closure note</Label>
              <Textarea id={`note-${c.id}`} rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Replaced with conformant auxiliary; lab report attached to the inventory" />
            </div>
            {err && <Alert variant="destructive"><AlertDescription>{err}</AlertDescription></Alert>}
            <DialogFooter className="gap-2">
              <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
              <Button onClick={close} disabled={busy || note.trim().length < 5}>{busy && <Spinner />} Close CAPA</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </TableCell>
    </TableRow>
  );
}

function RslTab() {
  const st = useEsg<{ items: { id: string; listCode: string; casNumber: string; substance: string; substanceGroup: string; limitValue: number | null; limitUnit: string | null }[]; listVersion: string | null; counts: { RSL: number; MRSL: number } }>("/chemistry/rsl");
  const [list, setList] = useState("");
  return (
    <Section title="Restricted-substance lists" description={st.data ? `${st.data.listVersion} — ${st.data.counts.MRSL} MRSL (input chemicals) and ${st.data.counts.RSL} RSL (finished product) substances.` : undefined}
      action={<Select value={list} onValueChange={setList} className="w-40" aria-label="List"><SelectItem value="">Both lists</SelectItem><SelectItem value="MRSL">MRSL</SelectItem><SelectItem value="RSL">RSL</SelectItem></Select>}>
      <DataState state={st} rows={6} empty={(d) => d.items.length === 0}>
        {(d) => (
          <Table data-testid="rsl-table">
            <TableHeader><TableRow><TableHead>List</TableHead><TableHead>Substance</TableHead><TableHead>CAS</TableHead><TableHead className="hidden md:table-cell">Group</TableHead><TableHead className="text-right">Limit</TableHead></TableRow></TableHeader>
            <TableBody>
              {d.items.filter((s) => !list || s.listCode === list).map((s) => (
                <TableRow key={s.id}>
                  <TableCell><Badge className={s.listCode === "MRSL" ? "border-violet-200 bg-violet-50 text-violet-800" : "border-sky-200 bg-sky-50 text-sky-800"}>{s.listCode}</Badge></TableCell>
                  <TableCell className="text-sm">{s.substance}</TableCell>
                  <TableCell className="font-mono text-xs">{s.casNumber}</TableCell>
                  <TableCell className="hidden md:table-cell text-sm text-slate-600">{s.substanceGroup}</TableCell>
                  <TableCell className="text-right text-sm tabular-nums">{s.limitValue ?? "—"} {s.limitUnit}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </DataState>
    </Section>
  );
}

function WastewaterTab() {
  const [plant, setPlant] = useState("");
  const st = useEsg<Ww>(`/chemistry/wastewater${plant ? `?plantId=${plant}` : ""}`);
  const [onlyFail, setOnlyFail] = useState("");
  const items = (st.data?.items ?? []).filter((i) => !onlyFail || !i.passed);
  return (
    <Section title="Wastewater test results" description="Conventional discharge parameters (ZDHC-style) per facility, by sample date. Results above the limit are exceedances."
      action={
        <div className="flex flex-wrap gap-2">
          <Select value={plant} onValueChange={setPlant} className="w-56" aria-label="Facility" data-testid="ww-facility">
            <SelectItem value="">All facilities</SelectItem>
            {(st.data?.facilities ?? []).map((f) => <SelectItem key={f.plantId} value={f.plantId}>{f.siteCode}{f.failures ? ` · ${f.failures} exceedance${f.failures === 1 ? "" : "s"}` : ""}</SelectItem>)}
          </Select>
          <Select value={onlyFail} onValueChange={setOnlyFail} className="w-44" aria-label="Result filter">
            <SelectItem value="">All results</SelectItem>
            <SelectItem value="fail">Exceedances only</SelectItem>
          </Select>
        </div>
      }>
      <DataState state={st} rows={6}>
        {(d) => (
          <div className="space-y-4">
            {d.failures > 0 && (
              <Alert variant="destructive" data-testid="ww-exceedance-alert">
                <AlertTriangle />
                <AlertDescription>
                  {d.failures} exceedance{d.failures === 1 ? "" : "s"} in this view:{" "}
                  {d.items.filter((i) => !i.passed).slice(0, 4).map((i) => `${i.siteCode} ${i.parameter} ${fmtNum(i.value)} ${i.unit} (limit ${i.limitValue}) on ${fmtDate(i.sampleDate)}`).join("; ")}
                </AlertDescription>
              </Alert>
            )}
            {items.length === 0 ? <EmptyState title="No test results for this selection" /> : (
              <Table data-testid="ww-table">
                <TableHeader><TableRow><TableHead>Sample date</TableHead><TableHead>Facility</TableHead><TableHead>Parameter</TableHead><TableHead className="text-right">Result</TableHead><TableHead className="text-right">Limit</TableHead><TableHead>Status</TableHead><TableHead className="hidden lg:table-cell">Lab</TableHead></TableRow></TableHeader>
                <TableBody>
                  {items.slice(0, 400).map((i) => (
                    <TableRow key={i.id} data-testid="ww-row" data-site={i.siteCode} data-parameter={i.parameter} data-passed={i.passed ? "1" : "0"} className={i.passed ? undefined : "bg-rose-50"}>
                      <TableCell className="text-sm">{fmtDate(i.sampleDate)}</TableCell>
                      <TableCell className="text-sm">{i.siteCode}</TableCell>
                      <TableCell className="text-sm">{i.parameter}</TableCell>
                      <TableCell className="text-right tabular-nums text-sm font-medium">{fmtValue(i.value, i.unit)}</TableCell>
                      <TableCell className="text-right tabular-nums text-sm text-slate-600">≤ {i.limitValue} {i.unit}</TableCell>
                      <TableCell>{i.passed ? <Badge className="border-emerald-200 bg-emerald-50 text-emerald-800">Pass</Badge>
                        : <Badge className="border-rose-200 bg-rose-100 text-rose-800" data-testid="ww-fail">Fail +{i.exceedancePct}%</Badge>}</TableCell>
                      <TableCell className="hidden lg:table-cell text-xs text-slate-500">{i.labName}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
            {items.length > 400 && <p className="text-xs text-slate-500">Showing the latest 400 of {items.length} results — choose a facility to narrow the list.</p>}
          </div>
        )}
      </DataState>
    </Section>
  );
}

function CertificatesTab() {
  const [status, setStatus] = useState("");
  const st = useEsg<Certs>(`/chemistry/certificates${status ? `?status=${status}` : ""}`);
  return (
    <Section title="Input certificate validity" description={st.data ? `Validity checked against ${fmtDate(st.data.asOf)}. Expiring = 30 days or less.` : undefined}
      action={
        <Select value={status} onValueChange={setStatus} className="w-44" aria-label="Certificate status" data-testid="cert-status">
          <SelectItem value="">All certificates</SelectItem>
          <SelectItem value="EXPIRING">Expiring</SelectItem>
          <SelectItem value="EXPIRED">Expired</SelectItem>
          <SelectItem value="VALID">Valid</SelectItem>
        </Select>
      }>
      <DataState state={st} rows={6}>
        {(d) => (
          <div className="space-y-4">
            {d.counts.EXPIRED > 0 && (
              <Alert variant="destructive" data-testid="cert-expired-alert"><XCircle /><AlertDescription><span className="font-semibold">{count(d.counts.EXPIRED, "certificate has", "certificates have")} expired.</span> Inputs covered by them cannot be claimed as certified until renewed.</AlertDescription></Alert>
            )}
            {d.counts.EXPIRING > 0 && (
              <Alert variant="warning" data-testid="cert-expiring-alert"><CalendarClock /><AlertDescription><span className="font-semibold">{count(d.counts.EXPIRING, "certificate expires", "certificates expire")} within 30 days.</span> Ask the suppliers for renewed certificates now.</AlertDescription></Alert>
            )}
            {d.items.length === 0 ? <EmptyState title="No certificates for this filter" /> : (
              <Table data-testid="cert-table">
                <TableHeader><TableRow><TableHead>Holder</TableHead><TableHead>Certificate</TableHead><TableHead className="hidden md:table-cell">Number</TableHead><TableHead className="hidden md:table-cell">Valid from</TableHead><TableHead>Valid until</TableHead><TableHead>Status</TableHead></TableRow></TableHeader>
                <TableBody>
                  {d.items.map((c) => (
                    <TableRow key={c.id} data-testid="cert-row" data-status={c.status}>
                      <TableCell className="text-sm">{c.partnerName}<div className="text-xs text-slate-500">{c.scope}</div></TableCell>
                      <TableCell className="text-sm">{c.certType}</TableCell>
                      <TableCell className="hidden md:table-cell font-mono text-xs">{c.certNumber}</TableCell>
                      <TableCell className="hidden md:table-cell text-sm">{fmtDate(c.validFrom)}</TableCell>
                      <TableCell className="text-sm">{fmtDate(c.validUntil)}</TableCell>
                      <TableCell><CertStatus status={c.status} days={c.daysToExpiry} /></TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </div>
        )}
      </DataState>
    </Section>
  );
}
