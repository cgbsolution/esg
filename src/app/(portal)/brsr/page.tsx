"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { AlertTriangle, CheckCircle2, ChevronRight, FileCode2, FileSpreadsheet, FileText } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectItem } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/components/ui/toast";
import { RequirePerm, useEsgMe } from "@/components/esg/esg-provider";
import { DataState, EmptyState, LineageValue, Spinner } from "@/components/esg/ui";
import { esgDownload, useEsg } from "@/lib/esg/api";
import { fmtDate } from "@/lib/esg/format";
import { usePeriod } from "@/lib/esg/period";
import { BrsrTable, PolicyMatrixTable, type PolicyMatrix } from "@/components/esg/social";
import { RestatedList, RestatedMark, type RestatedCell } from "@/components/esg/restated";
import { DisclosureHeader, FiguresTable, NarrativeBlock, type DisclosureRow, type FrameworkView, type NarrativeMeta } from "../_reporting/figures";

/** GET /brsr/filing-readiness (reporting lead, admins): what stands between the report and a filing. */
type Readiness = {
  fy: string; ready: boolean; contentReady: boolean; official: boolean; entryPoint: string | null; lastVersion: string | null;
  lastExportAt: string | null; nextVersion: string;
  checks: { key: string; ok: boolean; label: string; detail: string; unmapped?: string[]; items?: (string | number)[] }[];
};

type CoreFigure = { resultCode: string; label: string; unit: string; resultId: string | null; value: number | null; computable: boolean; note: string | null; basis?: string | null; restated?: RestatedCell | null };
type CoreAttr = { attribute: number; title: string; figures: CoreFigure[]; checks?: string[]; status: "COMPLETE" | "PARTIAL" | "CANNOT_BE_COMPUTED" };
type Brsr = FrameworkView & {
  sections: Record<string, DisclosureRow[]>; core: { fy: string; runId: string | null; attributes: CoreAttr[] }; fyLocked: boolean;
  /** Section B's policy and management process matrix, from the policy register (WS6). */
  policyMatrix?: PolicyMatrix;
};

/** The figures of a row that its BRSR table does not already show. */
function outsideTable(r: DisclosureRow) {
  if (!r.table) return r.figures;
  const shown = new Set(r.table.rows.flatMap((x) => Object.values(x.cells).map((c) => c.code)));
  return r.figures.filter((f) => f.kind !== "METRIC" || !shown.has(f.resultCode));
}

const PRINCIPLES = ["P1", "P2", "P3", "P4", "P5", "P6", "P7", "P8", "P9"];
const PRINCIPLE_TITLE: Record<string, string> = {
  P1: "Ethics, transparency & accountability", P2: "Sustainable & safe goods", P3: "Employee well-being", P4: "Stakeholder engagement",
  P5: "Human rights", P6: "Environment", P7: "Public & regulatory policy", P8: "Inclusive growth", P9: "Consumer engagement",
};

