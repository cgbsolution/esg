"use client";

// F6 — versioned emission-factor sets for Scope 1 and 2. A new version is drafted
// (ESG Admin), with the source of every changed value, and sent for approval with
// what it would change; a different person (Sustainability Lead) publishes it with
// a reason or returns it. Publishing starts a recalculation run, kept with the
// version as its difference report, and changes no reported figure: affected years
// wait for a restatement. Factor rows are never edited in place. The library's
// updates (a newer CEA version, a new IMF WEO edition) are offered on every tab.
// WS3 adds the factor library tab (ff_scope3_v2).

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, Download, ExternalLink, Eye, FilePlus2, Plus, RefreshCcw, Send, Trash2, Undo2, UserX } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectItem } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { RequirePerm, useEsgMe } from "@/components/esg/esg-provider";
import { LibraryTab } from "@/components/esg/factor-library";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DataState, LoadingState, Spinner, StatusBadge } from "@/components/esg/ui";
import { ActionError, useAction } from "@/components/esg/core";
import { esgApi, esgDownload, useEsg } from "@/lib/esg/api";
import { count, fmtDate, fmtDateTime, fmtNum, fmtPct, fmtValue } from "@/lib/esg/format";
import { cn } from "@/lib/utils";
import { RefrigerantGwps, type SettingsResp } from "@/components/esg/scope3-v2";

type FSetRow = { id: string; code: string; version: number; name: string; source: string | null; status: string; effectiveFrom: string; effectiveTo: string | null; publishedBy: string | null; publishedById: string | null; publishedAt: string | null; draftedBy: string | null; draftedById: string | null; submittedBy: string | null; submittedById: string | null; submittedAt: string | null; returnNote: string | null; recalcRunId: string | null; recalcSummary: string | null; supersedesId: string | null; notes: string | null; approvalReason?: string | null; factorCount: number | null; createdAt: string | null };
type Factor = { id: string; factorCode: string; activityMetricCode: string | null; scope: string; value: number; unit: string; citation: string | null; scope3Category: string | null; previousValue: number | null; changed: boolean;
  sourceName: string | null; sourceEdition: string | null; sourceRef: string | null; sourceUrl: string | null; sourcePublished: string | null; sourceYear: string | null; sourceLabel: string | null; sourced: boolean };
type DiffRow = { fy: string; resultCode: string; label: string; unit: string; before: number | null; after: number | null; delta: number | null; deltaPct: number | null };
type Preview = { setId: string; effectiveFrom: string; fys: string[]; diff: DiffRow[]; affectedDisclosures: string[]; summary?: string };
type SetDetail = FSetRow & { factors: Factor[]; preview: Preview | null; diff: { runId: string; fys: string[]; rows: DiffRow[]; summary: string; at: string } | null; withheld: { factorCode: string; why: string }[] };
type Proposal = { fy: string; baseSetId: string; baseVersion: number; baseName: string; effectiveFrom: string; effectiveTo: string | null; name: string; headline: string; valuesChange: number;
  changes: { code: string; kind: "VALUE" | "ADD" | "SOURCE"; from: number | null; to: number; unit: string; source: string | null; citation: string; sourceUrl: string | null }[] };
type Updates = { asOf: string; proposals: Proposal[]; next: string | null; blocked: string | null };
type Flag = { id: string; fy: string; resultCode: string; label: string; reason: string; refId: string; before: number | null; after: number | null; createdAt: string; resolvedAt: string | null; resolvedRunId: string | null };

function defaultEffectiveFrom(): string {
  const now = new Date();
  const fyStart = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
  return `${fyStart}-10-01`;
}

export default function FactorsPage() {
  return (
    <RequirePerm perm="ESG.READ">
      <Factors />
    </RequirePerm>
  );
}

