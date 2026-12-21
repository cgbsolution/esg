"use client";

// WS4 — Higg FEM imports. A facility export (CSV or XLSX, as downloaded from
// the Higg platform) is read through the company's column template. Each
// facility row becomes an assessment waiting for review and pre-fills its
// partner's questionnaire; only an accepted assessment sets the partner's
// supplier-specific Scope 3 (allocated by the company's share of the
// facility's output). Verified FEM data ranks above self-assessed.

import { useRef, useState } from "react";
import { CheckCircle2, Download, Factory, FileUp, Undo2, Upload } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectItem } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { ActionError, useAction } from "@/components/esg/core";
import { RequirePerm, useEsgMe } from "@/components/esg/esg-provider";
import { DataState, EmptyState, Section, Spinner } from "@/components/esg/ui";
import { esgApi, esgDownload, esgUpload, type EsgState, useEsg } from "@/lib/esg/api";
import { count, fmtDateTime, fmtNum, fmtShare, groupTrim } from "@/lib/esg/format";
import { catLabel, CountCard } from "../parts";
import { FlagBadge } from "../supplier-parts";

type Check = { rule: string; severity: string; message: string };
/** The short names of the checks in the review queue; the full sentence is in the assessment. */
const CHECK_LABEL: Record<string, string> = {
  NEGATIVE: "Below zero", NO_GHG: "No Scope 1 or 2", NO_SHARE: "No share set", OLD_DATA: "Old data", YEAR_ON_YEAR: "Large change",
  SELF_ASSESSED: "Not verified",
};
type Assessment = {
  id: string; higgId: string; facilityName: string; partnerCode: string | null; partnerName: string | null; fy: string; module: string;
  assessmentYear: number; verification: "VERIFIED" | "SELF_ASSESSED"; status: string; energyGj: number | null; renewableElecPct: number | null;
  waterKl: number | null; wastewaterKl: number | null; wasteT: number | null; hazardousWasteT: number | null; chemLevel: string | null;
  s1Tco2e: number | null; s2Tco2e: number | null; bySource: { key: string; label: string; group: string; value: number; unit: string }[];
  texts: Record<string, string>; checks: Check[]; sharePct: number | null; allocatedTco2e: number | null; reviewedBy: string | null;
  reviewedAt: string | null; reviewNote: string | null; reasonCode: string | null; justification: string | null;
  provenance: { sourceType: string; sourceRef: string; evidenceIds: string[]; ingestedAt: string | null; rawPayloadHash: string };
};
type List = { items: Assessment[]; counts: Record<string, number>; reasonCodes: { code: string; label: string }[] };
type Imported = { id: string; fileName: string; rowsRead: number; filed: number; unmapped: number; rejected: number; duplicates: number;
  problems: { row: number | null; higgId?: string; message: string }[]; uploadedBy: string | null; createdAt: string; module: string | null };
type Facility = { higgId: string; facilityName: string; country: string | null; partnerCode: string | null; partnerName: string | null; sharePct: number | null;
  counts: Record<string, number> };
type Facilities = { items: Facility[]; partners: { code: string; name: string; category: string }[] };
type Field = { key: string; label: string; group: string; kind: string; canonical?: string; required?: boolean };
type Template = { template: { columns: Record<string, { header: string | null; unit?: string }>; verifiedValues: string[] }; fields: Field[];
  units: Record<string, string[]>; problems: string[]; canEdit: boolean };

const STATES = [["WAITING", "Waiting for review"], ["UNMAPPED", "No partner yet"], ["ACCEPTED", "Accepted"], ["RETURNED", "Returned"], ["ALL", "All"]] as const;
const MIN_JUSTIFICATION = 20;

export default function HiggPage() {
  return (
    <RequirePerm perm="ESG.VALUE_CHAIN">
      <Higg />
    </RequirePerm>
  );
}

function VerificationBadge({ v }: { v: string }) {
  return v === "VERIFIED"
    ? <Badge className="border-emerald-200 bg-emerald-50 text-emerald-800" data-testid="higg-verified">Verified</Badge>
    : <Badge className="border-slate-200 bg-slate-50 text-slate-700">Self-assessed</Badge>;
}