/** Folded away: whether the report can be filed as it stands, its content first and then the XBRL package. */
function FilingReadiness({ r }: { r: Readiness }) {
  const open = r.checks.filter((c) => !c.ok).length;
  return (
    <details className="group rounded-lg border border-slate-200 px-4 py-3" data-testid="filing-readiness">
      <summary className="flex cursor-pointer select-none items-center gap-2 text-sm font-medium text-slate-800">
        <ChevronRight className="h-4 w-4 text-slate-500 transition-transform group-open:rotate-90" aria-hidden />
        Filing readiness
        {r.ready
          ? <Badge className="border-emerald-200 bg-emerald-50 text-emerald-800" data-testid="readiness-state">Ready to file</Badge>
          : <Badge className="border-amber-300 bg-amber-50 text-amber-900" data-testid="readiness-state">{open} to resolve</Badge>}
      </summary>
      <div className="mt-3 space-y-3 text-sm">
        <p className="measure text-slate-600">
          {r.official
            ? `XBRL exports for ${r.fy} use the SEBI BRSR taxonomy set below.`
            : `XBRL exports for ${r.fy} use a schema generated from your disclosure catalogue. It passes an XBRL processor's checks and suits internal review and assurance; a SEBI filing needs the official BRSR taxonomy, so set its entry point and element map, then export again.`}
        </p>
        <ul className="space-y-2">
          {r.checks.map((c) => (
            <li key={c.key} className="flex gap-2" data-testid={`readiness-${c.key}`} data-ok={c.ok}>
              {c.ok
                ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" aria-label="Done" />
                : <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-label="To resolve" />}
              <div>
                <p className="font-medium text-slate-800">{c.label}</p>
                <p className="text-slate-600">{c.detail}</p>
                {!!c.unmapped?.length && <p className="mt-0.5 font-mono text-xs text-slate-500">{c.unmapped.join(", ")}</p>}
                {!!c.items?.length && c.key !== "core" && <p className="mt-0.5 font-mono text-xs text-slate-500">{c.items.join(", ")}</p>}
              </div>
            </li>
          ))}
        </ul>
        <p className="text-xs text-slate-500">
          Last XBRL export:{" "}
          <span data-testid="xbrl-last-export">
            {r.lastExportAt ? new Date(r.lastExportAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" }) : "none yet"}
          </span>
          {r.lastVersion && <> · schema: <span data-testid="xbrl-taxonomy-version">{r.lastVersion}</span></>}. The entry point is kept in{" "}
          <Link href="/settings" className="text-primary-700 underline underline-offset-2">Settings</Link>.
        </p>
      </div>
    </details>
  );
}

export default function BrsrPage() {
  return (
    <RequirePerm perm="ESG.READ">
      <BrsrWorkspace />
    </RequirePerm>
  );
}

function BrsrWorkspace() {
  const { has } = useEsgMe();
  const { toast } = useToast();
  const { fy, fysState: fys } = usePeriod();
  const data = useEsg<Brsr>(fy ? `/brsr?fy=${encodeURIComponent(fy)}` : null);
  const narr = useEsg<NarrativeMeta[]>(fy ? `/narratives?fy=${encodeURIComponent(fy)}` : null);
  const readiness = useEsg<Readiness>(fy && (has("ESG.REPORT") || has("ESG.ADMIN")) ? `/brsr/filing-readiness?fy=${encodeURIComponent(fy)}` : null);
  const [cls, setCls] = useState("ALL");
  const [tab, setTab] = useState("core");
  const [principle, setPrinciple] = useState("P6");
  const [busy, setBusy] = useState<string | null>(null);
  const narrBySlot = useMemo(() => Object.fromEntries((narr.data ?? []).map((n) => [n.slotKey, n])), [narr.data]);

  const reloadAll = () => {
    data.reload();
    narr.reload();
  };

  async function download(kind: "pdf" | "xbrl" | "csv") {
    const ext = kind === "xbrl" ? "xml" : kind;
    setBusy(kind);
    try {
      await esgDownload(`/brsr/export.${kind}?fy=${encodeURIComponent(fy)}`, `BRSR-${fy.replace(/\s/g, "")}.${ext}`);
      if (kind === "xbrl") readiness.reload();
      toast({ title: `${kind.toUpperCase()} export downloaded`, variant: "success" });
    } catch (e: any) {
      toast({ title: "Export failed", description: e.message, variant: "error" });
    } finally {
      setBusy(null);
    }
  }

  const filterRows = (rows: DisclosureRow[] | undefined) =>
    (rows ?? []).filter((r) => cls === "ALL" || (r.indicatorClass ?? "ESSENTIAL") === cls);

  const renderRows = (rows: DisclosureRow[], d: Brsr) => {
    const fyLatest = d.fys[d.fys.length - 1];
    if (!rows.length) return <EmptyState title="No disclosures match this filter" description="Change the Essential / Leadership filter to see more." />;
    return (
      <div className="space-y-4">
        {rows.map((r) => (
          <Card key={r.id} data-testid={`disclosure-${r.code}`}>
            <CardHeader className="pb-3">
              <DisclosureHeader row={r} restated={d.restated} />
            </CardHeader>
            <CardContent className="space-y-3">
              {r.table && <BrsrTable table={r.table} figures={r.figures} fys={d.fys} restated={d.restated} />}
              <FiguresTable figures={outsideTable(r)} fys={d.fys} restated={d.restated} />
              {r.figures.filter((f) => f.kind === "NARRATIVE").map((f) => (
                <NarrativeBlock key={f.resultCode} slotKey={f.resultCode} fy={fyLatest} cell={(f.byFy as any)[fyLatest]}
                  meta={narrBySlot[f.resultCode]} editable onChanged={reloadAll} />
              ))}
              {!r.figures.length && <p className="text-sm text-slate-500">No metric or narrative is mapped to this disclosure yet.</p>}
            </CardContent>
          </Card>
        ))}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="BRSR and BRSR Core"
        description="Business Responsibility & Sustainability Report assembled from the metric store. Every figure opens its lineage (records → factor versions → result) in one click."
        breadcrumbs={[{ label: "BRSR & BRSR Core" }]}
      />
      <DataState state={fys} rows={8} empty={(l) => l.length === 0}>
        {() => (
      <DataState state={data} rows={8}>
        {(d) => (
          <div className="space-y-6">
            {!d.fyLocked && (
              <Alert variant="warning" size="lg" data-testid="provisional-banner">
                <AlertTriangle />
                <div>
                  <AlertTitle>PROVISIONAL — {d.fys[d.fys.length - 1]} is not fully locked</AlertTitle>
                  <AlertDescription className="mt-1">Some months are still open or in review. Figures can change until every month is locked; items without data show “Cannot be computed”.</AlertDescription>
                </div>
              </Alert>
            )}

            {!!d.lockNotes?.length && (
              <Alert variant="warning" size="lg" data-testid="lock-notes">
                <AlertTriangle />
                <div>
                  <AlertTitle>{d.lockNotes.length === 1 ? "One month was locked with something still open" : `${d.lockNotes.length} months were locked with something still open`}</AlertTitle>
                  <AlertDescription className="mt-1 space-y-1">
                    {d.lockNotes.map((n) => <p key={n.month}>{n.label}: {n.said}. Allowed by {n.by} on {fmtDate(n.at)}. Reason: {n.reason}</p>)}
                    <p>Entries that were not approved are not counted. The exports carry this note.</p>
                  </AlertDescription>
                </div>
              </Alert>
            )}

            <Card>
              <CardHeader className="flex flex-col gap-3 space-y-0 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <CardTitle className="text-base">Exports</CardTitle>
                  <CardDescription className="mt-1">
                    Reporting year {d.fys[d.fys.length - 1]} with comparatives {d.fys.slice(0, -1).join(", ") || "—"} · calculation run{" "}
                    <span className="font-mono text-xs">{d.runId ? d.runId.slice(0, 10) : "—"}</span>
                  </CardDescription>
                </div>
                {has("ESG.REPORT") && (
                  <div className="flex flex-wrap gap-2">
                    <Button variant="outline" size="sm" onClick={() => download("pdf")} disabled={busy !== null} data-testid="export-pdf">
                      {busy === "pdf" ? <Spinner /> : <FileText className="h-4 w-4" />} PDF
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => download("xbrl")} disabled={busy !== null} data-testid="export-xbrl">
                      {busy === "xbrl" ? <Spinner /> : <FileCode2 className="h-4 w-4" />} XBRL
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => download("csv")} disabled={busy !== null} data-testid="export-csv">
                      {busy === "csv" ? <Spinner /> : <FileSpreadsheet className="h-4 w-4" />} CSV
                    </Button>
                  </div>
                )}
              </CardHeader>
              {readiness.data && (
                <CardContent>
                  <FilingReadiness r={readiness.data} />
                </CardContent>
              )}
            </Card>

            <Tabs value={tab} onValueChange={setTab}>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <TabsList className="h-auto flex-wrap justify-start">
                  <TabsTrigger value="core" data-testid="tab-core">BRSR Core</TabsTrigger>
                  <TabsTrigger value="A" data-testid="tab-A">Section A</TabsTrigger>
                  <TabsTrigger value="B" data-testid="tab-B">Section B</TabsTrigger>
                  <TabsTrigger value="C" data-testid="tab-C">Section C</TabsTrigger>
                </TabsList>
                {tab !== "core" && (
                  <div className="flex items-center gap-2 text-sm text-slate-600">
                    <span>Indicators</span>
                    <Select id="class-filter" aria-label="Indicator class" value={cls} onValueChange={setCls} className="w-44">
                      <SelectItem value="ALL">Essential + Leadership</SelectItem>
                      <SelectItem value="ESSENTIAL">Essential only</SelectItem>
                      <SelectItem value="LEADERSHIP">Leadership only</SelectItem>
                    </Select>
                  </div>
                )}
              </div>

              <TabsContent value="core" className="mt-4">
                <CorePanel attrs={d.core.attributes} fy={d.core.fy} />
              </TabsContent>
              <TabsContent value="A" className="mt-4" data-testid="section-A">
                <p className="mb-3 text-sm text-slate-600">Section A — General disclosures</p>
                {renderRows(filterRows(d.sections.A), d)}
              </TabsContent>
              <TabsContent value="B" className="mt-4" data-testid="section-B">
                <p className="mb-3 text-sm text-slate-600">Section B — Management and process disclosures</p>
                {d.policyMatrix && (
                  <Card className="mb-4" data-testid="section-B-matrix">
                    <CardHeader className="pb-3">
                      <CardTitle className="text-base">Policy and management processes</CardTitle>
                      <CardDescription>Questions 1 to 12 of Section B, answered from the policy register and its Section B answers.</CardDescription>
                    </CardHeader>
                    <CardContent><PolicyMatrixTable m={d.policyMatrix} /></CardContent>
                  </Card>
                )}
                {renderRows(filterRows(d.sections.B), d)}
              </TabsContent>
              <TabsContent value="C" className="mt-4" data-testid="section-C">
                <Tabs value={principle} onValueChange={setPrinciple}>
                  <TabsList className="h-auto flex-wrap justify-start">
                    {PRINCIPLES.map((p) => (
                      <TabsTrigger key={p} value={p} data-testid={`principle-${p}`} title={PRINCIPLE_TITLE[p]}>
                        {p}
                        <Badge className="ml-1.5 border-slate-200 bg-white px-1.5 text-[10px] text-slate-600">{filterRows(d.sections[`C.${p}`]).length}</Badge>
                      </TabsTrigger>
                    ))}
                  </TabsList>
                  {PRINCIPLES.map((p) => (
                    <TabsContent key={p} value={p} className="mt-4">
                      <p className="mb-3 text-sm text-slate-600">Principle {p.slice(1)} — {PRINCIPLE_TITLE[p]}</p>
                      {renderRows(filterRows(d.sections[`C.${p}`]), d)}
                    </TabsContent>
                  ))}
                </Tabs>
              </TabsContent>
            </Tabs>
            <RestatedList r={d.restated} />
          </div>
        )}
      </DataState>
        )}
      </DataState>
    </div>
  );
}

const CORE_TONE: Record<string, string> = {
  COMPLETE: "border-emerald-200 bg-emerald-50 text-emerald-800",
  PARTIAL: "border-amber-200 bg-amber-50 text-amber-900",
  CANNOT_BE_COMPUTED: "border-slate-200 bg-slate-100 text-slate-600",
};

function CorePanel({ attrs, fy }: { attrs: CoreAttr[]; fy: string }) {
  return (
    <div className="space-y-3">
      <p className="text-sm text-slate-600">
        BRSR Core — the nine assurance attributes for {fy}. Each figure is a value with its lineage, or an explicit “Cannot be computed” with the reason.
      </p>
      <div className="grid gap-4 lg:grid-cols-2" data-testid="core-panel">
        {attrs.map((a) => (
          <Card key={a.attribute} data-testid={`core-attribute-${a.attribute}`}>
            <CardHeader className="pb-2">
              <div className="flex flex-wrap items-center gap-2">
                <Badge className="border-emerald-300 bg-emerald-100 text-emerald-900">Attribute {a.attribute}</Badge>
                <CardTitle className="text-sm">{a.title}</CardTitle>
                <Badge className={CORE_TONE[a.status]}>{a.status === "COMPLETE" ? "Complete" : a.status === "PARTIAL" ? (a.checks?.length && a.figures.every((f) => f.computable) ? "Needs attention" : "Partly computable") : "Cannot be computed"}</Badge>
              </div>
            </CardHeader>
            <CardContent>
              <ul className="divide-y divide-slate-100">
                {a.figures.map((f) => (
                  <li key={f.resultCode} className="flex flex-col gap-0.5 py-2 sm:flex-row sm:items-start sm:justify-between sm:gap-4" data-testid={`core-figure-${f.resultCode}`}>
                    <span className="flex flex-wrap items-center gap-1.5 text-sm text-slate-700">
                      {f.label}
                    </span>
                    <span className="text-right">
                      <LineageValue resultId={f.resultId} value={f.value} unit={f.unit} computable={f.computable} note={f.note} />
                      <RestatedMark cell={f.restated} />
                      {!f.computable && f.note && <span className="block max-w-xs text-xs text-slate-500" data-testid="cannot-be-computed-note">{f.note}</span>}
                      {f.computable && f.basis && <span className="block max-w-xs text-xs text-slate-500" data-testid="core-ppp-basis">{f.basis}</span>}
                    </span>
                  </li>
                ))}
              </ul>
              {!!a.checks?.length && (
                <ul className="mt-2 space-y-1 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900" data-testid={`core-checks-${a.attribute}`}>
                  {a.checks.map((c) => <li key={c}>{c}</li>)}
                </ul>
              )}
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