function Factors() {
  const { flag } = useEsgMe();
  const [tab, setTab] = useState("library");
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    if (q.get("set") || q.get("tab") === "sets") setTab("sets");
  }, []);
  if (!flag("ff_scope3_v2")) return <SetsView updates />;
  return (
    <div className="space-y-5">
      <PageHeader title="Factor library" description="Every emission factor with its source, version, validity and citation. A new or changed factor is drafted, previewed and approved by a second person; a change to a closed year waits for a restatement run."
        breadcrumbs={[{ label: "Factor library" }]} />
      <UpdatesCard />
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="library" data-testid="tab-library">Library</TabsTrigger>
          <TabsTrigger value="sets" data-testid="tab-sets">Factor sets (Scope 1 and 2)</TabsTrigger>
          <TabsTrigger value="refrigerants" data-testid="tab-refrigerants">Refrigerants</TabsTrigger>
        </TabsList>
        <TabsContent value="library" className="pt-3"><LibraryTab /></TabsContent>
        <TabsContent value="sets" className="pt-3"><SetsView embedded /></TabsContent>
        <TabsContent value="refrigerants" className="pt-3"><Refrigerants /></TabsContent>
      </Tabs>
    </div>
  );
}

function Refrigerants() {
  const st = useEsg<SettingsResp>("/scope3/v2/settings");
  return <DataState state={st} rows={6}>{(d) => <RefrigerantGwps d={d} />}</DataState>;
}

/** What the factor library holds that the published sets do not: one proposal per financial year, latest first, drafted one at a time. */
function UpdatesCard() {
  const { has } = useEsgMe();
  const st = useEsg<Updates>("/factors/sets/updates");
  const act = useAction();
  const u = st.data;
  if (!u || u.proposals.length === 0) return null;
  async function draft() {
    const r = await act.run("draft", () => esgApi<{ id: string }>("/factors/sets/updates/draft", { method: "POST", json: { fy: u!.next } }));
    if (r) window.location.assign(`/factors?set=${r.id}`);
  }
  return (
    <Alert variant="warning" data-testid="factor-updates">
      <RefreshCcw />
      <div className="w-full space-y-2">
        <AlertTitle>Newer factors are out: {count(u.proposals.length, "year")} to update</AlertTitle>
        <AlertDescription>
          <ul className="list-disc space-y-1 pl-5" data-testid="factor-update-list">
            {u.proposals.map((p) => <li key={p.fy} data-testid={`factor-update-${p.fy}`}>{p.headline}</li>)}
          </ul>
          <p className="mt-2 text-xs">Each update is drafted from the library with the source of every value, sent for approval and published by someone else. Publishing starts a recalculation; reported figures change only with a restatement. The latest year is drafted first, so each version ends where the next one starts.</p>
          {u.blocked && <p className="mt-1 text-xs font-medium" data-testid="factor-update-blocked">{u.blocked}</p>}
        </AlertDescription>
        {has("ESG.FACTOR_MANAGE") && u.next && (
          <Button size="sm" onClick={draft} disabled={!!act.busy} data-testid="draft-factor-update">{act.busy ? <Spinner /> : <FilePlus2 className="h-4 w-4" />} Draft the {u.next} update</Button>
        )}
        <ActionError error={act.error} />
      </div>
    </Alert>
  );
}

