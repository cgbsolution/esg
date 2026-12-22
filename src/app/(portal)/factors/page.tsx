"use client";

// F6 — versioned emission-factor sets for Scope 1 and 2. Draft a new version
// (ESG Admin), preview the recalculation diff, then a different person
// (Sustainability Lead) approves and publishes it. Publishing changes no final
// figure: affected years wait for a restatement run. Factor rows are never
// edited in place. WS3 adds the factor library tab (ff_scope3_v2).

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, Eye, FilePlus2, Plus, Trash2, UserX } from "lucide-react";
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
import { esgApi, useEsg } from "@/lib/esg/api";
import { count, fmtDate, fmtDateTime, fmtNum, fmtPct, fmtValue } from "@/lib/esg/format";
import { cn } from "@/lib/utils";
import { RefrigerantGwps, type SettingsResp } from "@/components/esg/scope3-v2";

type FSetRow = { id: string; code: string; version: number; name: string; source: string | null; status: string; effectiveFrom: string; effectiveTo: string | null; publishedBy: string | null; publishedById: string | null; publishedAt: string | null; supersedesId: string | null; notes: string | null; approvalReason?: string | null; factorCount: number | null; createdAt: string | null };
type Factor = { id: string; factorCode: string; activityMetricCode: string | null; scope: string; value: number; unit: string; citation: string | null; scope3Category: string | null; previousValue: number | null; changed: boolean };
type SetDetail = FSetRow & { factors: Factor[] };
type Preview = { setId: string; effectiveFrom: string; fys: string[]; diff: { fy: string; resultCode: string; label: string; unit: string; before: number | null; after: number | null; delta: number | null; deltaPct: number | null }[]; affectedDisclosures: string[] };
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
  if (!flag("ff_scope3_v2")) return <SetsView />;
  return (
    <div className="space-y-5">
      <PageHeader title="Factor library" description="Every emission factor with its source, version, validity and citation. A new or changed factor is drafted, previewed and approved by a second person; a change to a closed year waits for a restatement run."
        breadcrumbs={[{ label: "Factor library" }]} />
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

function SetsView({ embedded = false }: { embedded?: boolean }) {
  const { has } = useEsgMe();
  const sets = useEsg<FSetRow[]>("/factors/sets");
  const [sel, setSel] = useState("");
  const [draftOpen, setDraftOpen] = useState(false);
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get("set");
    if (q) setSel(q);
  }, []);
  const active = sel || sets.data?.find((s) => s.status === "DRAFT")?.id || sets.data?.find((s) => s.status === "PUBLISHED" && !s.effectiveTo)?.id || sets.data?.[0]?.id || "";

  return (
    <div className="space-y-5">
      {embedded ? (
        has("ESG.FACTOR_MANAGE") ? <div className="flex justify-end"><Button onClick={() => setDraftOpen(true)} data-testid="draft-new-version"><FilePlus2 className="h-4 w-4" /> Draft new version</Button></div> : null
      ) : (
        <PageHeader title="Factor library" description="Versioned emission-factor sets with effective windows and citations. A new version is drafted, previewed and approved by a second person before it is used."
          breadcrumbs={[{ label: "Factor library" }]}
          action={has("ESG.FACTOR_MANAGE") ? <Button onClick={() => setDraftOpen(true)} data-testid="draft-new-version"><FilePlus2 className="h-4 w-4" /> Draft new version</Button> : undefined} />
      )}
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
  const flags = useEsg<Flag[]>(published || st.data?.status === "PUBLISHED" ? "/flags" : null);
  const d = st.data;
  const ownDraft = !!d && d.status === "DRAFT" && (d.publishedById ? d.publishedById === me.user.id : d.publishedBy === me.user.name);
  const myFlags = (flags.data ?? []).filter((f) => f.refId === id && f.reason === "FACTOR_CHANGE");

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

  if (st.loading && !d) return <LoadingState rows={6} />;
  return (
    <DataState state={st} rows={6}>
      {(d) => (
        <div className="space-y-5">
          <Card>
            <CardHeader className="pb-2">
              <div className="flex flex-wrap items-center gap-2"><StatusBadge status={d.status} /><span className="text-xs text-slate-500">{d.source}</span></div>
              <CardTitle className="mt-1 text-base" data-testid="set-title">{d.code} v{d.version} — {d.name}</CardTitle>
              <CardDescription>Effective {fmtDate(d.effectiveFrom)} → {d.effectiveTo ? fmtDate(d.effectiveTo) : "open"} · {d.status === "DRAFT" ? `drafted by ${d.publishedBy}` : d.publishedAt ? `published ${fmtDateTime(d.publishedAt)} by ${d.publishedBy}` : ""}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {d.notes && <p className="text-sm text-slate-600">{d.notes}</p>}
              {d.approvalReason && <p className="text-sm text-slate-600" data-testid="set-reason"><span className="font-medium text-slate-800">Reason for this version:</span> {d.approvalReason}</p>}
              {d.status === "DRAFT" && has("ESG.FACTOR_APPROVE") && !ownDraft && (
                <div className="space-y-1.5">
                  <Label htmlFor="approve-reason">Reason for this version</Label>
                  <Textarea id="approve-reason" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} data-testid="approve-reason"
                    placeholder="For example: CEA CO2 Baseline Database version 22.0 published the FY 2025-26 grid factor." />
                  <p className="text-xs text-slate-500">Shown with every figure this version moves, and on the restatement.</p>
                </div>
              )}
              {d.status === "DRAFT" && (
                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" onClick={doPreview} disabled={!!act.busy} data-testid="preview-btn">{act.busy === "preview" ? <Spinner /> : <Eye className="h-4 w-4" />} {act.busy === "preview" ? "Recalculating preview…" : "Preview recalculation"}</Button>
                  {has("ESG.FACTOR_APPROVE") && (
                    <Button onClick={approve} disabled={!!act.busy || ownDraft || reason.trim().length < 10} data-testid="approve-set-btn">{act.busy === "approve" ? <Spinner /> : <CheckCircle2 className="h-4 w-4" />} {act.busy === "approve" ? "Publishing…" : "Approve & publish"}</Button>
                  )}
                  {has("ESG.FACTOR_MANAGE") && (
                    <Button variant="ghost" className="text-rose-700" onClick={discard} disabled={!!act.busy} data-testid="discard-draft-btn"><Trash2 className="h-4 w-4" /> Discard draft</Button>
                  )}
                </div>
              )}
              {ownDraft && <Alert variant="warning" data-testid="own-draft"><UserX /><AlertDescription>You drafted this version, so another person must approve and publish it.</AlertDescription></Alert>}
              <ActionError error={act.error} />
              {published && (
                <Alert variant="success" data-testid="set-published">
                  <CheckCircle2 />
                  <div><AlertTitle>Published{published.changed ? ` — ${count(published.changed, "figure")} will change` : ""}</AlertTitle>
                    <AlertDescription>
                      {published.restatementRequired
                        ? <>No final figure has changed yet. {published.fys.join(", ")} now wait for a restatement run; the flagged figures are listed below. <Link href="/calculations" className="font-medium underline" data-testid="go-restate">Run the restatement</Link>.</>
                        : "No reported figure changes, so no restatement is needed."}
                    </AlertDescription></div>
                </Alert>
              )}
            </CardContent>
          </Card>

          {preview && (
            <Card data-testid="preview-panel">
              <CardHeader className="pb-2"><CardTitle className="text-base">Recalculation preview</CardTitle><CardDescription>{preview.fys.join(", ")} — nothing is saved until the set is approved.</CardDescription></CardHeader>
              <CardContent className="space-y-3">
                {preview.diff.length === 0 ? <p className="text-sm text-slate-500">No reported figure changes.</p> : (
                  <div className="overflow-x-auto">
                    <Table data-testid="preview-diff">
                      <TableHeader><TableRow><TableHead>Result</TableHead><TableHead>FY</TableHead><TableHead className="text-right">Before</TableHead><TableHead className="text-right">After</TableHead><TableHead className="text-right">Change</TableHead></TableRow></TableHeader>
                      <TableBody>
                        {preview.diff.map((x) => (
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
                )}
                {preview.affectedDisclosures.length > 0 && (
                  <div data-testid="preview-disclosures"><p className="mb-1 text-sm font-medium text-slate-800">Affected disclosures</p>
                    <div className="flex flex-wrap gap-1.5">{preview.affectedDisclosures.map((x) => <Badge key={x} className="border-amber-200 bg-amber-50 text-amber-900">{x}</Badge>)}</div></div>
                )}
              </CardContent>
            </Card>
          )}

          {d.status !== "DRAFT" && myFlags.length > 0 && (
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
            <CardHeader className="pb-2"><CardTitle className="text-base">Factors</CardTitle><CardDescription>Changed values against the previous version are highlighted.</CardDescription></CardHeader>
            <CardContent className="overflow-x-auto">
              <Table data-testid="factors-table">
                <TableHeader><TableRow><TableHead>Code</TableHead><TableHead>Scope</TableHead><TableHead className="text-right">Value</TableHead><TableHead className="text-right">Previous</TableHead><TableHead>Citation</TableHead></TableRow></TableHeader>
                <TableBody>
                  {d.factors.map((f) => (
                    <TableRow key={f.id} className={cn(f.changed && "bg-amber-50")} data-testid={`factor-${f.factorCode}`} data-changed={f.changed ? "true" : "false"}>
                      <TableCell className="font-mono text-xs">{f.factorCode}</TableCell>
                      <TableCell className="text-xs text-slate-600">{f.scope}{f.scope3Category ? ` · ${f.scope3Category}` : ""}</TableCell>
                      <TableCell className={cn("text-right tabular-nums text-sm", f.changed && "font-semibold text-amber-900")}>{f.value} {f.unit}</TableCell>
                      <TableCell className="text-right tabular-nums text-xs text-slate-500">{f.previousValue ?? "—"}</TableCell>
                      <TableCell className="max-w-xs text-xs text-slate-600">{f.citation ?? "—"}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
          {d.supersedesId && <p className="text-xs text-slate-500">Supersedes <Link href={`/factors?set=${d.supersedesId}`} className="text-primary-700 hover:underline">the previous version</Link>.</p>}
        </div>
      )}
    </DataState>
  );
}

function DraftDialog({ sets, onClose, onCreated }: { sets: FSetRow[]; onClose: () => void; onCreated: (id: string) => void }) {
  const bases = sets.filter((s) => s.status === "PUBLISHED");
  const [baseId, setBaseId] = useState((bases.find((s) => !s.effectiveTo) ?? bases[0])?.id ?? "");
  const base = useEsg<SetDetail>(baseId ? `/factors/sets/${baseId}` : null);
  const [name, setName] = useState("");
  const [eff, setEff] = useState(defaultEffectiveFrom());
  const [notes, setNotes] = useState("");
  const [changes, setChanges] = useState<{ factorCode: string; value: string; citation: string }[]>([{ factorCode: "", value: "", citation: "" }]);
  const [err, setErr] = useState<string | null>(null);
  const act = useAction();
  const codes = useMemo(() => base.data?.factors ?? [], [base.data]);
  useEffect(() => {
    const b = bases.find((s) => s.id === baseId);
    if (b && !name) setName(`${b.code} — update effective ${fmtDate(eff)}`);
  }, [baseId]); // eslint-disable-line react-hooks/exhaustive-deps

  const upd = (i: number, k: "factorCode" | "value" | "citation", v: string) => setChanges((c) => c.map((x, j) => (j === i ? { ...x, [k]: v } : x)));

  async function submit() {
    setErr(null);
    const rows = changes.filter((c) => c.factorCode);
    if (name.trim().length < 3) return setErr("Give the version a name.");
    if (!eff) return setErr("Choose the effective-from date.");
    if (rows.length === 0) return setErr("Change at least one factor.");
    if (rows.some((c) => c.value.trim() === "" || Number.isNaN(Number(c.value)))) return setErr("Every changed factor needs a numeric value.");
    const r = await act.run("draft", () => esgApi<{ id: string }>("/factors/sets", {
      method: "POST", json: { baseSetId: baseId, name: name.trim(), effectiveFrom: eff, notes: notes.trim() || null,
        changes: rows.map((c) => ({ factorCode: c.factorCode, value: Number(c.value), citation: c.citation.trim() || null })) },
    }));
    if (r) onCreated(r.id);
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto" data-testid="draft-dialog">
        <DialogHeader>
          <DialogTitle>Draft a new factor-set version</DialogTitle>
          <DialogDescription>Copies the base set and applies your changes. It stays a draft until someone else approves it.</DialogDescription>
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
                </div>
              );
            })}
            <Button variant="outline" size="sm" onClick={() => setChanges((c) => [...c, { factorCode: "", value: "", citation: "" }])}><Plus className="h-3.5 w-3.5" /> Add a factor</Button>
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