function Higg() {
  const [tab, setTab] = useState("review");
  const [state, setState] = useState("WAITING");
  const list = useEsg<List>(`/apparel/higg/assessments?state=${state}`);
  const facilities = useEsg<Facilities>("/apparel/higg/facilities");
  const imports = useEsg<{ items: Imported[] }>("/apparel/higg/imports");
  const [last, setLast] = useState<Imported | null>(null);
  // The dialog lives outside the table: accepting moves the row out of the list it was opened from.
  const [picked, setPicked] = useState<Assessment | null>(null);
  const reloadAll = () => { list.reload(); facilities.reload(); imports.reload(); };

  return (
    <div className="space-y-6">
      <PageHeader title="Higg FEM imports"
        description="Facility exports from the Higg platform, read through your column template. Each facility waits here for review and pre-fills its supplier's questionnaire; only an accepted assessment sets the supplier's Scope 3, allocated by your share of the facility's output. Verified FEM data ranks above self-assessed."
        breadcrumbs={[{ label: "Value chain", href: "/value-chain" }, { label: "Higg imports" }]}
        action={<Button variant="outline" onClick={() => esgDownload("/apparel/higg/sample", "higg-fem-sample.csv")} data-testid="higg-sample">
          <Download className="h-4 w-4" /> Sample export</Button>} />

      <UploadCard onDone={(r) => { setLast(r); setState(r.unmapped && !r.filed ? "UNMAPPED" : "WAITING"); setTab("review"); reloadAll(); }} />
      {last && <ImportResult r={last} />}

      {list.data && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <CountCard label="Waiting for review" value={list.data.counts.WAITING ?? 0} unit="facilities" tone={list.data.counts.WAITING ? "bad" : "good"} testId="higg-waiting" />
          <CountCard label="No partner yet" value={list.data.counts.UNMAPPED ?? 0} unit="facilities" tone={list.data.counts.UNMAPPED ? "bad" : "neutral"} sub="Map them on the Facilities tab" />
          <CountCard label="Accepted" value={list.data.counts.ACCEPTED ?? 0} unit="assessments" tone="good" sub="Used for supplier Scope 3" />
          <CountCard label="Returned" value={list.data.counts.RETURNED ?? 0} unit="assessments" tone="neutral" />
        </div>
      )}

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="h-auto flex-wrap justify-start">
          <TabsTrigger value="review" data-testid="tab-higg-review">Review</TabsTrigger>
          <TabsTrigger value="facilities" data-testid="tab-higg-facilities">Facilities</TabsTrigger>
          <TabsTrigger value="imports" data-testid="tab-higg-imports">Imports</TabsTrigger>
          <TabsTrigger value="template" data-testid="tab-higg-template">Column template</TabsTrigger>
        </TabsList>
        <TabsContent value="review">
          <Section title="Assessments" action={
            <Select value={state} onValueChange={setState} className="w-52" aria-label="Status" data-testid="higg-state">
              {STATES.map(([k, l]) => <SelectItem key={k} value={k}>{l}</SelectItem>)}
            </Select>}>
            <DataState state={list} rows={5}>
              {(d) => d.items.length === 0 ? <EmptyState title="Nothing here" description="Import a Higg FEM export to start." icon={<Factory className="h-8 w-8" />} /> : (
                <Table data-testid="higg-table">
                  <TableHeader><TableRow>
                    <TableHead>Facility</TableHead><TableHead>Partner</TableHead><TableHead>Year</TableHead><TableHead>Data</TableHead>
                    <TableHead className="text-right">Energy</TableHead><TableHead className="hidden md:table-cell text-right">Water</TableHead>
                    <TableHead className="text-right">Scope 1 + 2</TableHead><TableHead>Checks</TableHead><TableHead />
                  </TableRow></TableHeader>
                  <TableBody>
                    {d.items.map((a) => (
                      <TableRow key={a.id} data-testid="higg-row" data-higg={a.higgId} data-status={a.status}>
                        <TableCell className="text-sm"><div className="font-medium text-slate-900">{a.facilityName}</div><div className="font-mono text-xs text-slate-500">{a.higgId}</div></TableCell>
                        <TableCell className="text-sm">{a.partnerName ?? <span className="text-slate-400">not mapped</span>}<div className="text-xs text-slate-500">{a.partnerCode}</div></TableCell>
                        <TableCell className="text-sm">{a.module} {a.assessmentYear}<div className="text-xs text-slate-500">{a.fy}</div></TableCell>
                        <TableCell><VerificationBadge v={a.verification} /></TableCell>
                        <TableCell className="text-right tabular-nums text-sm">{fmtNum(a.energyGj)} GJ</TableCell>
                        <TableCell className="hidden md:table-cell text-right tabular-nums text-sm">{fmtNum(a.waterKl)} kL</TableCell>
                        <TableCell className="text-right tabular-nums text-sm">{a.s1Tco2e === null || a.s2Tco2e === null ? "—" : `${groupTrim(a.s1Tco2e + a.s2Tco2e, 1)} tCO₂e`}</TableCell>
                        <TableCell><div className="flex flex-wrap gap-1">{a.checks.map((c) => <FlagBadge key={c.rule} severity={c.severity} label={CHECK_LABEL[c.rule] ?? c.rule.replace(/_/g, " ").toLowerCase()} />)}</div></TableCell>
                        <TableCell className="text-right">
                          <Button size="sm" variant={a.status === "SUBMITTED" ? "default" : "outline"} onClick={() => setPicked(a)} data-testid="higg-open">{a.status === "SUBMITTED" ? "Review" : "View"}</Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </DataState>
          </Section>
        </TabsContent>
        <TabsContent value="facilities"><FacilitiesTab st={facilities} onSaved={reloadAll} /></TabsContent>
        <TabsContent value="imports">
          <Section title="Imports" description="Every file is kept as evidence. A row already imported unchanged is skipped; a changed one replaces the assessment still waiting.">
            <DataState state={imports} rows={3}>
              {(d) => d.items.length === 0 ? <EmptyState title="No imports yet" /> : (
                <Table data-testid="higg-imports">
                  <TableHeader><TableRow><TableHead>When</TableHead><TableHead>File</TableHead><TableHead className="text-right">Rows</TableHead><TableHead className="text-right">Filed</TableHead>
                    <TableHead className="text-right">No partner</TableHead><TableHead className="text-right">Rejected</TableHead><TableHead className="text-right">Unchanged</TableHead><TableHead>By</TableHead></TableRow></TableHeader>
                  <TableBody>
                    {d.items.map((i) => (
                      <TableRow key={i.id}>
                        <TableCell className="text-sm">{fmtDateTime(i.createdAt)}</TableCell>
                        <TableCell className="text-sm">{i.fileName}</TableCell>
                        <TableCell className="text-right tabular-nums">{i.rowsRead}</TableCell>
                        <TableCell className="text-right tabular-nums">{i.filed}</TableCell>
                        <TableCell className="text-right tabular-nums">{i.unmapped}</TableCell>
                        <TableCell className="text-right tabular-nums">{i.rejected}</TableCell>
                        <TableCell className="text-right tabular-nums">{i.duplicates}</TableCell>
                        <TableCell className="text-sm">{i.uploadedBy}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </DataState>
          </Section>
        </TabsContent>
        <TabsContent value="template"><TemplateTab /></TabsContent>
      </Tabs>
      {picked && <ReviewDialog key={picked.id} a={picked} reasons={list.data?.reasonCodes ?? []} onClose={() => setPicked(null)} onDone={reloadAll} />}
    </div>
  );
}

function UploadCard({ onDone }: { onDone: (r: Imported) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [fy, setFy] = useState("");
  const { run, busy, error } = useAction();
  return (
    <Section title="Import a Higg FEM export" description="CSV or XLSX, one row per facility. The reporting year sets the financial year unless you choose one.">
      <div className="flex flex-wrap items-end gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="higg-file">File</Label>
          <Input id="higg-file" ref={ref} type="file" accept=".csv,.xlsx" className="w-72" data-testid="higg-file" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="higg-fy">Financial year (optional)</Label>
          <Input id="higg-fy" placeholder="FY 2025-26" value={fy} onChange={(e) => setFy(e.target.value)} className="w-36" />
        </div>
        <Button disabled={!file || !!busy} data-testid="higg-upload" onClick={() => run("up", async () => {
          const r = await esgUpload<Imported>("/apparel/higg/imports", file as File, fy.trim() ? { fy: fy.trim() } : {});
          setFile(null);
          if (ref.current) ref.current.value = "";
          onDone(r);
        })}>{busy ? <Spinner /> : <Upload className="h-4 w-4" />} Import</Button>
      </div>
      <div className="mt-3"><ActionError error={error} title="The file was not imported" /></div>
    </Section>
  );
}

function ImportResult({ r }: { r: Imported }) {
  return (
    <Alert variant={r.rejected || r.unmapped ? "warning" : "success"} data-testid="higg-import-result">
      <FileUp />
      <div>
        <AlertTitle>{r.fileName}: {count(r.rowsRead, "facility row")} read</AlertTitle>
        <AlertDescription>
          {r.filed} filed for review · {r.unmapped} without a partner · {r.rejected} rejected · {r.duplicates} unchanged since the last import.
          {r.problems.length > 0 && (
            <ul className="mt-1 list-disc pl-5">
              {r.problems.slice(0, 8).map((p, i) => <li key={i}>{p.row ? `Row ${p.row}: ` : ""}{p.message}</li>)}
            </ul>
          )}
        </AlertDescription>
      </div>
    </Alert>
  );
}

function ReviewDialog({ a, reasons, onClose, onDone }: { a: Assessment; reasons: { code: string; label: string }[]; onClose: () => void; onDone: () => void }) {
  const [comment, setComment] = useState("");
  const [reason, setReason] = useState("");
  const [why, setWhy] = useState("");
  const [back, setBack] = useState("");
  const [done, setDone] = useState<string | null>(null);
  const { run, busy, error } = useAction();
  const lead = useEsgMe().has("ESG.FLAG_OVERRIDE");
  const blocking = a.checks.some((c) => c.severity === "BLOCK");
  const whyOk = !blocking || (lead && !!reason && why.trim().length >= MIN_JUSTIFICATION);
  const waiting = a.status === "SUBMITTED" && !done;
  const groups = Array.from(new Set(a.bySource.map((x) => x.group)));
  return (
    <>
      <Dialog open onOpenChange={(v) => { if (!v) onClose(); }}>
        <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{a.facilityName} · {a.module} {a.assessmentYear}</DialogTitle>
            <DialogDescription>
              {a.higgId} · {a.partnerName ?? "no partner yet"} · {a.fy} · {a.verification === "VERIFIED" ? "verified" : "self-assessed"} · from {a.provenance.sourceRef}
            </DialogDescription>
          </DialogHeader>
          {done && <Alert variant="success" data-testid="higg-done"><CheckCircle2 /><AlertDescription>{done}</AlertDescription></Alert>}
          <div className="grid gap-4 md:grid-cols-2">
            {groups.map((g) => (
              <div key={g}>
                <p className="mb-1 text-xs font-medium uppercase tracking-wide text-slate-500">{g}</p>
                <dl className="space-y-0.5 text-sm">
                  {a.bySource.filter((x) => x.group === g).map((x) => (
                    <div key={x.key} className="flex justify-between gap-3"><dt className="text-slate-600">{x.label}</dt><dd className="tabular-nums">{fmtNum(x.value)} {x.unit}</dd></div>
                  ))}
                </dl>
              </div>
            ))}
          </div>
          <p className="text-sm text-slate-700">
            Share of the facility's output for you: {a.sharePct === null ? "not set" : fmtShare(a.sharePct, 1)}
            {a.allocatedTco2e !== null && ` · ${waiting ? "accepting allocates" : "allocated"} ${groupTrim(a.allocatedTco2e, 1)} tCO₂e to the supplier's Scope 3`}
            {a.chemLevel && ` · chemicals management ${a.chemLevel}`}
          </p>
          {a.checks.map((c) => (
            <div key={c.rule} className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs" data-testid="higg-check" data-rule={c.rule}>
              <FlagBadge severity={c.severity} /> <span className="text-slate-800">{c.message}</span>
            </div>
          ))}
          {a.reviewedBy && <p className="text-sm text-slate-600">{a.status === "ACCEPTED" ? "Accepted" : "Returned"} by {a.reviewedBy}, {fmtDateTime(a.reviewedAt)}{a.reviewNote ? `: ${a.reviewNote}` : ""}</p>}
          <ActionError error={error} />
          {waiting && (
            <div className="grid gap-4 border-t pt-3 md:grid-cols-2">
              <div className="space-y-2">
                <p className="text-sm font-medium text-slate-900">Accept</p>
                <Input placeholder="Comment (optional)" value={comment} onChange={(e) => setComment(e.target.value)} />
                {blocking && !lead && <p className="text-sm text-slate-700" data-testid="lead-only">A check blocks this assessment. Only the Sustainability Lead can accept this as it is, giving the reason. Return it with a comment, or leave it for the lead.</p>}
                {blocking && lead && (
                  <>
                    <Select value={reason} onValueChange={setReason} aria-label="Reason" data-testid="higg-reason">
                      <SelectItem value="" disabled>Reason for accepting despite the blocking check</SelectItem>
                      {reasons.map((r) => <SelectItem key={r.code} value={r.code}>{r.label}</SelectItem>)}
                    </Select>
                    <Textarea rows={2} placeholder={`Justification, at least ${MIN_JUSTIFICATION} characters`} value={why} onChange={(e) => setWhy(e.target.value)} data-testid="higg-why" />
                  </>
                )}
                <Button disabled={!whyOk || !!busy} data-testid="higg-accept" onClick={() => run("accept", async () => {
                  const r = await esgApi<{ scope3: { before: number | null; after: number; changed: boolean; kept?: boolean; restatementNeeded?: boolean; message?: string } | null }>(
                    `/apparel/higg/assessments/${a.id}/accept`, { method: "POST", json: { comment: comment.trim() || null, reasonCode: reason || null, justification: why.trim() || null } });
                  const s = r.scope3;
                  setDone(!s ? "Accepted. No Scope 1 + 2 or share of output, so the supplier's Scope 3 is unchanged."
                    : s.kept ? `Accepted. ${s.message ?? "The supplier's verified figure stays in use."}`
                    : `Accepted. Supplier Scope 3 for ${a.fy}: ${s.before === null ? "none" : `${groupTrim(s.before, 3)} tCO₂e`} → ${groupTrim(s.after, 3)} tCO₂e.${s.restatementNeeded ? " The year's figures are already issued: a disclosure flag waits for a restatement decision." : ""}`);
                  onDone();
                })}>{busy === "accept" ? <Spinner /> : <CheckCircle2 className="h-4 w-4" />} Accept</Button>
              </div>
              <div className="space-y-2">
                <p className="text-sm font-medium text-slate-900">Return</p>
                <Textarea rows={2} placeholder="Why it cannot be used (wrong facility, figures not trusted)" value={back} onChange={(e) => setBack(e.target.value)} data-testid="higg-return-note" />
                <Button variant="outline" disabled={back.trim().length < 5 || !!busy} data-testid="higg-return" onClick={() => run("return", async () => {
                  await esgApi(`/apparel/higg/assessments/${a.id}/return`, { method: "POST", json: { comment: back.trim() } });
                  setDone("Returned. Its figures are no longer offered to the supplier.");
                  onDone();
                })}>{busy === "return" ? <Spinner /> : <Undo2 className="h-4 w-4" />} Return</Button>
              </div>
            </div>
          )}
          <DialogFooter><Button variant="outline" onClick={onClose} data-testid="higg-close">Close</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function FacilitiesTab({ st, onSaved }: { st: EsgState<Facilities>; onSaved: () => void }) {
  return (
    <Section title="Facilities" description="Tie each Higg facility to its value-chain partner and record your share of the facility's output. Assessments waiting for a partner are filed as soon as it is mapped.">
      <DataState state={st} rows={4}>
        {(d) => d.items.length === 0 ? <EmptyState title="No facilities yet" description="They appear with the first import." /> : (
          <Table data-testid="higg-facilities">
            <TableHeader><TableRow><TableHead>Facility</TableHead><TableHead>Partner</TableHead><TableHead>Your share of output</TableHead><TableHead>Assessments</TableHead><TableHead /></TableRow></TableHeader>
            <TableBody>{d.items.map((f) => <FacilityRow key={f.higgId} f={f} partners={d.partners} onSaved={onSaved} />)}</TableBody>
          </Table>
        )}
      </DataState>
    </Section>
  );
}

function FacilityRow({ f, partners, onSaved }: { f: Facility; partners: Facilities["partners"]; onSaved: () => void }) {
  const [code, setCode] = useState(f.partnerCode ?? "");
  const [share, setShare] = useState(f.sharePct === null ? "" : String(f.sharePct));
  const [open, setOpen] = useState(false);
  const { run, busy, error } = useAction();
  const changed = code !== (f.partnerCode ?? "") || share !== (f.sharePct === null ? "" : String(f.sharePct));
  const shown = open ? partners : partners.filter((p) => p.code === code);
  return (
    <TableRow data-testid="higg-facility" data-higg={f.higgId}>
      <TableCell className="text-sm"><div className="font-medium">{f.facilityName}</div><div className="font-mono text-xs text-slate-500">{f.higgId}{f.country ? ` · ${f.country}` : ""}</div></TableCell>
      <TableCell className="w-72">
        <Select value={code} onValueChange={setCode} onOpenChange={setOpen} aria-label={`Partner for ${f.higgId}`} data-testid="higg-partner">
          <SelectItem value="">Not mapped</SelectItem>
          {shown.map((p) => <SelectItem key={p.code} value={p.code}>{p.code} · {p.name} ({catLabel(p.category)})</SelectItem>)}
        </Select>
      </TableCell>
      <TableCell className="w-40"><Input type="number" min={0} max={100} step="0.1" value={share} onChange={(e) => setShare(e.target.value)} aria-label="Share of output %" data-testid="higg-share" /></TableCell>
      <TableCell className="text-xs text-slate-600">{Object.entries(f.counts).map(([k, n]) => `${n} ${k.toLowerCase()}`).join(" · ") || "—"}</TableCell>
      <TableCell className="text-right">
        <Button size="sm" variant="outline" disabled={!changed || !!busy} data-testid="higg-map-save" onClick={() => run("map", async () => {
          await esgApi(`/apparel/higg/facilities/${encodeURIComponent(f.higgId)}`, { method: "PUT", json: { partnerCode: code || null, sharePct: share === "" ? null : Number(share) } });
          onSaved();
        })}>{busy ? <Spinner /> : null} Save</Button>
        {error && <p className="mt-1 text-xs text-rose-700">{error.message}</p>}
      </TableCell>
    </TableRow>
  );
}

function TemplateTab() {
  const st = useEsg<Template>("/apparel/higg/template");
  const [edit, setEdit] = useState<Record<string, string> | null>(null);
  const [verified, setVerified] = useState("");
  const [reason, setReason] = useState("");
  const { run, busy, error } = useAction();
  return (
    <Section title="Column template" description="Which column of your Higg export holds each figure, and its unit. Exports differ between modules and versions, so an administrator can change the headers here.">
      <DataState state={st} rows={8}>
        {(d) => {
          const cols = d.template.columns;
          return (
            <div className="space-y-3">
              {d.problems.length > 0 && <Alert variant="warning"><AlertDescription>{d.problems.join(" ")}</AlertDescription></Alert>}
              <p className="text-sm text-slate-700">Read as verified: {d.template.verifiedValues.join(", ")}</p>
              <Table data-testid="higg-template">
                <TableHeader><TableRow><TableHead>Figure</TableHead><TableHead>Column header</TableHead><TableHead>Unit</TableHead></TableRow></TableHeader>
                <TableBody>
                  {d.fields.map((f) => (
                    <TableRow key={f.key}>
                      <TableCell className="text-sm">{f.label}{f.required && <span className="text-rose-700"> *</span>}<div className="text-xs text-slate-500">{f.group}</div></TableCell>
                      <TableCell className="text-sm">
                        {edit ? <Input value={edit[f.key] ?? ""} onChange={(e) => setEdit({ ...edit, [f.key]: e.target.value })} aria-label={`Header for ${f.label}`} />
                          : (cols[f.key]?.header ?? <span className="text-slate-400">not read</span>)}
                      </TableCell>
                      <TableCell className="text-sm text-slate-600">{cols[f.key]?.unit ?? ""}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              {d.canEdit && !edit && (
                <Button variant="outline" onClick={() => { setEdit(Object.fromEntries(d.fields.map((f) => [f.key, cols[f.key]?.header ?? ""]))); setVerified(d.template.verifiedValues.join(", ")); }}>Change headers</Button>
              )}
              {edit && (
                <div className="space-y-2">
                  <Label htmlFor="higg-verified">Values that mean verified (comma separated)</Label>
                  <Input id="higg-verified" value={verified} onChange={(e) => setVerified(e.target.value)} />
                  <Label htmlFor="higg-reason">Reason for the change</Label>
                  <Input id="higg-reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Our 2025 export renamed the energy columns" />
                  <ActionError error={error} />
                  <div className="flex gap-2">
                    <Button disabled={reason.trim().length < 5 || !!busy} onClick={() => run("save", async () => {
                      await esgApi("/apparel/higg/template", { method: "PUT", json: {
                        columns: Object.fromEntries(Object.entries(edit).map(([k, h]) => [k, { header: h, ...(cols[k]?.unit ? { unit: cols[k].unit } : {}) }])),
                        verifiedValues: verified.split(",").map((v) => v.trim()).filter(Boolean), reason: reason.trim() } });
                      setEdit(null);
                      setReason("");
                      st.reload();
                    })}>{busy ? <Spinner /> : null} Save template</Button>
                    <Button variant="outline" onClick={() => setEdit(null)}>Cancel</Button>
                  </div>
                </div>
              )}
            </div>
          );
        }}
      </DataState>
    </Section>
  );
}
