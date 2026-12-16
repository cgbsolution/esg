"use client";

// F12 — apparel chemistry: inventory screened against the RSL / MRSL,
// conformance per site, failures raised as CAPAs, wastewater results per
// facility and the input-certificate validity tracker.
// WS4 — the company's ZDHC conformance list (MRSL conformance / Gateway
// export), supplier inventories screened against it, supplier wastewater
// tests judged against the ZDHC limits. Supplier problems become findings on
// the partner, which the questionnaire contradiction check reads.

import { useRef, useState } from "react";
import { AlertTriangle, CalendarClock, CheckCircle2, FlaskConical, HelpCircle, PlayCircle, Plus, ShieldAlert, Trash2, Upload, XCircle } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Select, SelectItem } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { ActionError, useAction } from "@/components/esg/core";
import { RequirePerm } from "@/components/esg/esg-provider";
import { DataState, EmptyState, Section, Spinner } from "@/components/esg/ui";
import { catLabel, CountCard } from "../value-chain/parts";
import { esgApi, EsgApiError, esgUpload, useEsg } from "@/lib/esg/api";
import { count, fmtDate, fmtDateTime, fmtNum, fmtValue } from "@/lib/esg/format";

type SiteRow = {
  plantId: string; siteCode: string; siteName: string; total: number; conformant: number; notFound: number; nonConformant: number; unscreened: number;
  screenedAt: string | null; status: string; screenedPct: number; openCapas: number; wastewaterTests: number; wastewaterFailures: number;
};
type Summary = {
  sites: SiteRow[]; lastScreenedAt: string | null; rslVersion: string | null;
  totals: { sites: number; chemicals: number; conformant: number; notFound: number; nonConformant: number; unscreened: number; sitesNonConformant: number;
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
type Screen = {
  screened: number; conformant: number; notFound: number; nonConformant: number; unscreened: number; capasCreated: string[]; screenedAt: string;
  zdhcList: { id: string; version: string; fileName: string } | null;
  suppliers: { screened: number; notFound: number; nonConformant: number; findings: Record<string, number> };
};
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
  if (status === "NOT_FOUND") return <Badge className="border-amber-200 bg-amber-50 text-amber-900" data-testid="not-found"><HelpCircle className="h-3 w-3" /> Not on the ZDHC list</Badge>;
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
              {result.conformant} conformant · <span className="font-semibold">{result.nonConformant} non-conformant</span>
              {result.zdhcList ? ` · ${result.notFound} not on the ZDHC list (${result.zdhcList.version})` : ""} · {result.unscreened} without a CAS number (unscreened).{" "}
              {result.capasCreated.length ? `New CAPAs raised: ${result.capasCreated.join(", ")}.` : "No new CAPAs — every failure already has one."}
              {result.suppliers.screened > 0 && ` Suppliers: ${result.suppliers.screened} inventory lines, ${result.suppliers.nonConformant} non-conformant, ${result.suppliers.notFound} not on the list.`}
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
          <TabsTrigger value="suppliers" data-testid="tab-suppliers">Suppliers</TabsTrigger>
          <TabsTrigger value="zdhc" data-testid="tab-zdhc">ZDHC list & limits</TabsTrigger>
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
                        {s.notFound > 0 && <p className="text-amber-900">{s.notFound} not on the ZDHC conformance list</p>}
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
        <TabsContent value="suppliers"><SuppliersTab /></TabsContent>
        <TabsContent value="zdhc" className="space-y-6"><ZdhcListSection /><LimitsSection /></TabsContent>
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

// ── WS4: suppliers ───────────────────────────────────────────────────────────
type SupplierRow = {
  partnerCode: string; partnerName: string | null; category: string | null; chemicals: number; conformant: number; notFound: number; nonConformant: number;
  unscreened: number; tests: number; failedParameters: number; findings: number;
};
type SupplierChem = {
  id: string; facilityName: string | null; productName: string; formulator: string; casNumber: string | null; usage: string | null; quantityKg: number;
  conformance: string; zdhcLevel: string | null; screenNote: string | null; screenedAt: string | null; provenance: { sourceType: string; sourceRef: string | null };
};
type SupplierTest = {
  id: string; facilityName: string | null; sampleDate: string; labName: string; parameter: string; value: number; unit: string; limit: string | null; passed: boolean | null;
};
type SupplierDetail = {
  partner: { code: string; name: string; category: string; fy: string }; chemicals: SupplierChem[]; tests: SupplierTest[];
  findings: { area: string; result: string; note: string; by: string | null; source: string }[];
};
type Limit = { id: string; parameter: string; unit: string; limitMin: number | null; limitMax: number | null; level: string; status: string; citation: string; limit: string };

const LEVEL_LABEL: Record<string, string> = { LEVEL_1: "Level 1", LEVEL_2: "Level 2", LEVEL_3: "Level 3", NOT_CONFORMANT: "Not conformant" };

function SuppliersTab() {
  const st = useEsg<{ items: SupplierRow[]; partners: { code: string; name: string; category: string }[] }>("/chemistry/suppliers");
  const [code, setCode] = useState("");
  const [open, setOpen] = useState(false);
  const partners = st.data?.partners ?? [];
  const shown = open ? partners : partners.filter((p) => p.code === code);
  return (
    <div className="space-y-6">
      <Section title="Supplier chemistry" description="Each supplier's chemical inventory screened against your ZDHC conformance list and the MRSL, and its wastewater tests against the ZDHC limits. Problems become findings on the partner: a supplier who answers “Yes” to MRSL conformance or wastewater compliance is then flagged in review.">
        <DataState state={st} rows={4}>
          {(d) => d.items.length === 0 ? <EmptyState title="No supplier inventories yet" description="Choose a supplier below to add one." /> : (
            <Table data-testid="supplier-chem-table">
              <TableHeader><TableRow><TableHead>Supplier</TableHead><TableHead className="text-right">Products</TableHead><TableHead className="text-right">Not on list</TableHead>
                <TableHead className="text-right">Non-conformant</TableHead><TableHead className="text-right">Wastewater results</TableHead><TableHead className="text-right">Findings</TableHead><TableHead /></TableRow></TableHeader>
              <TableBody>
                {d.items.map((s) => (
                  <TableRow key={s.partnerCode} data-testid="supplier-chem-row" data-partner={s.partnerCode} className={code === s.partnerCode ? "bg-slate-50" : undefined}>
                    <TableCell className="text-sm"><div className="font-medium">{s.partnerName ?? s.partnerCode}</div><div className="text-xs text-slate-500">{s.partnerCode}{s.category ? ` · ${catLabel(s.category)}` : ""}</div></TableCell>
                    <TableCell className="text-right tabular-nums">{s.chemicals}</TableCell>
                    <TableCell className={`text-right tabular-nums ${s.notFound ? "font-medium text-amber-900" : ""}`}>{s.notFound}</TableCell>
                    <TableCell className={`text-right tabular-nums ${s.nonConformant ? "font-medium text-rose-700" : ""}`}>{s.nonConformant}</TableCell>
                    <TableCell className="text-right tabular-nums">{s.tests}{s.failedParameters ? <span className="text-rose-700"> ({s.failedParameters} failed)</span> : ""}</TableCell>
                    <TableCell className="text-right tabular-nums">{s.findings}</TableCell>
                    <TableCell className="text-right"><Button size="sm" variant="outline" onClick={() => setCode(s.partnerCode)} data-testid="supplier-chem-open">Open</Button></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </DataState>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Label>Supplier</Label>
          <Select value={code} onValueChange={setCode} onOpenChange={setOpen} className="w-80" aria-label="Supplier" data-testid="supplier-chem-pick">
            <SelectItem value="" disabled>Choose a supplier</SelectItem>
            {shown.map((p) => <SelectItem key={p.code} value={p.code}>{p.code} · {p.name}</SelectItem>)}
          </Select>
        </div>
      </Section>
      {code && <SupplierDetailView key={code} code={code} onChange={st.reload} />}
    </div>
  );
}

function SupplierDetailView({ code, onChange }: { code: string; onChange: () => void }) {
  const st = useEsg<SupplierDetail>(`/chemistry/suppliers/${encodeURIComponent(code)}`);
  const { run, busy, error } = useAction();
  const [line, setLine] = useState({ productName: "", formulator: "", casNumber: "", quantityKg: "", usage: "" });
  const ref = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const reload = () => { st.reload(); onChange(); };
  return (
    <DataState state={st} rows={5}>
      {(d) => (
        <div className="space-y-6" data-testid="supplier-chem-detail">
          <Section title={`${d.partner.name} · inventory`} description={`${d.partner.code} · ${catLabel(d.partner.category)} · findings go on the ${d.partner.fy} record`}
            action={<Button variant="outline" disabled={!!busy} data-testid="supplier-screen" onClick={() => run("screen", async () => {
              const r = await esgApi<{ screened: number; findings: number; zdhcList: string | null }>(`/chemistry/suppliers/${encodeURIComponent(code)}/screen`, { method: "POST" });
              setNote(`Screened ${count(r.screened, "product")} against ${r.zdhcList ?? "the MRSL (no ZDHC list uploaded)"}: ${count(r.findings, "finding")} on the partner.`);
              reload();
            })}>{busy === "screen" ? <Spinner /> : <PlayCircle className="h-4 w-4" />} Screen inventory</Button>}>
            {note && <Alert variant="info" className="mb-3" data-testid="supplier-screen-result"><AlertDescription>{note}</AlertDescription></Alert>}
            <ActionError error={error} />
            {d.chemicals.length === 0 ? <EmptyState title="No products yet" /> : (
              <Table data-testid="supplier-chem-lines">
                <TableHeader><TableRow><TableHead>Product</TableHead><TableHead>CAS</TableHead><TableHead className="text-right">Quantity</TableHead><TableHead>Conformance</TableHead><TableHead className="hidden lg:table-cell">Note</TableHead></TableRow></TableHeader>
                <TableBody>
                  {d.chemicals.map((c) => (
                    <TableRow key={c.id} data-testid="supplier-chem-line" data-conformance={c.conformance}>
                      <TableCell className="text-sm">{c.productName}<div className="text-xs text-slate-500">{c.formulator}{c.usage ? ` · ${c.usage.toLowerCase()}` : ""}</div></TableCell>
                      <TableCell className="font-mono text-xs">{c.casNumber ?? "—"}</TableCell>
                      <TableCell className="text-right tabular-nums text-sm">{fmtNum(c.quantityKg)} kg</TableCell>
                      <TableCell><ConformanceBadge status={c.conformance} />{c.zdhcLevel && <div className="mt-0.5 text-xs text-slate-500">ZDHC {LEVEL_LABEL[c.zdhcLevel] ?? c.zdhcLevel}</div>}</TableCell>
                      <TableCell className="hidden lg:table-cell max-w-sm text-xs text-slate-600">{c.screenNote}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
            <div className="mt-4 grid gap-2 md:grid-cols-[1fr_1fr_9rem_7rem_8rem_auto] md:items-end">
              <div className="space-y-1"><Label htmlFor="sc-product">Product</Label><Input id="sc-product" value={line.productName} onChange={(e) => setLine({ ...line, productName: e.target.value })} data-testid="sc-product" /></div>
              <div className="space-y-1"><Label htmlFor="sc-formulator">Formulator</Label><Input id="sc-formulator" value={line.formulator} onChange={(e) => setLine({ ...line, formulator: e.target.value })} data-testid="sc-formulator" /></div>
              <div className="space-y-1"><Label htmlFor="sc-cas">CAS (if known)</Label><Input id="sc-cas" value={line.casNumber} onChange={(e) => setLine({ ...line, casNumber: e.target.value })} placeholder="50-00-0" /></div>
              <div className="space-y-1"><Label htmlFor="sc-qty">kg / year</Label><Input id="sc-qty" type="number" min={0} value={line.quantityKg} onChange={(e) => setLine({ ...line, quantityKg: e.target.value })} /></div>
              <div className="space-y-1"><Label htmlFor="sc-usage">Process</Label><Input id="sc-usage" value={line.usage} onChange={(e) => setLine({ ...line, usage: e.target.value })} placeholder="Dyeing" /></div>
              <Button variant="outline" disabled={line.productName.trim().length < 2 || line.formulator.trim().length < 2 || !!busy} data-testid="sc-add" onClick={() => run("add", async () => {
                await esgApi(`/chemistry/suppliers/${encodeURIComponent(code)}/inventory`, { method: "POST", json: {
                  productName: line.productName.trim(), formulator: line.formulator.trim(), casNumber: line.casNumber.trim() || null,
                  quantityKg: line.quantityKg === "" ? 0 : Number(line.quantityKg), usage: line.usage.trim() || null } });
                setLine({ productName: "", formulator: "", casNumber: "", quantityKg: "", usage: "" });
                reload();
              })}><Plus className="h-4 w-4" /> Add</Button>
            </div>
            <div className="mt-3 flex flex-wrap items-end gap-2">
              <div className="space-y-1">
                <Label htmlFor="sc-file">Or upload the supplier's inventory (CSV or XLSX: product name, formulator, CAS, quantity)</Label>
                <Input id="sc-file" ref={ref} type="file" accept=".csv,.xlsx" className="w-80" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
              </div>
              <Button variant="outline" disabled={!file || !!busy} onClick={() => run("upload", async () => {
                const r = await esgUpload<{ lines: number; replaced: number; problems: { row: number; message: string }[] }>(`/chemistry/suppliers/${encodeURIComponent(code)}/inventory/upload`, file as File);
                setNote(`${count(r.lines, "line")} read${r.replaced ? `, replacing ${r.replaced} from the last upload` : ""}${r.problems.length ? `; ${count(r.problems.length, "row")} left out: ${r.problems.slice(0, 3).map((p) => `row ${p.row} ${p.message}`).join("; ")}` : ""}. Screen the inventory to check them.`);
                setFile(null);
                if (ref.current) ref.current.value = "";
                reload();
              })}><Upload className="h-4 w-4" /> Upload</Button>
            </div>
          </Section>

          <Section title="Findings on the partner" description="Site-audit findings and the ZDHC findings above. A non-conformity contradicts a supplier's “Yes” in the questionnaire for that area.">
            {d.findings.length === 0 ? <EmptyState title="No findings" /> : (
              <ul className="space-y-1.5 text-sm" data-testid="supplier-findings">
                {d.findings.map((f, i) => (
                  <li key={i} data-testid="supplier-finding" data-area={f.area} data-source={f.source}>
                    <Badge className={f.result === "NC" ? "border-rose-200 bg-rose-50 text-rose-800" : "border-emerald-200 bg-emerald-50 text-emerald-800"}>{f.result}</Badge>{" "}
                    <span className="font-medium">{f.area}</span>: {f.note}{f.by && <span className="text-xs text-slate-500"> — {f.by}</span>}
                  </li>
                ))}
              </ul>
            )}
          </Section>

          <SupplierWastewater code={code} tests={d.tests} onSaved={reload} />
        </div>
      )}
    </DataState>
  );
}

function SupplierWastewater({ code, tests, onSaved }: { code: string; tests: SupplierTest[]; onSaved: () => void }) {
  const limits = useEsg<{ items: Limit[] }>("/chemistry/zdhc/limits");
  const { run, busy, error } = useAction();
  const [head, setHead] = useState({ sampleDate: "", labName: "", facilityName: "" });
  const [rows, setRows] = useState<{ parameter: string; value: string; unit: string }[]>([{ parameter: "COD", value: "", unit: "mg/L" }]);
  const [saved, setSaved] = useState<string | null>(null);
  const units = Object.fromEntries((limits.data?.items ?? []).map((l) => [l.parameter, l.unit]));
  const ok = head.sampleDate && head.labName.trim().length >= 2 && rows.length > 0 && rows.every((r) => r.parameter && r.value !== "" && !Number.isNaN(Number(r.value)));
  return (
    <Section title="Wastewater tests" description="Lab results for the supplier's effluent, judged against the ZDHC limits. A failed parameter becomes a Wastewater finding on the partner for the year the sample was taken.">
      {tests.length > 0 && (
        <Table data-testid="supplier-ww-table">
          <TableHeader><TableRow><TableHead>Sample date</TableHead><TableHead>Parameter</TableHead><TableHead className="text-right">Result</TableHead><TableHead>ZDHC limit</TableHead><TableHead>Status</TableHead><TableHead className="hidden lg:table-cell">Lab</TableHead></TableRow></TableHeader>
          <TableBody>
            {tests.map((t) => (
              <TableRow key={t.id} data-testid="supplier-ww-row" data-parameter={t.parameter} data-passed={t.passed === null ? "" : t.passed ? "1" : "0"} className={t.passed === false ? "bg-rose-50" : undefined}>
                <TableCell className="text-sm">{fmtDate(t.sampleDate)}</TableCell>
                <TableCell className="text-sm">{t.parameter}{t.facilityName && <div className="text-xs text-slate-500">{t.facilityName}</div>}</TableCell>
                <TableCell className="text-right tabular-nums text-sm">{fmtValue(t.value, t.unit)}</TableCell>
                <TableCell className="text-sm text-slate-600">{t.limit ?? "no ZDHC limit"}</TableCell>
                <TableCell>{t.passed === null ? <Badge className="border-slate-200 bg-slate-50 text-slate-600">Not judged</Badge>
                  : t.passed ? <Badge className="border-emerald-200 bg-emerald-50 text-emerald-800">Pass</Badge>
                  : <Badge className="border-rose-200 bg-rose-100 text-rose-800" data-testid="supplier-ww-fail">Fail</Badge>}</TableCell>
                <TableCell className="hidden lg:table-cell text-xs text-slate-500">{t.labName}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      <div className="mt-4 space-y-3 rounded-md border border-slate-200 p-3">
        <p className="text-sm font-medium text-slate-900">Record a lab report</p>
        {saved && <Alert variant="info" data-testid="supplier-ww-saved"><AlertDescription>{saved}</AlertDescription></Alert>}
        <ActionError error={error} />
        <div className="grid gap-2 md:grid-cols-3">
          <div className="space-y-1"><Label htmlFor="ww-date">Sample date</Label><Input id="ww-date" type="date" value={head.sampleDate} onChange={(e) => setHead({ ...head, sampleDate: e.target.value })} data-testid="ww-date" /></div>
          <div className="space-y-1"><Label htmlFor="ww-lab">Laboratory</Label><Input id="ww-lab" value={head.labName} onChange={(e) => setHead({ ...head, labName: e.target.value })} data-testid="ww-lab" /></div>
          <div className="space-y-1"><Label htmlFor="ww-fac">Facility (optional)</Label><Input id="ww-fac" value={head.facilityName} onChange={(e) => setHead({ ...head, facilityName: e.target.value })} /></div>
        </div>
        {rows.map((r, i) => (
          <div key={i} className="grid gap-2 md:grid-cols-[16rem_10rem_8rem_auto] md:items-end">
            <Select value={r.parameter} onValueChange={(v) => setRows(rows.map((x, j) => (j === i ? { ...x, parameter: v, unit: units[v] ?? x.unit } : x)))} aria-label="Parameter" data-testid={`ww-param-${i}`}>
              {(limits.data?.items ?? [{ parameter: "COD" } as Limit]).map((l) => <SelectItem key={l.parameter} value={l.parameter}>{l.parameter}</SelectItem>)}
            </Select>
            <Input type="number" step="any" value={r.value} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)))} aria-label="Result" data-testid={`ww-value-${i}`} />
            <span className="text-sm text-slate-600">{r.unit}</span>
            <Button variant="ghost" size="sm" disabled={rows.length === 1} onClick={() => setRows(rows.filter((_, j) => j !== i))} aria-label="Remove parameter"><Trash2 className="h-4 w-4" /></Button>
          </div>
        ))}
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => setRows([...rows, { parameter: "BOD5", value: "", unit: units.BOD5 ?? "mg/L" }])}><Plus className="h-4 w-4" /> Parameter</Button>
          <Button size="sm" disabled={!ok || !!busy} data-testid="ww-save" onClick={() => run("save", async () => {
            const r = await esgApi<{ failed: string[]; noLimit: string[] }>(`/chemistry/suppliers/${encodeURIComponent(code)}/wastewater`, { method: "POST", json: {
              sampleDate: head.sampleDate, labName: head.labName.trim(), facilityName: head.facilityName.trim() || null,
              results: rows.map((x) => ({ parameter: x.parameter, value: Number(x.value), unit: x.unit })) } });
            setSaved(r.failed.length ? `Saved. Above the ZDHC limit: ${r.failed.join(", ")}; recorded as a Wastewater finding on the partner.` : "Saved. Every judged parameter is within the ZDHC limits.");
            setRows([{ parameter: "COD", value: "", unit: units.COD ?? "mg/L" }]);
            onSaved();
          })}>{busy ? <Spinner /> : <CheckCircle2 className="h-4 w-4" />} Save results</Button>
        </div>
      </div>
    </Section>
  );
}

// ── WS4: ZDHC conformance list and wastewater limits ─────────────────────────
type ZList = { id: string; fileName: string; kind: string; version: string; rows: number; isCurrent: boolean; problems: { row: number; message: string }[];
  uploadedBy: string | null; createdAt: string };

function ZdhcListSection() {
  const [q, setQ] = useState("");
  const st = useEsg<{ current: ZList | null; history: ZList[]; items: { id: string; productName: string; formulator: string | null; level: string; validUntil: string | null; gatewayRef: string | null }[] }>(
    `/chemistry/zdhc/list${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ""}`);
  const ref = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [version, setVersion] = useState("");
  const [kind, setKind] = useState("MRSL_CONFORMANCE");
  const [done, setDone] = useState<ZList | null>(null);
  const { run, busy, error } = useAction();
  return (
    <Section title="ZDHC conformance list" description="Upload the ZDHC MRSL conformance list or a ZDHC Gateway export you maintain (CSV or XLSX with product name, formulator, conformance level, valid until). Screening checks every site and supplier product against the current list; a product not on it is flagged.">
      <div className="flex flex-wrap items-end gap-3">
        <div className="space-y-1"><Label htmlFor="zl-file">File</Label><Input id="zl-file" ref={ref} type="file" accept=".csv,.xlsx" className="w-72" onChange={(e) => setFile(e.target.files?.[0] ?? null)} data-testid="zl-file" /></div>
        <div className="space-y-1"><Label htmlFor="zl-version">Version</Label><Input id="zl-version" value={version} onChange={(e) => setVersion(e.target.value)} placeholder="Gateway export 2026-06" className="w-56" data-testid="zl-version" /></div>
        <div className="space-y-1"><Label>Kind</Label>
          <Select value={kind} onValueChange={setKind} className="w-56" aria-label="Kind">
            <SelectItem value="MRSL_CONFORMANCE">MRSL conformance list</SelectItem>
            <SelectItem value="GATEWAY">ZDHC Gateway export</SelectItem>
          </Select>
        </div>
        <Button disabled={!file || !version.trim() || !!busy} data-testid="zl-upload" onClick={() => run("up", async () => {
          const r = await esgUpload<ZList>("/chemistry/zdhc/list", file as File, { version: version.trim(), kind });
          setDone(r);
          setFile(null);
          if (ref.current) ref.current.value = "";
          st.reload();
        })}>{busy ? <Spinner /> : <Upload className="h-4 w-4" />} Upload list</Button>
      </div>
      <div className="mt-3 space-y-3">
        <ActionError error={error} title="The list was not uploaded" />
        {done && <Alert variant="success" data-testid="zl-done"><CheckCircle2 /><AlertDescription>{count(done.rows, "product")} read from {done.fileName}{done.problems.length ? `; ${count(done.problems.length, "row")} left out` : ""}. Run screening to check the inventories against it.</AlertDescription></Alert>}
        <DataState state={st} rows={4}>
          {(d) => (
            <div className="space-y-3">
              {d.current ? (
                <p className="text-sm text-slate-700" data-testid="zl-current">Current: <span className="font-medium">{d.current.version}</span> · {d.current.fileName} · {count(d.current.rows, "product")} · uploaded {fmtDateTime(d.current.createdAt)}{d.current.uploadedBy ? ` by ${d.current.uploadedBy}` : ""}</p>
              ) : <EmptyState title="No list uploaded" description="Until one is, screening checks CAS numbers against the MRSL / RSL only." />}
              {d.current && (
                <>
                  <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a product" className="w-72" aria-label="Find a product" />
                  <Table data-testid="zl-table">
                    <TableHeader><TableRow><TableHead>Product</TableHead><TableHead>Formulator</TableHead><TableHead>Level</TableHead><TableHead>Valid until</TableHead><TableHead className="hidden md:table-cell">Reference</TableHead></TableRow></TableHeader>
                    <TableBody>
                      {d.items.slice(0, 100).map((p) => (
                        <TableRow key={p.id}>
                          <TableCell className="text-sm">{p.productName}</TableCell>
                          <TableCell className="text-sm">{p.formulator ?? "—"}</TableCell>
                          <TableCell className="text-sm">{LEVEL_LABEL[p.level] ?? p.level}</TableCell>
                          <TableCell className="text-sm">{p.validUntil ? fmtDate(p.validUntil) : "—"}</TableCell>
                          <TableCell className="hidden md:table-cell font-mono text-xs">{p.gatewayRef ?? "—"}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                  {d.items.length > 100 && <p className="text-xs text-slate-500">Showing 100 of {groupCount(d.items.length)} — search to narrow.</p>}
                </>
              )}
            </div>
          )}
        </DataState>
      </div>
    </Section>
  );
}

const groupCount = (n: number) => fmtNum(n, "count");

function LimitsSection() {
  const st = useEsg<{ items: Limit[]; canEdit: boolean }>("/chemistry/zdhc/limits");
  return (
    <Section title="ZDHC wastewater limits" description="Foundational limits from the ZDHC Wastewater Guidelines, each with its citation. An administrator can tighten a limit (for a stricter consent) with a reason; the change is audited.">
      <DataState state={st} rows={6}>
        {(d) => (
          <Table data-testid="zdhc-limits">
            <TableHeader><TableRow><TableHead>Parameter</TableHead><TableHead>Limit</TableHead><TableHead>Status</TableHead><TableHead className="hidden lg:table-cell">Source</TableHead>{d.canEdit && <TableHead />}</TableRow></TableHeader>
            <TableBody>{d.items.map((l) => <LimitRow key={l.id} l={l} canEdit={d.canEdit} onSaved={st.reload} />)}</TableBody>
          </Table>
        )}
      </DataState>
    </Section>
  );
}

function LimitRow({ l, canEdit, onSaved }: { l: Limit; canEdit: boolean; onSaved: () => void }) {
  const [open, setOpen] = useState(false);
  const [lo, setLo] = useState(l.limitMin === null ? "" : String(l.limitMin));
  const [hi, setHi] = useState(l.limitMax === null ? "" : String(l.limitMax));
  const [citation, setCitation] = useState(l.citation);
  const [reason, setReason] = useState("");
  const { run, busy, error } = useAction();
  return (
    <TableRow data-testid="zdhc-limit" data-parameter={l.parameter}>
      <TableCell className="text-sm">{l.parameter}</TableCell>
      <TableCell className="text-sm tabular-nums">{l.limit}</TableCell>
      <TableCell>{l.status === "verified" ? <Badge className="border-emerald-200 bg-emerald-50 text-emerald-800">Verified</Badge> : <Badge className="border-amber-200 bg-amber-50 text-amber-900">Needs a source check</Badge>}</TableCell>
      <TableCell className="hidden lg:table-cell max-w-md text-xs text-slate-600">{l.citation}</TableCell>
      {canEdit && (
        <TableCell className="text-right">
          <Button size="sm" variant="outline" onClick={() => setOpen(true)}>Change</Button>
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogContent>
              <DialogHeader><DialogTitle>{l.parameter} ({l.unit})</DialogTitle><DialogDescription>The new limit applies to tests recorded from now on.</DialogDescription></DialogHeader>
              <div className="grid gap-2 sm:grid-cols-2">
                <div className="space-y-1"><Label htmlFor={`lo-${l.id}`}>At least</Label><Input id={`lo-${l.id}`} type="number" step="any" value={lo} onChange={(e) => setLo(e.target.value)} /></div>
                <div className="space-y-1"><Label htmlFor={`hi-${l.id}`}>At most</Label><Input id={`hi-${l.id}`} type="number" step="any" value={hi} onChange={(e) => setHi(e.target.value)} /></div>
              </div>
              <div className="space-y-1"><Label htmlFor={`ci-${l.id}`}>Source</Label><Input id={`ci-${l.id}`} value={citation} onChange={(e) => setCitation(e.target.value)} /></div>
              <div className="space-y-1"><Label htmlFor={`re-${l.id}`}>Reason</Label><Input id={`re-${l.id}`} value={reason} onChange={(e) => setReason(e.target.value)} /></div>
              <ActionError error={error} />
              <DialogFooter className="gap-2">
                <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
                <Button disabled={reason.trim().length < 5 || citation.trim().length < 5 || (lo === "" && hi === "") || !!busy} onClick={() => run("save", async () => {
                  await esgApi(`/chemistry/zdhc/limits/${l.id}`, { method: "PUT", json: { limitMin: lo === "" ? null : Number(lo), limitMax: hi === "" ? null : Number(hi),
                    status: "verified", citation: citation.trim(), reason: reason.trim() } });
                  setOpen(false);
                  onSaved();
                })}>{busy ? <Spinner /> : null} Save</Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </TableCell>
      )}
    </TableRow>
  );
}
