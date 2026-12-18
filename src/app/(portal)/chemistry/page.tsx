"use client";

// F12 — apparel chemistry: inventory screened against the company's RSL / MRSL
// (named and versioned in the header), matched on every CAS number of a
// substance group and judged on the lab result against the group's limit;
// conformance per site, failures raised as CAPAs, wastewater results judged
// against both limits (each exceedance raises a CAPA) and the
// input-certificate validity tracker.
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
  plantId: string; siteCode: string; siteName: string; total: number; conformant: number; notFound: number; nonConformant: number; needsTest: number; unscreened: number;
  screenedAt: string | null; status: string; screenedPct: number; openCapas: number; wastewaterTests: number; wastewaterFailures: number;
};
// The company's own restricted-substance list, as it names it.
type ListInfo = { name: string; version: string | null; effectiveFrom: string | null; basis: string | null; label: string };
type Summary = {
  sites: SiteRow[]; lastScreenedAt: string | null; rslVersion: string | null; restrictedList: ListInfo | null;
  totals: { sites: number; chemicals: number; conformant: number; notFound: number; nonConformant: number; needsTest: number; unscreened: number; sitesNonConformant: number;
    openCapas: number; openCapasChemistry: number; openCapasWastewater: number; wastewaterFailures: number; certificatesExpiring: number; certificatesExpired: number };
};
// A line's CAS number found in a substance group, and how the lab result compares with the group's limit.
type Match = {
  casNumber: string; substance: string; groupCode: string; group: string; basis: string; groupMembers: number; listCode: string; listVersion: string;
  limitValue: number | null; limitUnit: string | null; notIntentionallyAdded: boolean; status: "ABOVE_LIMIT" | "WITHIN_LIMIT" | "NEEDS_TEST";
  testedValue: number | null; testedUnit: string | null;
};
type Chem = {
  id: string; plantId: string; siteCode: string; productName: string; supplierName: string; casNumber: string | null; usage: string; quantityKg: number;
  conformance: string; screenedAt: string | null; screenNote: string | null;
  matchedSubstance: { id: string; substance: string; listCode: string; substanceGroup: string; casNumber: string; group: string; limitValue: number | null; limitUnit: string | null } | null;
  match: Match | null;
  test: { value: number; unit: string; reportRef: string | null; testedOn: string | null } | null;
  capa: { id: string; refNo: string; status: string; dueDate: string; ownerName: string } | null;
};
type WwItem = {
  id: string; plantId: string; siteCode: string; sampleDate: string; labName: string; parameter: string; value: number; unit: string; limitValue: number | null;
  limitMin: number | null; limitMax: number | null; limit: string; passed: boolean; side: "above" | "below" | null; exceedancePct: number | null;
  recordedAt: string | null; reportRef: string | null;
  capa: { id: string; refNo: string; ownerName: string; dueDate: string; status: string; overdue: boolean } | null;
};
type Capa = {
  id: string; refNo: string; sourceKind: "CHEMISTRY" | "WASTEWATER"; siteCode: string; title: string; action: string; ownerName: string; dueDate: string; status: string;
  overdue: boolean; createdAt: string;
  chemical: { productName: string; casNumber: string; conformance: string; matchedCas: string | null; testedValue: number | null; testedUnit: string | null } | null;
  wastewater: Omit<WwItem, "capa"> | null;
};
type Screen = {
  screened: number; conformant: number; notFound: number; nonConformant: number; needsTest: number; unscreened: number; capasCreated: string[];
  wastewaterCapasCreated: string[]; screenedAt: string; restrictedList: ListInfo | null;
  zdhcList: { id: string; version: string; fileName: string } | null;
  suppliers: { screened: number; notFound: number; nonConformant: number; needsTest?: number; findings: Record<string, number> };
};
type Ww = {
  facilities: { plantId: string; siteCode: string; siteName: string; tests: number; failures: number; samples: number; lastSample: string }[];
  items: WwItem[];
  failures: number; withoutCapa: number;
};

// Concentrations keep their small decimals (a limit of 0.025 mg/kg must not read 0.03).
const conc = (v: number) => v.toLocaleString("en-IN", { maximumFractionDigits: 4 });
const limitText = (v: number | null, unit: string | null, nia?: boolean) => (nia || !v ? "not intentionally added" : `${conc(v)} ${unit ?? ""}`.trim());
type Certs = {
  asOf: string; counts: { VALID: number; EXPIRING: number; EXPIRED: number };
  items: { id: string; partnerName: string; certType: string; certNumber: string; scope: string | null; validFrom: string; validUntil: string; status: string; daysToExpiry: number }[];
};

