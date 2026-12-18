"use client";

// One factor in the library: its values (AR5 and AR6), what it applies to,
// validity, citation and licence, maker and checker, the impact preview, and
// the maker-checker actions. Approving a change to a closed year flags the
// figures; they change only with a restatement run.

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { Archive, CheckCircle2, Copy, Eye, Pencil, Send, Undo2, UserX } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { RequirePerm, useEsgMe } from "@/components/esg/esg-provider";
import { DataState, Spinner, StatusBadge } from "@/components/esg/ui";
import { ActionError, useAction } from "@/components/esg/core";
import { FactorForm, factorValue, useFL, type LibFactor, type LibMeta } from "@/components/esg/factor-library";
import { ImpactView, type Impact } from "@/components/esg/scope3";
import { esgApi, useEsg } from "@/lib/esg/api";
import { fmtDate, fmtDateTime, groupTrim } from "@/lib/esg/format";

type Detail = LibFactor & {
  versions: { id: string; version: number; status: string; validFrom: string; validTo: string | null; co2ePerUnit: number | null; gases: Record<string, number>; sourceVersion: string | null; maker: string | null; checker: string | null; decidedAt: string | null }[];
  trail: { action: string; actor: string | null; at: string; detail: Record<string, unknown> | null }[];
  canEdit: boolean; canSubmit: boolean; canDecide: boolean; canRetire: boolean; canNewVersion: boolean;
};

const ACTION_LABEL: Record<string, string> = {
  FACTOR_CREATE: "Drafted", FACTOR_UPDATE: "Edited", FACTOR_SUBMIT: "Sent for approval", FACTOR_APPROVE: "Approved",
  FACTOR_RETURN: "Returned", FACTOR_RETIRE: "Retired", FACTOR_IMPORT: "Imported from CSV", FACTOR_SEED: "Loaded at setup",
};

export default function FactorDetailPage() {
  return (
    <RequirePerm perm="ESG.READ">
      <FactorDetail />
    </RequirePerm>
  );
}