function SetsView({ embedded = false, updates = false }: { embedded?: boolean; updates?: boolean }) {
  const { has } = useEsgMe();
  const sets = useEsg<FSetRow[]>("/factors/sets");
  const [sel, setSel] = useState("");
  const [draftOpen, setDraftOpen] = useState(false);
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get("set");
    if (q) setSel(q);
  }, []);
  const active = sel || sets.data?.find((s) => s.status === "DRAFT" || s.status === "SUBMITTED")?.id || sets.data?.find((s) => s.status === "PUBLISHED" && !s.effectiveTo)?.id || sets.data?.[0]?.id || "";

  return (
    <div className="space-y-5">
      {embedded ? (
        has("ESG.FACTOR_MANAGE") ? <div className="flex justify-end"><Button onClick={() => setDraftOpen(true)} data-testid="draft-new-version"><FilePlus2 className="h-4 w-4" /> Draft new version</Button></div> : null
      ) : (
        <PageHeader title="Factor library" description="Versioned emission-factor sets with effective windows and citations. A new version is drafted, previewed and approved by a second person before it is used."
          breadcrumbs={[{ label: "Factor library" }]}
          action={has("ESG.FACTOR_MANAGE") ? <Button onClick={() => setDraftOpen(true)} data-testid="draft-new-version"><FilePlus2 className="h-4 w-4" /> Draft new version</Button> : undefined} />
      )}
      {updates && <UpdatesCard />}
      <DataState state={sets} rows={4} empty={(s) => s.length === 0}>
        {(rows) => (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
            <Card className="min-w-0 lg:col-span-1">
              <CardHeader className="pb-2"><CardTitle className="text-base">Factor sets</CardTitle><CardDescription>Newest version first.</CardDescription></CardHeader>
              <CardContent className="space-y-2" data-testid="factor-sets">
                {rows.map((s) => (
                  <Button key={s.id} variant="bare" onClick={() => setSel(s.id)} data-testid={`factor-set-${s.code}-v${s.version}`} data-status={s.status}
                    className={cn("block w-full rounded-md border p-3 text-left hover:bg-slate-50", active === s.id && "border-primary-400 bg-primary-50/40")}>
                    <span className="flex items-center justify-between gap-2"><span className="font-medium text-slate-900">{s.code} v{s.version}</span><StatusBadge status={s.status} /></span>
                    <span className="mt-0.5 block truncate text-xs text-slate-600">{s.name}</span>
                    <span className="mt-0.5 block text-xs text-slate-500">{fmtDate(s.effectiveFrom)} → {s.effectiveTo ? fmtDate(s.effectiveTo) : "open"} · {count(s.factorCount ?? 0, "factor")}</span>
                  </Button>
                ))}
              </CardContent>
            </Card>
            <div className="min-w-0 lg:col-span-2">{active ? <SetPanel key={active} id={active} onChanged={sets.reload} onDiscarded={() => { setSel(""); sets.reload(); }} /> : null}</div>
          </div>
        )}
      </DataState>
      {draftOpen && <DraftDialog sets={sets.data ?? []} onClose={() => setDraftOpen(false)} onCreated={(id) => { setDraftOpen(false); sets.reload(); setSel(id); }} />}
    </div>
  );
}