function ConformanceBadge({ status }: { status: string }) {
  if (status === "NON_CONFORMANT") return <Badge className="border-rose-200 bg-rose-50 text-rose-800"><XCircle className="h-3 w-3" /> Non-conformant</Badge>;
  if (status === "CONFORMANT") return <Badge className="border-emerald-200 bg-emerald-50 text-emerald-800"><CheckCircle2 className="h-3 w-3" /> Conformant</Badge>;
  if (status === "NEEDS_TEST") return <Badge className="border-sky-200 bg-sky-50 text-sky-900" data-testid="needs-result"><FlaskConical className="h-3 w-3" /> Needs lab result</Badge>;
  if (status === "NOT_FOUND") return <Badge className="border-amber-200 bg-amber-50 text-amber-900" data-testid="not-found"><HelpCircle className="h-3 w-3" /> Not on the conformance list</Badge>;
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
  const failures = useEsg<{ items: Chem[] }>("/chemistry/inventory?conformance=NON_CONFORMANT,NEEDS_TEST");
  const capas = useEsg<{ items: Capa[] }>("/chemistry/capas");
  const [tab, setTab] = useState("board");
  const [capaKind, setCapaKind] = useState("");
  const [resultFor, setResultFor] = useState<Chem | null>(null);
  const reloadAll = () => { summary.reload(); failures.reload(); capas.reload(); };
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
  const list = summary.data?.restrictedList ?? null;
  const listLabel = list?.label ?? summary.data?.rslVersion ?? "the restricted-substance list";
  return (
    <div className="space-y-6">
      <PageHeader
        title="Apparel chemistry"
        description="Site chemical inventories matched on every CAS number of each restricted substance group, and judged on the lab result against the group's limit. Every failure raises a CAPA, and so does every wastewater result outside its limits. Input certificates are tracked alongside."
        breadcrumbs={[{ label: "Apparel Chemistry" }]}
        action={<Button onClick={run} disabled={running} data-testid="run-screening">{running ? <Spinner /> : <PlayCircle className="h-4 w-4" />} Run screening</Button>}
      />
      {list && (
        <p className="-mt-3 text-sm text-slate-600" data-testid="restricted-list">
          Screening against <span className="font-medium text-slate-900">{list.name}</span>
          {list.version && !list.name.includes(list.version) ? `, version ${list.version}` : ""}
          {list.effectiveFrom ? `, in effect from ${fmtDate(list.effectiveFrom)}` : ""}.
          {list.basis && <span className="block text-xs text-slate-500">{list.basis}</span>}
        </p>
      )}

      {err && <Alert variant="destructive" size="lg"><AlertTriangle /><AlertDescription>{err}</AlertDescription></Alert>}
      {result && (
        <Alert variant={result.nonConformant ? "warning" : "success"} size="lg" data-testid="screening-result">
          <FlaskConical />
          <div>
            <AlertTitle>Screening complete — {fmtNum(result.screened, "count")} inventory lines at {fmtDateTime(result.screenedAt)}</AlertTitle>
            <AlertDescription className="mt-1">
              {result.conformant} conformant · <span className="font-semibold">{result.nonConformant} non-conformant</span>
              {result.needsTest ? ` · ${result.needsTest} waiting for a lab result` : ""}
              {result.zdhcList ? ` · ${result.notFound} not on the conformance register (${result.zdhcList.version})` : ""} · {result.unscreened} without a CAS number (unscreened).{" "}
              {result.capasCreated.length ? `New CAPAs raised: ${result.capasCreated.join(", ")}` : "No new CAPAs — every failure already has one"}
              {result.wastewaterCapasCreated.length ? ` (wastewater: ${result.wastewaterCapasCreated.join(", ")}).` : "."}
              {result.suppliers.screened > 0 && ` Suppliers: ${result.suppliers.screened} inventory lines, ${result.suppliers.nonConformant} non-conformant, ${result.suppliers.notFound} not on the register.`}
            </AlertDescription>
          </div>
        </Alert>
      )}

      {t && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <CountCard label="Inventory lines" value={t.chemicals} unit="lines" sub={`${count(t.sites, "site")} · ${list?.version ?? summary.data?.rslVersion ?? "RSL"}`} />
          <CountCard label="Non-conformant" value={t.nonConformant} unit="lines" tone={t.nonConformant ? "bad" : "good"}
            sub={`${count(t.sitesNonConformant, "site")} affected${t.needsTest ? ` · ${t.needsTest} waiting for a lab result` : ""}`} />
          <CountCard label="Open CAPAs" value={t.openCapas} unit="CAPAs" tone={t.openCapas ? "bad" : "good"}
            sub={`${t.openCapasChemistry} chemistry · ${t.openCapasWastewater} wastewater`} />
          <CountCard label="Wastewater exceedances" value={t.wastewaterFailures} unit="results" tone={t.wastewaterFailures ? "bad" : "good"} sub="Outside the discharge limits" />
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
                <p className="mb-3 text-xs text-slate-500">{d.lastScreenedAt ? `Last screened ${fmtDateTime(d.lastScreenedAt)} against ${listLabel}.` : "Inventories have not been screened yet — use “Run screening”."}</p>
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
                        {s.needsTest > 0 && <p className="text-sky-900">{s.needsTest} waiting for a lab result</p>}
                        {s.notFound > 0 && <p className="text-amber-900">{s.notFound} not on the conformance register</p>}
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
          <Section title="Restricted substances found" description="Inventory lines with a CAS number in a restricted substance group, matched on every CAS number of the group. A line fails when the lab result is above the group's limit; a line without a lab result waits for one.">
            <DataState state={failures} rows={3}>
              {(d) => d.items.length === 0 ? (
                <EmptyState title="No failures" description={summary.data?.lastScreenedAt ? "Every screened formulation conforms." : "Run screening to check the inventories."} icon={<ShieldAlert className="h-8 w-8" />} />
              ) : (
                <Table data-testid="failures-table">
                  <TableHeader><TableRow><TableHead>Site</TableHead><TableHead>Formulation</TableHead><TableHead>Substance group</TableHead><TableHead>Lab result against limit</TableHead><TableHead className="hidden md:table-cell text-right">Quantity</TableHead><TableHead>CAPA</TableHead></TableRow></TableHeader>
                  <TableBody>
                    {d.items.map((c) => {
                      const m = c.match;
                      const group = m?.group ?? c.matchedSubstance?.group;
                      const lim = m ? limitText(m.limitValue, m.limitUnit, m.notIntentionallyAdded) : limitText(c.matchedSubstance?.limitValue ?? null, c.matchedSubstance?.limitUnit ?? null);
                      return (
                        <TableRow key={c.id} data-testid="failure-row" data-site={c.siteCode} data-cas={m?.casNumber ?? c.casNumber ?? ""} data-conformance={c.conformance}>
                          <TableCell className="font-medium">{c.siteCode}</TableCell>
                          <TableCell className="text-sm">{c.productName}<div className="text-xs text-slate-500">{c.supplierName} · {c.usage.toLowerCase()}</div></TableCell>
                          <TableCell className="text-sm">
                            <div className="font-medium text-slate-800">{group ?? "—"}</div>
                            <div className="text-xs text-slate-500">
                              {m?.substance ?? c.matchedSubstance?.substance} · CAS <span className="font-mono">{m?.casNumber ?? c.matchedSubstance?.casNumber ?? c.casNumber}</span>
                              {m ? ` · ${m.listCode}${m.groupMembers > 1 ? `, one of ${m.groupMembers} CAS numbers` : ""}` : ""}
                            </div>
                          </TableCell>
                          <TableCell className="text-sm">
                            {c.conformance === "NEEDS_TEST" ? (
                              <div className="space-y-1">
                                <ConformanceBadge status="NEEDS_TEST" />
                                <div className="text-xs text-slate-500">limit {lim}</div>
                                <Button size="sm" variant="outline" onClick={() => setResultFor(c)} data-testid="add-lab-result">Add lab result</Button>
                              </div>
                            ) : (
                              <div>
                                <span className={m?.status === "ABOVE_LIMIT" ? "font-semibold text-rose-700" : "font-medium"}>
                                  {c.test ? `${conc(c.test.value)} ${c.test.unit}` : "declared in the formulation"}
                                </span>{" "}
                                <span className="text-slate-500">against {lim}</span>
                                {c.test?.reportRef && <div className="text-xs text-slate-500">Report {c.test.reportRef}{c.test.testedOn ? `, ${fmtDate(c.test.testedOn)}` : ""}</div>}
                              </div>
                            )}
                          </TableCell>
                          <TableCell className="hidden md:table-cell text-right tabular-nums text-sm">{fmtNum(c.quantityKg)} kg</TableCell>
                          <TableCell>
                            {c.capa ? (
                              <a href={`#capa-${c.capa.refNo}`} className="font-mono text-xs font-medium text-primary-700 hover:underline" data-testid="capa-link">{c.capa.refNo}</a>
                            ) : <span className="text-xs text-slate-400">—</span>}
                            {c.capa && <div className="text-xs text-slate-500">{c.capa.status === "OPEN" ? `${c.capa.ownerName} · due ${fmtDate(c.capa.dueDate)}` : "closed"}</div>}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              )}
            </DataState>
            {resultFor && <LabResultDialog c={resultFor} onClose={() => setResultFor(null)} onSaved={reloadAll} />}
          </Section>
          <Section title="Corrective actions (CAPA)" description="One CAPA for each restricted substance above its limit and for each wastewater result outside its limits, owned by the site's ESG checker and due 30 days after it was found."
            action={
              <Select value={capaKind} onValueChange={setCapaKind} className="w-44" aria-label="CAPA kind" data-testid="capa-kind">
                <SelectItem value="">All CAPAs</SelectItem>
                <SelectItem value="CHEMISTRY">Chemistry</SelectItem>
                <SelectItem value="WASTEWATER">Wastewater</SelectItem>
              </Select>
            }>
            <DataState state={capas} rows={3}>
              {(d) => {
                const rows = d.items.filter((c) => !capaKind || c.sourceKind === capaKind);
                return rows.length === 0 ? <EmptyState title="No CAPAs raised" /> : (
                  <Table data-testid="capas-table">
                    <TableHeader><TableRow><TableHead>Ref</TableHead><TableHead>Site</TableHead><TableHead>Issue & action</TableHead><TableHead>Owner</TableHead><TableHead>Due</TableHead><TableHead>Status</TableHead><TableHead /></TableRow></TableHeader>
                    <TableBody>
                      {rows.map((c) => <CapaRow key={c.id} c={c} onClosed={reloadAll} />)}
                    </TableBody>
                  </Table>
                );
              }}
            </DataState>
          </Section>
        </TabsContent>

        <TabsContent value="rsl"><RslTab /></TabsContent>
        <TabsContent value="wastewater"><WastewaterTab sites={summary.data?.sites ?? []} onSaved={reloadAll} /></TabsContent>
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
    <TableRow id={`capa-${c.refNo}`} data-testid="capa-row" data-ref={c.refNo} data-status={c.status} data-kind={c.sourceKind} className="scroll-mt-24 target:bg-amber-50">
      <TableCell className="font-mono text-xs font-medium">
        {c.refNo}
        <div className="mt-1">{c.sourceKind === "WASTEWATER"
          ? <Badge className="border-cyan-200 bg-cyan-50 text-cyan-900">Wastewater</Badge>
          : <Badge className="border-violet-200 bg-violet-50 text-violet-800">Chemistry</Badge>}</div>
      </TableCell>
      <TableCell className="text-sm">{c.siteCode}</TableCell>
      <TableCell className="max-w-md text-sm">
        <div className="font-medium text-slate-800">{c.title}</div>
        {c.wastewater && (
          <div className="mt-0.5 text-xs text-slate-600" data-testid="capa-wastewater">
            {c.wastewater.parameter} {fmtValue(c.wastewater.value, c.wastewater.unit)} against {c.wastewater.limit} · sample {fmtDate(c.wastewater.sampleDate)} · {c.wastewater.labName}
            {c.wastewater.reportRef ? `, report ${c.wastewater.reportRef}` : ""}
          </div>
        )}
        {c.chemical?.testedValue != null && (
          <div className="mt-0.5 text-xs text-slate-600">{c.chemical.productName}: lab result {conc(c.chemical.testedValue)} {c.chemical.testedUnit ?? ""} (CAS {c.chemical.matchedCas ?? c.chemical.casNumber})</div>
        )}
        <div className="mt-0.5 whitespace-pre-line text-xs text-slate-500">{c.action}</div>
      </TableCell>
      <TableCell className="text-sm">{c.ownerName}</TableCell>
      <TableCell className={`text-sm ${c.overdue ? "font-medium text-rose-700" : ""}`}>{fmtDate(c.dueDate)}{c.overdue && " (overdue)"}</TableCell>
      <TableCell>{c.status === "OPEN" ? <Badge className="border-amber-200 bg-amber-50 text-amber-900">Open</Badge> : <Badge className="border-emerald-200 bg-emerald-50 text-emerald-800">Closed</Badge>}</TableCell>
      <TableCell className="text-right">
        {c.status === "OPEN" && <Button size="sm" variant="outline" onClick={() => setOpen(true)} data-testid="capa-close">Close</Button>}
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Close {c.refNo}</DialogTitle>
              <DialogDescription>{c.sourceKind === "WASTEWATER"
                ? "Record what was changed at the treatment plant and the result of the new sample. The note goes into the audit log."
                : "Record how the non-conformance was resolved (substitute, lab result, disposal). The note goes into the audit log."}</DialogDescription>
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

const CONC_UNITS = ["mg/kg", "ppm", "µg/g", "µg/kg", "ppb", "g/kg", "%", "µg/m²", "mg/m²"];

// A lab result for the restricted substance in a site's product: the line is judged again at once,
// and above the group's limit it raises its CAPA.
function LabResultDialog({ c, onClose, onSaved }: { c: Chem; onClose: () => void; onSaved: () => void }) {
  const m = c.match;
  const [form, setForm] = useState({ value: "", unit: m?.limitUnit ?? "mg/kg", reportRef: "", testedOn: "" });
  const [done, setDone] = useState<string | null>(null);
  const { run, busy, error } = useAction();
  const ok = form.value !== "" && !Number.isNaN(Number(form.value)) && Number(form.value) >= 0 && form.reportRef.trim().length >= 2 && form.testedOn;
  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Lab result for {c.productName}</DialogTitle>
          <DialogDescription>
            {c.siteCode} · {m ? `${m.substance} (CAS ${m.casNumber}), group ${m.group}, limit ${limitText(m.limitValue, m.limitUnit, m.notIntentionallyAdded)}` : c.casNumber}
          </DialogDescription>
        </DialogHeader>
        {done ? <Alert variant="info" data-testid="lab-result-saved"><AlertDescription>{done}</AlertDescription></Alert> : (
          <div className="grid gap-2 sm:grid-cols-2">
            <div className="space-y-1"><Label htmlFor="lr-value">Concentration found</Label>
              <Input id="lr-value" type="number" min={0} step="any" value={form.value} onChange={(e) => setForm({ ...form, value: e.target.value })} data-testid="lr-value" /></div>
            <div className="space-y-1"><Label>Unit</Label>
              <Select value={form.unit} onValueChange={(v) => setForm({ ...form, unit: v })} aria-label="Unit">
                {CONC_UNITS.map((u) => <SelectItem key={u} value={u}>{u}</SelectItem>)}
              </Select></div>
            <div className="space-y-1"><Label htmlFor="lr-ref">Lab report reference</Label>
              <Input id="lr-ref" value={form.reportRef} onChange={(e) => setForm({ ...form, reportRef: e.target.value })} data-testid="lr-ref" /></div>
            <div className="space-y-1"><Label htmlFor="lr-date">Report date</Label>
              <Input id="lr-date" type="date" value={form.testedOn} onChange={(e) => setForm({ ...form, testedOn: e.target.value })} data-testid="lr-date" /></div>
          </div>
        )}
        <ActionError error={error} />
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={onClose}>{done ? "Done" : "Cancel"}</Button>
          {!done && (
            <Button disabled={!ok || !!busy} data-testid="lr-save" onClick={() => run("save", async () => {
              const r = await esgApi<Chem & { capaRaised: string | null }>(`/chemistry/inventory/${c.id}/test`, { method: "POST", json: {
                concentration: Number(form.value), unit: form.unit, reportRef: form.reportRef.trim(), testedOn: form.testedOn } });
              setDone(r.conformance === "NON_CONFORMANT"
                ? `Above the limit. ${r.capaRaised ? `CAPA ${r.capaRaised} raised for ${r.capa?.ownerName ?? "the site's checker"}.` : `CAPA ${r.capa?.refNo ?? ""} is already open.`}`
                : r.conformance === "NEEDS_TEST" ? (r.screenNote ?? "The result could not be compared with the limit.") : "Within the limit. The line no longer needs action on this substance.");
              onSaved();
            })}>{busy ? <Spinner /> : <CheckCircle2 className="h-4 w-4" />} Save result</Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

type RslGroup = {
  code: string; name: string; listCode: string; category: string; limitValue: number | null; limitUnit: string | null; basis: string;
  notIntentionallyAdded: boolean; members: { casNumber: string; substance: string; onList: boolean }[];
};

function RslTab() {
  const st = useEsg<{
    items: { id: string; listCode: string; casNumber: string; substance: string; substanceGroup: string; group: string; limitValue: number | null; limitUnit: string | null }[];
    listVersion: string | null; restrictedList: ListInfo | null; groups: RslGroup[]; counts: { RSL: number; MRSL: number };
  }>("/chemistry/rsl");
  const [list, setList] = useState("");
  const [view, setView] = useState("groups");
  const head = st.data?.restrictedList;
  return (
    <Section title="Restricted-substance list"
      description={st.data ? `${head?.label ?? st.data.listVersion}${head?.effectiveFrom ? `, in effect from ${fmtDate(head.effectiveFrom)}` : ""} — ${st.data.counts.MRSL} MRSL (input chemicals) and ${st.data.counts.RSL} RSL (finished product) substances, read as ${count(st.data.groups.length, "substance group")}. A product matches a group on any of the group's CAS numbers.` : undefined}
      action={
        <div className="flex flex-wrap gap-2">
          <Select value={view} onValueChange={setView} className="w-44" aria-label="View" data-testid="rsl-view"><SelectItem value="groups">By substance group</SelectItem><SelectItem value="rows">As listed</SelectItem></Select>
          <Select value={list} onValueChange={setList} className="w-40" aria-label="List"><SelectItem value="">Both lists</SelectItem><SelectItem value="MRSL">MRSL</SelectItem><SelectItem value="RSL">RSL</SelectItem></Select>
        </div>
      }>
      <DataState state={st} rows={6} empty={(d) => d.items.length === 0}>
        {(d) => view === "groups" ? (
          <Table data-testid="rsl-groups">
            <TableHeader><TableRow><TableHead>List</TableHead><TableHead>Substance group</TableHead><TableHead className="text-right">Limit</TableHead><TableHead>CAS numbers matched</TableHead></TableRow></TableHeader>
            <TableBody>
              {d.groups.filter((g) => !list || g.listCode === list).map((g) => (
                <TableRow key={`${g.listCode}-${g.code}`} data-testid="rsl-group" data-group={g.code}>
                  <TableCell><Badge className={g.listCode === "MRSL" ? "border-violet-200 bg-violet-50 text-violet-800" : "border-sky-200 bg-sky-50 text-sky-800"}>{g.listCode}</Badge></TableCell>
                  <TableCell className="text-sm"><div className="font-medium text-slate-800">{g.name}</div><div className="text-xs text-slate-500">{g.category} · limit on {g.basis}</div></TableCell>
                  <TableCell className="text-right text-sm tabular-nums">{limitText(g.limitValue, g.limitUnit, g.notIntentionallyAdded)}</TableCell>
                  <TableCell className="max-w-md text-xs text-slate-600">
                    {g.members.map((m, i) => (
                      <span key={m.casNumber} title={m.substance} className={m.onList ? "font-mono text-slate-900" : "font-mono"}>{m.casNumber}{i < g.members.length - 1 ? ", " : ""}</span>
                    ))}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : (
          <Table data-testid="rsl-table">
            <TableHeader><TableRow><TableHead>List</TableHead><TableHead>Substance</TableHead><TableHead>CAS</TableHead><TableHead className="hidden md:table-cell">Group</TableHead><TableHead className="text-right">Limit</TableHead></TableRow></TableHeader>
            <TableBody>
              {d.items.filter((s) => !list || s.listCode === list).map((s) => (
                <TableRow key={s.id}>
                  <TableCell><Badge className={s.listCode === "MRSL" ? "border-violet-200 bg-violet-50 text-violet-800" : "border-sky-200 bg-sky-50 text-sky-800"}>{s.listCode}</Badge></TableCell>
                  <TableCell className="text-sm">{s.substance}</TableCell>
                  <TableCell className="font-mono text-xs">{s.casNumber}</TableCell>
                  <TableCell className="hidden md:table-cell text-sm text-slate-600">{s.group ?? s.substanceGroup}</TableCell>
                  <TableCell className="text-right text-sm tabular-nums">{s.limitValue === null ? "—" : `${conc(s.limitValue)} ${s.limitUnit ?? ""}`}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </DataState>
    </Section>
  );
}

function WastewaterTab({ sites, onSaved }: { sites: SiteRow[]; onSaved: () => void }) {
  const [plant, setPlant] = useState("");
  const st = useEsg<Ww>(`/chemistry/wastewater${plant ? `?plantId=${plant}` : ""}`);
  const [onlyFail, setOnlyFail] = useState("");
  const items = (st.data?.items ?? []).filter((i) => !onlyFail || !i.passed);
  const failText = (i: WwItem) => (i.side === "below" ? `below ${fmtNum(i.limitMin)}` : i.exceedancePct != null ? `+${i.exceedancePct}%` : "above the limit");
  return (
    <div className="space-y-6">
    <Section title="Wastewater lab results" description="Conventional discharge parameters per site, by sample date, judged against both limits (pH has a floor and a ceiling). Every result outside its limits raises a CAPA for the site's checker, due 30 days after it was recorded."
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
                  {d.items.filter((i) => !i.passed).slice(0, 4).map((i) => `${i.siteCode} ${i.parameter} ${fmtNum(i.value)} ${i.unit} (limit ${i.limit}) on ${fmtDate(i.sampleDate)}${i.capa ? `, ${i.capa.refNo}` : ""}`).join("; ")}
                  {d.withoutCapa > 0 && ` ${count(d.withoutCapa, "exceedance has", "exceedances have")} no CAPA yet; run screening to raise ${d.withoutCapa === 1 ? "it" : "them"}.`}
                </AlertDescription>
              </Alert>
            )}
            {items.length === 0 ? <EmptyState title="No lab results for this selection" /> : (
              <Table data-testid="ww-table">
                <TableHeader><TableRow><TableHead>Sample date</TableHead><TableHead>Facility</TableHead><TableHead>Parameter</TableHead><TableHead className="text-right">Result</TableHead><TableHead className="text-right">Limits</TableHead><TableHead>Status</TableHead><TableHead>CAPA</TableHead><TableHead className="hidden lg:table-cell">Lab</TableHead></TableRow></TableHeader>
                <TableBody>
                  {items.slice(0, 400).map((i) => (
                    <TableRow key={i.id} data-testid="ww-row" data-site={i.siteCode} data-parameter={i.parameter} data-passed={i.passed ? "1" : "0"} className={i.passed ? undefined : "bg-rose-50"}>
                      <TableCell className="text-sm">{fmtDate(i.sampleDate)}</TableCell>
                      <TableCell className="text-sm">{i.siteCode}</TableCell>
                      <TableCell className="text-sm">{i.parameter}</TableCell>
                      <TableCell className="text-right tabular-nums text-sm font-medium">{fmtValue(i.value, i.unit)}</TableCell>
                      <TableCell className="text-right tabular-nums text-sm text-slate-600" data-testid="ww-limit">{i.limit}</TableCell>
                      <TableCell>{i.passed ? <Badge className="border-emerald-200 bg-emerald-50 text-emerald-800">Pass</Badge>
                        : <Badge className="border-rose-200 bg-rose-100 text-rose-800" data-testid="ww-fail">Fail {failText(i)}</Badge>}</TableCell>
                      <TableCell className="text-xs" data-testid={i.capa ? "ww-capa" : undefined}>
                        {i.capa ? (
                          <>
                            <span className="font-mono font-medium text-slate-900">{i.capa.refNo}</span>
                            <div className="text-slate-500">{i.capa.ownerName}</div>
                            <div className={i.capa.overdue ? "font-medium text-rose-700" : "text-slate-500"}>
                              {i.capa.status === "OPEN" ? `due ${fmtDate(i.capa.dueDate)}${i.capa.overdue ? " (overdue)" : ""}` : "closed"}
                            </div>
                          </>
                        ) : i.passed ? <span className="text-slate-400">—</span> : <span className="text-amber-900">Not raised yet</span>}
                      </TableCell>
                      <TableCell className="hidden lg:table-cell text-xs text-slate-500">{i.labName}{i.reportRef ? <div>Report {i.reportRef}</div> : null}</TableCell>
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
    <SiteWastewaterForm sites={sites} onSaved={() => { st.reload(); onSaved(); }} />
    </div>
  );
}

const SITE_WW_UNITS: Record<string, string> = { pH: "pH", COD: "mg/L", BOD5: "mg/L", TSS: "mg/L", "Total chromium": "mg/L", "Colour (436 nm)": "m-1" };

// A site's wastewater lab report. Each parameter is judged at once; one outside its limits raises a CAPA.
function SiteWastewaterForm({ sites, onSaved }: { sites: SiteRow[]; onSaved: () => void }) {
  const limits = useEsg<{ items: Limit[] }>("/chemistry/zdhc/limits");
  const { run, busy, error } = useAction();
  const [head, setHead] = useState({ plantId: "", sampleDate: "", labName: "", reportRef: "" });
  const [rows, setRows] = useState<{ parameter: string; value: string; unit: string }[]>([{ parameter: "COD", value: "", unit: "mg/L" }]);
  const [saved, setSaved] = useState<string | null>(null);
  const units: Record<string, string> = { ...SITE_WW_UNITS, ...Object.fromEntries((limits.data?.items ?? []).map((l) => [l.parameter, l.unit])) };
  const params = limits.data?.items.length ? limits.data.items.map((l) => l.parameter) : Object.keys(SITE_WW_UNITS);
  const ok = head.plantId && head.sampleDate && head.labName.trim().length >= 2 && rows.length > 0
    && rows.every((r) => r.parameter && r.value !== "" && !Number.isNaN(Number(r.value)));
  return (
    <Section title="Record a site lab report" description="For the site's ESG checker or contributor, or the sustainability team. Results are judged against the company's limits.">
      <div className="space-y-3" data-testid="site-ww-form">
        {saved && <Alert variant="info" data-testid="site-ww-saved"><AlertDescription>{saved}</AlertDescription></Alert>}
        <ActionError error={error} />
        <div className="grid gap-2 md:grid-cols-4">
          <div className="space-y-1"><Label>Site</Label>
            <Select value={head.plantId} onValueChange={(v) => setHead({ ...head, plantId: v })} aria-label="Site" data-testid="site-ww-site">
              <SelectItem value="" disabled>Choose a site</SelectItem>
              {sites.map((s) => <SelectItem key={s.plantId} value={s.plantId}>{s.siteCode} · {s.siteName}</SelectItem>)}
            </Select></div>
          <div className="space-y-1"><Label htmlFor="sww-date">Sample date</Label><Input id="sww-date" type="date" value={head.sampleDate} onChange={(e) => setHead({ ...head, sampleDate: e.target.value })} data-testid="site-ww-date" /></div>
          <div className="space-y-1"><Label htmlFor="sww-lab">Laboratory</Label><Input id="sww-lab" value={head.labName} onChange={(e) => setHead({ ...head, labName: e.target.value })} data-testid="site-ww-lab" /></div>
          <div className="space-y-1"><Label htmlFor="sww-ref">Report reference (optional)</Label><Input id="sww-ref" value={head.reportRef} onChange={(e) => setHead({ ...head, reportRef: e.target.value })} /></div>
        </div>
        {rows.map((r, i) => (
          <div key={i} className="grid gap-2 md:grid-cols-[16rem_10rem_8rem_auto] md:items-end">
            <Select value={r.parameter} onValueChange={(v) => setRows(rows.map((x, j) => (j === i ? { ...x, parameter: v, unit: units[v] ?? x.unit } : x)))} aria-label="Parameter" data-testid={`site-ww-param-${i}`}>
              {params.map((p) => <SelectItem key={p} value={p}>{p}</SelectItem>)}
            </Select>
            <Input type="number" step="any" value={r.value} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)))} aria-label="Result" data-testid={`site-ww-value-${i}`} />
            <span className="text-sm text-slate-600">{r.unit}</span>
            <Button variant="ghost" size="sm" disabled={rows.length === 1} onClick={() => setRows(rows.filter((_, j) => j !== i))} aria-label="Remove parameter"><Trash2 className="h-4 w-4" /></Button>
          </div>
        ))}
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => setRows([...rows, { parameter: "pH", value: "", unit: units.pH ?? "pH" }])}><Plus className="h-4 w-4" /> Parameter</Button>
          <Button size="sm" disabled={!ok || !!busy} data-testid="site-ww-save" onClick={() => run("save", async () => {
            const r = await esgApi<{ failed: string[]; capas: { refNo: string; ownerName: string; dueDate: string }[] }>("/chemistry/wastewater", { method: "POST", json: {
              plantId: head.plantId, sampleDate: head.sampleDate, labName: head.labName.trim(), reportRef: head.reportRef.trim() || null,
              results: rows.map((x) => ({ parameter: x.parameter, value: Number(x.value), unit: x.unit })) } });
            setSaved(r.failed.length
              ? `Saved. Outside the limits: ${r.failed.join(", ")}. ${r.capas.map((c) => `${c.refNo} raised for ${c.ownerName}, due ${fmtDate(c.dueDate)}`).join("; ")}.`
              : "Saved. Every parameter is within its limits.");
            setRows([{ parameter: "COD", value: "", unit: units.COD ?? "mg/L" }]);
            onSaved();
          })}>{busy ? <Spinner /> : <CheckCircle2 className="h-4 w-4" />} Save results</Button>
        </div>
      </div>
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