function FactorDetail() {
  const { id } = useParams<{ id: string }>();
  const t = useFL();
  const { flag } = useEsgMe();
  const st = useEsg<Detail>(flag("ff_scope3_v2") ? `/factors/library/${id}` : null);
  const meta = useEsg<LibMeta>(flag("ff_scope3_v2") ? "/factors/library/meta" : null);
  const act = useAction();
  const [impact, setImpact] = useState<Impact | null>(null);
  const [form, setForm] = useState<"edit" | "version" | null>(null);
  const [decide, setDecide] = useState<"approve" | "return" | "retire" | null>(null);
  const [note, setNote] = useState("");
  const [done, setDone] = useState<{ title: string; flagged?: number } | null>(null);

  if (!flag("ff_scope3_v2")) return <Alert variant="muted"><AlertDescription>The factor library is not switched on for this company.</AlertDescription></Alert>;

  async function loadImpact() {
    const r = await act.run("impact", () => esgApi<Impact>(`/factors/library/${id}/impact`));
    if (r) setImpact(r);
  }
  async function submit() {
    const r = await act.run("submit", () => esgApi<LibFactor>(`/factors/library/${id}/submit`, { method: "POST" }));
    if (r) { setDone({ title: "Sent for approval. Someone else with factor approval rights decides." }); setImpact(r.impact); st.reload(); }
  }
  async function decideNow() {
    const k = decide!;
    const r = await act.run(k, () => esgApi<LibFactor & { restatementRequired?: boolean; flagged?: number }>(`/factors/library/${id}/${k}`, { method: "POST", json: { note: note.trim() || null } }));
    if (r) {
      setDecide(null); setNote("");
      setDone({ title: k === "approve" ? "Approved and published." : k === "return" ? "Returned to the maker." : "Retired.", flagged: r.flagged });
      st.reload();
    }
  }

  return (
    <DataState state={st} rows={8}>
      {(f) => {
        const imp = impact ?? f.impact;
        return (
          <div className="space-y-5">
            <PageHeader title={<span data-testid="factor-title">{f.code} v{f.version}</span>} description={f.name}
              breadcrumbs={[{ label: "Factor library", href: "/factors" }, { label: `${f.code} v${f.version}` }]}
              action={<StatusBadge status={f.status} />} />

            {f.needsSourceCheck && (
              <Alert variant="warning" data-testid="needs-check">
                <AlertTitle>Needs a source check</AlertTitle>
                <AlertDescription>This row has no checked value yet and is never used in a calculation. Enter the value from the source, replace the “To confirm” citation with the document, table and row, then send it for approval.</AlertDescription>
              </Alert>
            )}
            {f.status === "RETURNED" && f.decisionNote && <Alert variant="warning" data-testid="returned-note"><AlertTitle>Returned by {f.checker ?? "the checker"}</AlertTitle><AlertDescription>{f.decisionNote}</AlertDescription></Alert>}
            {done && (
              <Alert variant="success" data-testid="factor-done">
                <CheckCircle2 />
                <div><AlertTitle>{done.title}</AlertTitle>
                  {done.flagged ? <AlertDescription>{done.flagged} figures in closed years now wait for a restatement run. <Link href="/calculations" className="font-medium underline" data-testid="go-restate">Run the restatement</Link>.</AlertDescription> : null}
                </div>
              </Alert>
            )}
            <ActionError error={act.error} />

            <div className="flex flex-wrap gap-2">
              {f.canEdit && meta.data && <Button variant="outline" onClick={() => setForm("edit")} data-testid="factor-edit"><Pencil className="h-4 w-4" /> Edit</Button>}
              {f.status !== "NEEDS_SOURCE_CHECK" && <Button variant="outline" onClick={loadImpact} disabled={!!act.busy} data-testid="factor-impact">{act.busy === "impact" ? <Spinner /> : <Eye className="h-4 w-4" />} {f.status === "APPROVED" ? "Preview retiring it" : "Preview impact"}</Button>}
              {f.canSubmit && <Button onClick={submit} disabled={!!act.busy} data-testid="factor-submit">{act.busy === "submit" ? <Spinner /> : <Send className="h-4 w-4" />} Send for approval</Button>}
              {f.canDecide && (
                <>
                  <Button onClick={() => setDecide("approve")} disabled={!!act.busy} data-testid="factor-approve"><CheckCircle2 className="h-4 w-4" /> Approve</Button>
                  <Button variant="outline" onClick={() => setDecide("return")} disabled={!!act.busy} data-testid="factor-return"><Undo2 className="h-4 w-4" /> Return</Button>
                </>
              )}
              {f.canRetire && <Button variant="ghost" className="text-rose-700" onClick={() => setDecide("retire")} disabled={!!act.busy} data-testid="factor-retire"><Archive className="h-4 w-4" /> Retire</Button>}
              {f.canNewVersion && meta.data && <Button variant="outline" onClick={() => setForm("version")} data-testid="factor-new-version"><Copy className="h-4 w-4" /> New version</Button>}
            </div>
            {f.status === "SUBMITTED" && !f.canDecide && f.makerId && <Alert variant="muted" data-testid="own-factor"><UserX /><AlertDescription>Waiting for approval. The person who drafted it cannot approve it.</AlertDescription></Alert>}

            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              <Card className="min-w-0">
                <CardHeader className="pb-2"><CardTitle className="text-base">Value</CardTitle><CardDescription>{f.kind === "ALLOCATION" ? "A share of the supplier facility's reported total." : `kg CO2e per ${f.activityUnit}.`}</CardDescription></CardHeader>
                <CardContent className="space-y-3 text-sm">
                  <p className="text-xl font-semibold tabular-nums text-slate-900" data-testid="factor-value">{factorValue(f, t)}</p>
                  {f.kind === "PER_UNIT" && Object.keys(f.gases).length > 0 && (
                    <>
                      <Table data-testid="factor-gases">
                        <TableHeader><TableRow><TableHead>Gas</TableHead><TableHead className="text-right">kg per {f.activityUnit}</TableHead></TableRow></TableHeader>
                        <TableBody>{Object.entries(f.gases).map(([g, v]) => <TableRow key={g}><TableCell>{g}</TableCell><TableCell className="text-right tabular-nums">{groupTrim(v, 8)}</TableCell></TableRow>)}</TableBody>
                      </Table>
                      <div className="grid grid-cols-2 gap-2">
                        <div className="rounded-md border p-2"><p className="text-xs text-slate-500">CO2e with AR5 GWPs</p><p className="tabular-nums" data-testid="co2e-ar5">{f.co2eAr5 !== null ? groupTrim(f.co2eAr5, 6) : "—"}</p></div>
                        <div className="rounded-md border p-2"><p className="text-xs text-slate-500">CO2e with AR6 GWPs</p><p className="tabular-nums" data-testid="co2e-ar6">{f.co2eAr6 !== null ? groupTrim(f.co2eAr6, 6) : "—"}</p></div>
                      </div>
                      {f.gwpNote && <p className="text-xs text-amber-800">{f.gwpNote}</p>}
                    </>
                  )}
                  {f.level === "SUPPLIER" && <p className="text-xs text-slate-600">{f.verified ? "Checked by a third party." : "Not checked by a third party: it scores lower on reliability."}</p>}
                </CardContent>
              </Card>
              <Card className="min-w-0">
                <CardHeader className="pb-2"><CardTitle className="text-base">Applies to</CardTitle></CardHeader>
                <CardContent>
                  <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
                    <dt className="text-slate-500">Activity</dt><dd>{f.activityType === "*" ? "Every activity of this supplier" : f.activityLabel ?? f.activityType} ({f.activityUnit})</dd>
                    <dt className="text-slate-500">Scope</dt><dd>Scope {f.scope[1]}{f.scope3Category ? ` · Cat ${f.scope3Category} ${f.scope3CategoryName}` : f.scope === "S3" ? " · any category" : ""}</dd>
                    <dt className="text-slate-500">Level</dt><dd>{f.levelLabel}{f.partnerName ? ` · ${f.partnerName} (${f.partnerCode})` : ""}{f.siteName ? ` · ${f.siteName}` : ""}</dd>
                    <dt className="text-slate-500">Region</dt><dd>{f.region}</dd>
                    <dt className="text-slate-500">Valid</dt><dd data-testid="factor-validity">{fmtDate(f.validFrom)} → {f.validTo ? fmtDate(f.validTo) : "open"}</dd>
                    <dt className="text-slate-500">Source</dt><dd>{f.sourceLabel}{f.sourceVersion ? ` · ${f.sourceVersion}` : ""}{f.publishedDate ? ` · published ${fmtDate(f.publishedDate)}` : ""}</dd>
                    <dt className="text-slate-500">Citation</dt><dd className="break-words" data-testid="factor-citation">{f.citation}{f.citationUrl && <> · <a href={f.citationUrl} target="_blank" rel="noreferrer" className="text-primary-700 underline">source</a></>}</dd>
                    {f.licenceNote && <><dt className="text-slate-500">Licence</dt><dd>{f.licenceNote}</dd></>}
                    <dt className="text-slate-500">Maker</dt><dd>{f.maker ?? "—"}{f.submittedAt ? ` · sent ${fmtDateTime(f.submittedAt)}` : ""}</dd>
                    <dt className="text-slate-500">Checker</dt><dd>{f.checker ?? "—"}{f.decidedAt ? ` · ${fmtDateTime(f.decidedAt)}` : ""}</dd>
                  </dl>
                </CardContent>
              </Card>
            </div>

            {imp && (
              <Card data-testid="factor-impact-card">
                <CardHeader className="pb-2"><CardTitle className="text-base">Impact</CardTitle><CardDescription>{impact ? "Worked out now, against the current data." : "Worked out when it was last sent or decided."} Nothing changes in a final run until a restatement run is made.</CardDescription></CardHeader>
                <CardContent><ImpactView impact={imp} /></CardContent>
              </Card>
            )}

            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              <Card className="min-w-0">
                <CardHeader className="pb-2"><CardTitle className="text-base">Versions</CardTitle></CardHeader>
                <CardContent>
                  <Table data-testid="factor-versions">
                    <TableHeader><TableRow><TableHead>Version</TableHead><TableHead>Valid</TableHead><TableHead className="text-right">kg CO2e</TableHead><TableHead>Status</TableHead></TableRow></TableHeader>
                    <TableBody>
                      {f.versions.map((v) => (
                        <TableRow key={v.id} className={v.id === f.id ? "bg-slate-50" : undefined}>
                          <TableCell><Link href={`/factors/library/${v.id}`} className="text-primary-700 hover:underline">v{v.version}</Link>{v.sourceVersion ? <span className="text-xs text-slate-500"> · {v.sourceVersion}</span> : null}</TableCell>
                          <TableCell className="whitespace-nowrap text-xs">{fmtDate(v.validFrom)} → {v.validTo ? fmtDate(v.validTo) : "open"}</TableCell>
                          <TableCell className="text-right tabular-nums text-sm">{v.co2ePerUnit !== null ? groupTrim(v.co2ePerUnit, 6) : Object.keys(v.gases).length ? "by gas" : "—"}</TableCell>
                          <TableCell><StatusBadge status={v.status} /></TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
              <Card className="min-w-0">
                <CardHeader className="pb-2"><CardTitle className="text-base">Trail</CardTitle><CardDescription>Every change, from the audit log.</CardDescription></CardHeader>
                <CardContent>
                  {f.trail.length === 0 ? <p className="text-sm text-slate-500">No change recorded yet.</p> : (
                    <ol className="space-y-2 text-sm" data-testid="factor-trail">
                      {f.trail.map((a, i) => (
                        <li key={i} className="border-l-2 border-slate-200 pl-3">
                          <span className="font-medium text-slate-900">{ACTION_LABEL[a.action] ?? a.action}</span> <span className="text-slate-600">by {a.actor ?? "system"}</span>
                          <span className="block text-xs text-slate-500">{fmtDateTime(a.at)}{typeof a.detail?.version === "number" ? ` · v${a.detail.version}` : ""}{typeof a.detail?.impact === "string" ? ` · ${a.detail.impact}` : ""}</span>
                        </li>
                      ))}
                    </ol>
                  )}
                </CardContent>
              </Card>
            </div>

            {form && meta.data && (
              <FactorForm meta={meta.data} factor={f} mode={form} onClose={() => setForm(null)}
                onSaved={(n) => { setForm(null); if (n.id !== f.id) window.location.assign(`/factors/library/${n.id}`); else { setImpact(null); st.reload(); } }} />
            )}
            {decide && (
              <Dialog open onOpenChange={(o) => !o && setDecide(null)}>
                <DialogContent data-testid="decide-dialog">
                  <DialogHeader>
                    <DialogTitle>{decide === "approve" ? `Approve ${f.code} v${f.version}` : decide === "return" ? "Return to the maker" : `Retire ${f.code} v${f.version}`}</DialogTitle>
                    <DialogDescription>
                      {decide === "approve" ? "It becomes the factor the engine selects. Figures in closed years that change wait for a restatement run." : decide === "return" ? "Say what has to change." : "It stops being selected. Figures in closed years that change wait for a restatement run."}
                    </DialogDescription>
                  </DialogHeader>
                  {imp && decide !== "return" && <ImpactView impact={imp} limit={6} testId="decide-impact" />}
                  <div className="space-y-1.5"><Label htmlFor="decide-note">{decide === "approve" ? "Note (optional)" : "Reason"}</Label><Textarea id="decide-note" rows={3} value={note} onChange={(e) => setNote(e.target.value)} data-testid="decide-note" /></div>
                  <ActionError error={act.error} />
                  <DialogFooter className="gap-2">
                    <Button variant="outline" onClick={() => setDecide(null)}>Cancel</Button>
                    <Button onClick={decideNow} disabled={!!act.busy || (decide !== "approve" && !note.trim())} data-testid="decide-confirm">{act.busy ? <Spinner /> : null} {decide === "approve" ? "Approve" : decide === "return" ? "Return" : "Retire"}</Button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            )}
          </div>
        );
      }}
    </DataState>
  );
}