function SetPanel({ id, onChanged, onDiscarded }: { id: string; onChanged: () => void; onDiscarded: () => void }) {
  const { me, has } = useEsgMe();
  const st = useEsg<SetDetail>(`/factors/sets/${id}`);
  const act = useAction();
  const [preview, setPreview] = useState<Preview | null>(null);
  const [published, setPublished] = useState<{ changed: number; restatementRequired: boolean; fys: string[] } | null>(null);
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const flags = useEsg<Flag[]>(published || st.data?.status === "PUBLISHED" ? "/flags" : null);
  const d = st.data;
  const open = !!d && (d.status === "DRAFT" || d.status === "SUBMITTED");
  const ownDraft = open && (d!.draftedById === me.user.id || d!.submittedById === me.user.id);
  const myFlags = (flags.data ?? []).filter((f) => f.refId === id && f.reason === "FACTOR_CHANGE");
  const shown = preview ?? (d?.status === "SUBMITTED" ? d.preview : null);

  async function doPreview() {
    const r = await act.run("preview", () => esgApi<Preview>(`/factors/sets/${id}/preview`));
    if (r) setPreview(r);
  }
  async function discard() {
    const r = await act.run("discard", () => esgApi(`/factors/sets/${id}`, { method: "DELETE" }));
    if (r) onDiscarded();
  }
  async function approve() {
    const r = await act.run("approve", () => esgApi<{ changed: number; restatementRequired: boolean; diff: { fy: string }[] }>(`/factors/sets/${id}/approve`, { method: "POST", json: { reason } }));
    if (r) { setPublished({ changed: r.changed, restatementRequired: r.restatementRequired, fys: [...new Set(r.diff.map((x) => x.fy))] }); st.reload(); onChanged(); flags.reload(); }
  }
  async function submit() {
    const r = await act.run("submit", () => esgApi(`/factors/sets/${id}/submit`, { method: "POST" }));
    if (r) { setPreview(null); st.reload(); onChanged(); }
  }
  async function sendBack() {
    const r = await act.run("return", () => esgApi(`/factors/sets/${id}/return`, { method: "POST", json: { note } }));
    if (r) { setNote(""); st.reload(); onChanged(); }
  }

  if (st.loading && !d) return <LoadingState rows={6} />;
  return (
    <DataState state={st} rows={6}>
      {(d) => (
        <div className="space-y-5">
          <Card>
            <CardHeader className="pb-2">
              <div className="flex flex-wrap items-center gap-2"><StatusBadge status={d.status} /><span className="text-xs text-slate-500">{d.source}</span></div>
              <CardTitle className="mt-1 text-base" data-testid="set-title">{d.code} v{d.version} — {d.name}</CardTitle>
              <CardDescription>Effective {fmtDate(d.effectiveFrom)} → {d.effectiveTo ? fmtDate(d.effectiveTo) : "open"}
                {d.draftedBy ? ` · drafted by ${d.draftedBy}` : ""}{d.submittedAt ? ` · sent for approval ${fmtDateTime(d.submittedAt)}${d.submittedBy && d.submittedBy !== d.draftedBy ? ` by ${d.submittedBy}` : ""}` : ""}
                {d.publishedAt ? ` · published ${fmtDateTime(d.publishedAt)} by ${d.publishedBy}` : ""}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {d.notes && <p className="text-sm text-slate-600">{d.notes}</p>}
              {d.approvalReason && <p className="text-sm text-slate-600" data-testid="set-reason"><span className="font-medium text-slate-800">Reason for this version:</span> {d.approvalReason}</p>}
              {d.status === "DRAFT" && d.returnNote && (
                <Alert variant="warning" data-testid="set-returned"><Undo2 /><div><AlertTitle>Returned for changes</AlertTitle><AlertDescription>{d.returnNote} Discard it and draft again, or send it again as it is.</AlertDescription></div></Alert>
              )}
              {d.status === "SUBMITTED" && has("ESG.FACTOR_APPROVE") && !ownDraft && (
                <div className="space-y-1.5">
                  <Label htmlFor="approve-reason">Reason for this version</Label>
                  <Textarea id="approve-reason" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} data-testid="approve-reason"
                    placeholder="For example: CEA CO2 Baseline Database version 22.0 published the FY 2025-26 grid factor." />
                  <p className="text-xs text-slate-500">Shown with every figure this version moves, and on the restatement. Publishing starts a recalculation run.</p>
                  <Label htmlFor="return-note" className="pt-1">Or return it with a note</Label>
                  <Textarea id="return-note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} data-testid="return-note" placeholder="What to change before it is sent again" />
                </div>
              )}
              {open && (
                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" onClick={doPreview} disabled={!!act.busy} data-testid="preview-btn">{act.busy === "preview" ? <Spinner /> : <Eye className="h-4 w-4" />} {act.busy === "preview" ? "Recalculating preview…" : "Preview recalculation"}</Button>
                  {d.status === "DRAFT" && has("ESG.FACTOR_MANAGE") && (
                    <Button onClick={submit} disabled={!!act.busy} data-testid="submit-set-btn">{act.busy === "submit" ? <Spinner /> : <Send className="h-4 w-4" />} {act.busy === "submit" ? "Working out what it changes…" : "Send for approval"}</Button>
                  )}
                  {d.status === "SUBMITTED" && has("ESG.FACTOR_APPROVE") && (<>
                    <Button onClick={approve} disabled={!!act.busy || ownDraft || reason.trim().length < 10} data-testid="approve-set-btn">{act.busy === "approve" ? <Spinner /> : <CheckCircle2 className="h-4 w-4" />} {act.busy === "approve" ? "Publishing and recalculating…" : "Approve & publish"}</Button>
                    <Button variant="outline" onClick={sendBack} disabled={!!act.busy || ownDraft || note.trim().length < 10} data-testid="return-set-btn"><Undo2 className="h-4 w-4" /> Return</Button>
                  </>)}
                  {d.status === "DRAFT" && has("ESG.FACTOR_MANAGE") && (
                    <Button variant="ghost" className="text-rose-700" onClick={discard} disabled={!!act.busy} data-testid="discard-draft-btn"><Trash2 className="h-4 w-4" /> Discard draft</Button>
                  )}
                </div>
              )}
              {d.status === "SUBMITTED" && ownDraft && <Alert data-testid="waiting-approval"><Send /><AlertDescription>Sent for approval. Another person with factor approval publishes it or returns it.</AlertDescription></Alert>}
              {d.status === "DRAFT" && ownDraft && <Alert variant="warning" data-testid="own-draft"><UserX /><AlertDescription>You drafted this version: send it for approval, and another person publishes it.</AlertDescription></Alert>}
              <ActionError error={act.error} />
              {published && (
                <Alert variant="success" data-testid="set-published">
                  <CheckCircle2 />
                  <div><AlertTitle>Published{published.changed ? ` — ${count(published.changed, "figure")} will change` : ""}</AlertTitle>
                    <AlertDescription>
                      {published.restatementRequired
                        ? <>A recalculation run was made; no reported figure has changed. {published.fys.join(", ")} now wait for a restatement; the flagged figures are listed below. <Link href="/calculations" className="font-medium underline" data-testid="go-restate">Ask for the restatement</Link>.</>
                        : "A recalculation run was made. No reported figure changes, so no restatement is needed."}
                    </AlertDescription></div>
                </Alert>
              )}
            </CardContent>
          </Card>

          {shown && (
            <Card data-testid="preview-panel">
              <CardHeader className="pb-2"><CardTitle className="text-base">What it would change</CardTitle><CardDescription>{shown.fys.join(", ")} — {preview ? "worked out now" : "worked out when it was sent for approval"}; nothing is saved until the version is approved.</CardDescription></CardHeader>
              <CardContent className="space-y-3">
                <DiffTable rows={shown.diff} testid="preview-diff" />
                {shown.affectedDisclosures.length > 0 && (
                  <div data-testid="preview-disclosures"><p className="mb-1 text-sm font-medium text-slate-800">Affected disclosures</p>
                    <div className="flex flex-wrap gap-1.5">{shown.affectedDisclosures.map((x) => <Badge key={x} className="border-amber-200 bg-amber-50 text-amber-900">{x}</Badge>)}</div></div>
                )}
              </CardContent>
            </Card>
          )}

          {!open && d.diff && (
            <Card data-testid="recalc-report">
              <CardHeader className="pb-2">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div><CardTitle className="text-base">Recalculation when published</CardTitle>
                    <CardDescription>{d.diff.summary} Run {d.diff.runId.slice(0, 8)}, not a reported run: reported figures change with a restatement.</CardDescription></div>
                  <Button variant="outline" size="sm" onClick={() => act.run("csv", () => esgDownload(`/factors/sets/${d.id}/diff.csv`, `factor-version-${d.version}-recalculation.csv`))} data-testid="recalc-csv"><Download className="h-4 w-4" /> Difference report (CSV)</Button>
                </div>
              </CardHeader>
              <CardContent><DiffTable rows={d.diff.rows} testid="recalc-diff" /></CardContent>
            </Card>
          )}

          {!open && myFlags.length > 0 && (
            <Card data-testid="recalculated-flags">
              <CardHeader className="pb-2"><CardTitle className="text-base">Figures waiting for restatement</CardTitle><CardDescription>Figures this version changes. They change only when a restatement run is made.</CardDescription></CardHeader>
              <CardContent className="overflow-x-auto">
                <Table>
                  <TableHeader><TableRow><TableHead>Result</TableHead><TableHead>FY</TableHead><TableHead className="text-right">Before</TableHead><TableHead className="text-right">After</TableHead><TableHead>Status</TableHead></TableRow></TableHeader>
                  <TableBody>
                    {myFlags.map((f) => (
                      <TableRow key={f.id} data-testid="flag-row"><TableCell className="text-sm">{f.label}</TableCell><TableCell className="text-sm">{f.fy}</TableCell>
                        <TableCell className="text-right tabular-nums text-sm">{fmtNum(f.before)}</TableCell><TableCell className="text-right tabular-nums text-sm">{fmtNum(f.after)}</TableCell>
                        <TableCell>{f.resolvedAt ? <Badge className="border-emerald-200 bg-emerald-50 text-emerald-800">Restated</Badge> : <Badge className="border-amber-200 bg-amber-50 text-amber-900">Waiting for restatement</Badge>}</TableCell></TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-base">Factors</CardTitle><CardDescription>Each value with its source, version and the table or row it is read from. Changed values against the previous version are highlighted.</CardDescription></CardHeader>
            <CardContent className="space-y-3 overflow-x-auto">
              <Table data-testid="factors-table">
                <TableHeader><TableRow><TableHead>Code</TableHead><TableHead>Scope</TableHead><TableHead className="text-right">Value</TableHead><TableHead className="text-right">Previous</TableHead><TableHead>Source</TableHead><TableHead>Version</TableHead><TableHead>Table or row</TableHead></TableRow></TableHeader>
                <TableBody>
                  {d.factors.map((f) => (
                    <TableRow key={f.id} className={cn(f.changed && "bg-amber-50")} data-testid={`factor-${f.factorCode}`} data-changed={f.changed ? "true" : "false"}>
                      <TableCell className="font-mono text-xs">{f.factorCode}</TableCell>
                      <TableCell className="text-xs text-slate-600">{f.scope}{f.scope3Category ? ` · ${f.scope3Category}` : ""}</TableCell>
                      <TableCell className={cn("text-right tabular-nums text-sm", f.changed && "font-semibold text-amber-900")}>{f.value} {f.unit}</TableCell>
                      <TableCell className="text-right tabular-nums text-xs text-slate-500">{f.previousValue ?? "—"}</TableCell>
                      <TableCell className="max-w-[16rem] text-xs text-slate-700" data-testid="factor-source">
                        {f.sourceName ? (f.sourceUrl ? <a href={f.sourceUrl} target="_blank" rel="noreferrer" className="inline-flex items-start gap-1 text-primary-700 hover:underline">{f.sourceName}<ExternalLink className="mt-0.5 h-3 w-3 shrink-0" aria-hidden /></a> : f.sourceName)
                          : <Badge className="border-amber-200 bg-amber-50 text-amber-900">Source not recorded</Badge>}
                        {!f.sourced && <Badge className="ml-1 border-rose-200 bg-rose-50 text-rose-800">Not used: no source</Badge>}
                        <span className="mt-0.5 block text-[11px] text-slate-500">{f.citation ?? ""}</span>
                      </TableCell>
                      <TableCell className="text-xs text-slate-700" data-testid="factor-version">{f.sourceEdition ?? "—"}{f.sourceYear ? <span className="block text-[11px] text-slate-500">for {f.sourceYear}</span> : null}{f.sourcePublished ? <span className="block text-[11px] text-slate-500">published {fmtDate(f.sourcePublished)}</span> : null}</TableCell>
                      <TableCell className="max-w-[14rem] text-[11px] text-slate-600">{f.sourceRef ?? "—"}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              {d.withheld.length > 0 && (
                <div className="rounded-md border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700" data-testid="factors-withheld">
                  <p className="font-medium text-slate-800">Not in this version, so the figures that need them are not computed:</p>
                  <ul className="mt-1 list-disc pl-5">{d.withheld.map((w) => <li key={w.factorCode}><span className="font-mono">{w.factorCode}</span>: {w.why}</li>)}</ul>
                </div>
              )}
            </CardContent>
          </Card>
          {d.supersedesId && <p className="text-xs text-slate-500">Supersedes <Link href={`/factors?set=${d.supersedesId}`} className="text-primary-700 hover:underline">the previous version</Link>.</p>}
        </div>
      )}
    </DataState>
  );
}

function DiffTable({ rows, testid }: { rows: DiffRow[]; testid: string }) {
  if (rows.length === 0) return <p className="text-sm text-slate-500" data-testid={testid}>No reported figure changes.</p>;
  return (
    <div className="overflow-x-auto">
      <Table data-testid={testid}>
        <TableHeader><TableRow><TableHead>Result</TableHead><TableHead>FY</TableHead><TableHead className="text-right">Before</TableHead><TableHead className="text-right">After</TableHead><TableHead className="text-right">Change</TableHead></TableRow></TableHeader>
        <TableBody>
          {rows.map((x) => (
            <TableRow key={`${x.fy}-${x.resultCode}`}>
              <TableCell className="text-sm">{x.label}</TableCell><TableCell className="text-sm">{x.fy}</TableCell>
              <TableCell className="text-right tabular-nums text-sm">{fmtValue(x.before, x.unit)}</TableCell>
              <TableCell className="text-right tabular-nums text-sm">{fmtValue(x.after, x.unit)}</TableCell>
              <TableCell className="text-right tabular-nums text-sm">{x.deltaPct !== null ? fmtPct(x.deltaPct, 2) : "—"}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

function DraftDialog({ sets, onClose, onCreated }: { sets: FSetRow[]; onClose: () => void; onCreated: (id: string) => void }) {
  const bases = sets.filter((s) => s.status === "PUBLISHED");
  const [baseId, setBaseId] = useState((bases.find((s) => !s.effectiveTo) ?? bases[0])?.id ?? "");
  const base = useEsg<SetDetail>(baseId ? `/factors/sets/${baseId}` : null);
  const [name, setName] = useState("");
  const [eff, setEff] = useState(defaultEffectiveFrom());
  const [notes, setNotes] = useState("");
  type Row = { factorCode: string; value: string; citation: string; sourceName: string; sourceEdition: string; sourceRef: string; sourceUrl: string };
  const blank: Row = { factorCode: "", value: "", citation: "", sourceName: "", sourceEdition: "", sourceRef: "", sourceUrl: "" };
  const [changes, setChanges] = useState<Row[]>([blank]);
  const [err, setErr] = useState<string | null>(null);
  const act = useAction();
  const codes = useMemo(() => base.data?.factors ?? [], [base.data]);
  useEffect(() => {
    const b = bases.find((s) => s.id === baseId);
    if (b && !name) setName(`${b.code} — update effective ${fmtDate(eff)}`);
  }, [baseId]); // eslint-disable-line react-hooks/exhaustive-deps

  const upd = (i: number, k: keyof Row, v: string) => setChanges((c) => c.map((x, j) => (j === i ? { ...x, [k]: v } : x)));

  async function submit() {
    setErr(null);
    const rows = changes.filter((c) => c.factorCode);
    if (name.trim().length < 3) return setErr("Give the version a name.");
    if (!eff) return setErr("Choose the effective-from date.");
    if (rows.length === 0) return setErr("Change at least one factor.");
    if (rows.some((c) => c.value.trim() === "" || Number.isNaN(Number(c.value)))) return setErr("Every changed factor needs a numeric value.");
    if (rows.some((c) => !c.citation.trim() || !c.sourceName.trim() || !c.sourceEdition.trim())) return setErr("Every changed value needs its source: the publication, its edition and a citation a checker can follow.");
    const r = await act.run("draft", () => esgApi<{ id: string }>("/factors/sets", {
      method: "POST", json: { baseSetId: baseId, name: name.trim(), effectiveFrom: eff, notes: notes.trim() || null,
        changes: rows.map((c) => ({ factorCode: c.factorCode, value: Number(c.value), citation: c.citation.trim(), sourceName: c.sourceName.trim(),
          sourceEdition: c.sourceEdition.trim(), sourceRef: c.sourceRef.trim() || null, sourceUrl: c.sourceUrl.trim() || null })) },
    }));
    if (r) onCreated(r.id);
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto" data-testid="draft-dialog">
        <DialogHeader>
          <DialogTitle>Draft a new factor-set version</DialogTitle>
          <DialogDescription>Copies the base set and applies your changes, each with its source. You send it for approval; someone else publishes it.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5"><Label>Base set</Label>
              <Select aria-label="Base set" value={baseId} onValueChange={setBaseId} data-testid="draft-base">
                {bases.map((s) => <SelectItem key={s.id} value={s.id}>{s.code} v{s.version} · from {fmtDate(s.effectiveFrom)}</SelectItem>)}
              </Select></div>
            <div className="space-y-1.5"><Label htmlFor="draft-eff">Effective from</Label>
              <Input id="draft-eff" type="date" value={eff} onChange={(e) => setEff(e.target.value)} data-testid="draft-effective" /></div>
          </div>
          <div className="space-y-1.5"><Label htmlFor="draft-name">Name</Label><Input id="draft-name" value={name} onChange={(e) => setName(e.target.value)} data-testid="draft-name" /></div>
          <div className="space-y-2">
            <Label>Factor changes</Label>
            {base.loading && !base.data ? <LoadingState rows={1} /> : changes.map((c, i) => {
              const cur = codes.find((f) => f.factorCode === c.factorCode);
              return (
                <div key={i} className="grid gap-2 rounded-md border bg-slate-50 p-2 sm:grid-cols-12" data-testid={`draft-change-${i}`}>
                  <div className="sm:col-span-5">
                    <Select aria-label="Factor code" value={c.factorCode} onValueChange={(v) => upd(i, "factorCode", v)} data-testid={`draft-code-${i}`}>
                      <SelectItem value="" disabled>Choose a factor…</SelectItem>
                      {codes.map((f) => <SelectItem key={f.factorCode} value={f.factorCode}>{f.factorCode}</SelectItem>)}
                    </Select>
                    {cur && <p className="mt-1 text-[11px] text-slate-500">Now {cur.value} {cur.unit}</p>}
                  </div>
                  <Input className="sm:col-span-2" type="number" step="any" placeholder="New value" value={c.value} onChange={(e) => upd(i, "value", e.target.value)} aria-label="New value" data-testid={`draft-value-${i}`} />
                  <Input className="sm:col-span-4" placeholder="Citation" value={c.citation} onChange={(e) => upd(i, "citation", e.target.value)} aria-label="Citation" data-testid={`draft-citation-${i}`} />
                  <Button variant="ghost" size="icon" className="sm:col-span-1" aria-label="Remove change" onClick={() => setChanges((x) => x.filter((_, j) => j !== i))} disabled={changes.length === 1}><Trash2 className="h-4 w-4" /></Button>
                  <Input className="sm:col-span-5" placeholder="Publication, e.g. CEA CO2 Baseline Database" value={c.sourceName} onChange={(e) => upd(i, "sourceName", e.target.value)} aria-label="Source publication" data-testid={`draft-source-${i}`} />
                  <Input className="sm:col-span-3" placeholder="Edition, e.g. Version 22.0" value={c.sourceEdition} onChange={(e) => upd(i, "sourceEdition", e.target.value)} aria-label="Source edition" data-testid={`draft-edition-${i}`} />
                  <Input className="sm:col-span-4" placeholder="Table, row or page" value={c.sourceRef} onChange={(e) => upd(i, "sourceRef", e.target.value)} aria-label="Table, row or page" data-testid={`draft-ref-${i}`} />
                  <Input className="sm:col-span-12" placeholder="Link to the publication (optional)" value={c.sourceUrl} onChange={(e) => upd(i, "sourceUrl", e.target.value)} aria-label="Link to the publication" data-testid={`draft-url-${i}`} />
                </div>
              );
            })}
            <Button variant="outline" size="sm" onClick={() => setChanges((c) => [...c, blank])}><Plus className="h-3.5 w-3.5" /> Add a factor</Button>
          </div>
          <div className="space-y-1.5"><Label htmlFor="draft-notes">Notes (optional)</Label><Textarea id="draft-notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} /></div>
        </div>
        {err && <p className="text-sm text-rose-700" data-testid="draft-error">{err}</p>}
        <ActionError error={act.error} />
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={submit} disabled={!!act.busy || !baseId} data-testid="draft-submit">{act.busy ? <Spinner /> : <FilePlus2 className="h-4 w-4" />} Save draft</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
