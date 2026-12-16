"use client";

// WS6 — the policy register (policy, owner, board approval, reviews, document)
// and the BRSR Section B policy and management process matrix built from it.

import { useState } from "react";
import { Archive, FileText, Pencil, Plus, Upload } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectItem } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast";
import { RequirePerm } from "@/components/esg/esg-provider";
import { ActionError, evidenceUrl, useAction } from "@/components/esg/core";
import { DataState, Spinner } from "@/components/esg/ui";
import { PolicyMatrixTable, type PolicyMatrix } from "@/components/esg/social";
import { esgApi, esgUpload, useEsg } from "@/lib/esg/api";
import { fmtDate } from "@/lib/esg/format";
import { usePeriod } from "@/lib/esg/period";

type Policy = {
  id: string; name: string; principles: string[]; ownerId: string | null; owner: string | null; ownerFunction: string | null;
  boardApprovedOn: string | null; lastReviewedOn: string | null; nextReviewOn: string | null; reviewedBy: string | null; reviewFrequency: string | null;
  evidenceId: string | null; document: { id: string; name: string } | null; webLink: string | null; translatedToProcedures: boolean;
  extendsToValueChain: boolean; standards: string | null; independentAssessment: boolean; assessor: string | null;
  status: string; version: number; reviewOverdue: boolean;
};
type Register = { policies: Policy[]; principles: string[]; reviewers: string[]; frequencies: string[]; canEdit: boolean; people: { id: string; name: string }[] };

const REVIEWER: Record<string, string> = { DIRECTOR: "Director", BOARD_COMMITTEE: "Committee of the Board", OTHER_COMMITTEE: "Any other committee" };
const FREQUENCY: Record<string, string> = { ANNUALLY: "Annually", HALF_YEARLY: "Half yearly", QUARTERLY: "Quarterly", OTHER: "Any other" };
const PRINCIPLE_TITLE: Record<string, string> = {
  P1: "Ethics, transparency and accountability", P2: "Sustainable and safe goods", P3: "Employee well-being", P4: "Stakeholder engagement",
  P5: "Human rights", P6: "Environment", P7: "Public and regulatory policy", P8: "Inclusive growth", P9: "Consumer engagement",
};

type Draft = Omit<Policy, "id" | "owner" | "document" | "status" | "version" | "reviewOverdue"> & { reason: string };
const EMPTY: Draft = {
  name: "", principles: [], ownerId: null, ownerFunction: null, boardApprovedOn: null, lastReviewedOn: null, nextReviewOn: null, reviewedBy: null,
  reviewFrequency: null, evidenceId: null, webLink: null, translatedToProcedures: false, extendsToValueChain: false, standards: null,
  independentAssessment: false, assessor: null, reason: "",
};

export default function GovernancePage() {
  return (
    <RequirePerm perm="ESG.READ">
      <Governance />
    </RequirePerm>
  );
}

function Governance() {
  const { fy } = usePeriod();
  const [retired, setRetired] = useState(false);
  const reg = useEsg<Register>(`/social/policies${retired ? "?include_retired=true" : ""}`);
  const matrix = useEsg<PolicyMatrix>(fy ? `/social/policy-matrix?fy=${encodeURIComponent(fy)}` : null);
  const [tab, setTab] = useState("register");
  const [editing, setEditing] = useState<{ id: string | null; draft: Draft; docName: string | null } | null>(null);
  const [retiring, setRetiring] = useState<Policy | null>(null);
  const reload = () => { reg.reload(); matrix.reload(); };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Policy register"
        description="The company's policies under the nine NGRBC principles: owner, board approval, reviews and the document. BRSR Section B is built from this register."
        breadcrumbs={[{ label: "Policy register" }]}
        action={reg.data?.canEdit && (
          <Button onClick={() => setEditing({ id: null, draft: EMPTY, docName: null })} data-testid="policy-add"><Plus className="h-4 w-4" /> Add policy</Button>
        )}
      />
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="register" data-testid="tab-register">Register</TabsTrigger>
          <TabsTrigger value="matrix" data-testid="tab-matrix">BRSR Section B</TabsTrigger>
        </TabsList>
        <TabsContent value="register" className="mt-4">
          <DataState state={reg} rows={6}>
            {(d) => (
              <Card>
                <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 space-y-0 pb-3">
                  <CardDescription>{d.policies.length} {retired ? "policies, retired included" : "policies in force"}</CardDescription>
                  <label className="flex items-center gap-2 text-sm text-slate-600">
                    <Switch checked={retired} onCheckedChange={setRetired} aria-label="Show retired policies" data-testid="show-retired" /> Show retired
                  </label>
                </CardHeader>
                <CardContent>
                  <div className="overflow-x-auto">
                    <Table data-testid="policy-table">
                      <TableHeader>
                        <TableRow>
                          <TableHead className="min-w-[14rem]">Policy</TableHead>
                          <TableHead>Principles</TableHead>
                          <TableHead>Owner</TableHead>
                          <TableHead>Board approval</TableHead>
                          <TableHead>Review</TableHead>
                          <TableHead>Document</TableHead>
                          {d.canEdit && <TableHead className="w-24" />}
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {d.policies.map((p) => (
                          <TableRow key={p.id} data-testid={`policy-${p.id}`} data-status={p.status}>
                            <TableCell>
                              <span className="font-medium text-slate-900">{p.name}</span>
                              <span className="ml-2 text-xs text-slate-500">v{p.version}</span>
                              {p.status !== "ACTIVE" && <Badge className="ml-2 border-slate-200 bg-slate-100 text-slate-600">Retired</Badge>}
                              {p.standards && <p className="mt-0.5 text-xs text-slate-500">{p.standards}</p>}
                            </TableCell>
                            <TableCell>
                              <div className="flex flex-wrap gap-1">
                                {p.principles.map((x) => <Badge key={x} title={PRINCIPLE_TITLE[x]} className="border-slate-200 bg-white text-slate-700">{x}</Badge>)}
                              </div>
                            </TableCell>
                            <TableCell className="text-sm text-slate-700">{p.owner ?? p.ownerFunction ?? "—"}{p.owner && p.ownerFunction && <span className="block text-xs text-slate-500">{p.ownerFunction}</span>}</TableCell>
                            <TableCell className="whitespace-nowrap text-sm">{p.boardApprovedOn ? fmtDate(p.boardApprovedOn) : <span className="text-slate-500">Not approved</span>}</TableCell>
                            <TableCell className="whitespace-nowrap text-sm">
                              {p.reviewedBy ? REVIEWER[p.reviewedBy] : "—"}{p.reviewFrequency && <span className="text-slate-500"> · {FREQUENCY[p.reviewFrequency]}</span>}
                              {p.nextReviewOn && (
                                <span className={p.reviewOverdue ? "block text-xs font-medium text-amber-800" : "block text-xs text-slate-500"} data-testid={p.reviewOverdue ? "review-overdue" : undefined}>
                                  {p.reviewOverdue ? "Review overdue since" : "Next review"} {fmtDate(p.nextReviewOn)}
                                </span>
                              )}
                            </TableCell>
                            <TableCell className="text-sm">
                              {p.document ? (
                                <a href={evidenceUrl(p.document.id)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary-700 hover:underline">
                                  <FileText className="h-3.5 w-3.5" /> {p.document.name}
                                </a>
                              ) : p.webLink ? (
                                <a href={p.webLink} target="_blank" rel="noreferrer" className="break-all text-primary-700 hover:underline">{p.webLink.replace(/^https?:\/\//, "")}</a>
                              ) : <span className="text-slate-500">—</span>}
                            </TableCell>
                            {d.canEdit && (
                              <TableCell>
                                {p.status === "ACTIVE" && (
                                  <div className="flex gap-1">
                                    <Button variant="ghost" size="sm" aria-label={`Edit ${p.name}`} data-testid="policy-edit"
                                      onClick={() => setEditing({ id: p.id, docName: p.document?.name ?? null, draft: toDraft(p) })}><Pencil className="h-4 w-4" /></Button>
                                    <Button variant="ghost" size="sm" aria-label={`Retire ${p.name}`} data-testid="policy-retire" onClick={() => setRetiring(p)}><Archive className="h-4 w-4" /></Button>
                                  </div>
                                )}
                              </TableCell>
                            )}
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </CardContent>
              </Card>
            )}
          </DataState>
        </TabsContent>
        <TabsContent value="matrix" className="mt-4">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Policy and management processes — {fy}</CardTitle>
              <CardDescription>BRSR Section B as it will be filed: each answer comes from the policies in force at the end of the year.</CardDescription>
            </CardHeader>
            <CardContent>
              <DataState state={matrix} rows={6}>{(m) => <PolicyMatrixTable m={m} />}</DataState>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {editing && reg.data && (
        <PolicyDialog reg={reg.data} start={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reload(); }} />
      )}
      {retiring && <RetireDialog p={retiring} onClose={() => setRetiring(null)} onDone={() => { setRetiring(null); reload(); }} />}
    </div>
  );
}

function toDraft(p: Policy): Draft {
  const { id: _i, owner: _o, document: _d, status: _s, version: _v, reviewOverdue: _r, ...rest } = p;
  return { ...rest, reason: "" };
}

function PolicyDialog({ reg, start, onClose, onSaved }: {
  reg: Register; start: { id: string | null; draft: Draft; docName: string | null }; onClose: () => void; onSaved: () => void;
}) {
  const { toast } = useToast();
  const act = useAction();
  const [d, setD] = useState<Draft>(start.draft);
  const [docName, setDocName] = useState(start.docName);
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((x) => ({ ...x, [k]: v }));
  const text = (v: string) => (v.trim() ? v : null);
  const ok = d.name.trim().length >= 3 && d.principles.length > 0 && (!d.independentAssessment || !!d.assessor?.trim());

  async function upload(f: File) {
    const r = await act.run("upload", () => esgUpload<{ id: string; name: string }>("/social/policies/document", f));
    if (r) {
      set("evidenceId", r.id);
      setDocName(r.name);
    }
  }
  async function save() {
    const body = { ...d, reason: text(d.reason) };
    const r = await act.run("save", () => start.id
      ? esgApi(`/social/policies/${start.id}`, { method: "PUT", json: body })
      : esgApi("/social/policies", { method: "POST", json: body }));
    if (r) {
      toast({ title: start.id ? "Policy updated" : "Policy added", variant: "success" });
      onSaved();
    }
  }

  return (
    <Dialog open onOpenChange={(v) => { if (!v) onClose(); }}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl" data-testid="policy-dialog">
        <DialogHeader>
          <DialogTitle>{start.id ? "Edit policy" : "Add a policy"}</DialogTitle>
          <DialogDescription>Every change is kept in the audit log with the reason you give.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="pol-name">Policy</Label>
            <Input id="pol-name" value={d.name} onChange={(e) => set("name", e.target.value)} data-testid="pol-name" />
          </div>
          <fieldset className="space-y-1.5 sm:col-span-2">
            <legend className="text-sm font-medium text-slate-700">Principles it covers</legend>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
              {reg.principles.map((x) => (
                <label key={x} className="flex items-center gap-2 text-sm" title={PRINCIPLE_TITLE[x]}>
                  <Checkbox checked={d.principles.includes(x)} data-testid={`pol-${x}`}
                    onCheckedChange={(c) => set("principles", c === true ? [...d.principles, x] : d.principles.filter((y) => y !== x))} /> {x}
                </label>
              ))}
            </div>
          </fieldset>
          <div className="space-y-1.5">
            <Label htmlFor="pol-owner">Owner</Label>
            <Select id="pol-owner" value={d.ownerId ?? ""} onValueChange={(v) => set("ownerId", v || null)} placeholder="A person">
              {reg.people.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pol-fn">Owning function</Label>
            <Input id="pol-fn" value={d.ownerFunction ?? ""} onChange={(e) => set("ownerFunction", text(e.target.value))} placeholder="e.g. Human Resources" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pol-board">Approved by the Board on</Label>
            <Input id="pol-board" type="date" value={d.boardApprovedOn ?? ""} onChange={(e) => set("boardApprovedOn", text(e.target.value))} data-testid="pol-board" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pol-by">Reviewed by</Label>
            <Select id="pol-by" value={d.reviewedBy ?? ""} onValueChange={(v) => set("reviewedBy", v || null)} placeholder="—">
              {reg.reviewers.map((r) => <SelectItem key={r} value={r}>{REVIEWER[r] ?? r}</SelectItem>)}
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pol-last">Last reviewed on</Label>
            <Input id="pol-last" type="date" value={d.lastReviewedOn ?? ""} onChange={(e) => set("lastReviewedOn", text(e.target.value))} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pol-next">Next review on</Label>
            <Input id="pol-next" type="date" value={d.nextReviewOn ?? ""} onChange={(e) => set("nextReviewOn", text(e.target.value))} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pol-freq">Review frequency</Label>
            <Select id="pol-freq" value={d.reviewFrequency ?? ""} onValueChange={(v) => set("reviewFrequency", v || null)} placeholder="—">
              {reg.frequencies.map((r) => <SelectItem key={r} value={r}>{FREQUENCY[r] ?? r}</SelectItem>)}
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pol-link">Web link</Label>
            <Input id="pol-link" value={d.webLink ?? ""} onChange={(e) => set("webLink", text(e.target.value))} placeholder="https://" />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="pol-doc">Policy document (PDF)</Label>
            <div className="flex flex-wrap items-center gap-2">
              <Input id="pol-doc" type="file" accept="application/pdf" className="max-w-xs" data-testid="pol-doc"
                onChange={(e) => { const f = e.target.files?.[0]; if (f) void upload(f); }} />
              {act.busy === "upload" ? <Spinner /> : docName && <span className="inline-flex items-center gap-1 text-sm text-slate-700"><Upload className="h-3.5 w-3.5" /> {docName}</span>}
            </div>
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="pol-std">National and international codes, certifications or standards adopted</Label>
            <Textarea id="pol-std" rows={2} value={d.standards ?? ""} onChange={(e) => set("standards", text(e.target.value))} />
          </div>
          <label className="flex items-center gap-2 text-sm"><Switch checked={d.translatedToProcedures} onCheckedChange={(v) => set("translatedToProcedures", v)} /> Translated into procedures</label>
          <label className="flex items-center gap-2 text-sm"><Switch checked={d.extendsToValueChain} onCheckedChange={(v) => set("extendsToValueChain", v)} /> Extends to value-chain partners</label>
          <label className="flex items-center gap-2 text-sm"><Switch checked={d.independentAssessment} onCheckedChange={(v) => set("independentAssessment", v)} /> Independently assessed</label>
          {d.independentAssessment && (
            <div className="space-y-1.5">
              <Label htmlFor="pol-assessor">Assessing agency</Label>
              <Input id="pol-assessor" value={d.assessor ?? ""} onChange={(e) => set("assessor", text(e.target.value))} />
            </div>
          )}
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="pol-reason">Reason for the change</Label>
            <Input id="pol-reason" value={d.reason} onChange={(e) => set("reason", e.target.value)} placeholder="e.g. Approved at the board meeting" data-testid="pol-reason" />
          </div>
        </div>
        <ActionError error={act.error} />
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={save} disabled={!ok || !!act.busy} data-testid="pol-save">{act.busy === "save" && <Spinner />} {start.id ? "Save changes" : "Add policy"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function RetireDialog({ p, onClose, onDone }: { p: Policy; onClose: () => void; onDone: () => void }) {
  const act = useAction();
  const [reason, setReason] = useState("");
  async function retire() {
    const r = await act.run("retire", () => esgApi(`/social/policies/${p.id}/retire`, { method: "POST", json: { reason } }));
    if (r) onDone();
  }
  return (
    <Dialog open onOpenChange={(v) => { if (!v) onClose(); }}>
      <DialogContent data-testid="retire-dialog">
        <DialogHeader>
          <DialogTitle>Retire “{p.name}”</DialogTitle>
          <DialogDescription>A retired policy is kept as it was and no longer answers BRSR Section B.</DialogDescription>
        </DialogHeader>
        <div className="space-y-1.5">
          <Label htmlFor="retire-reason">Why it is retired</Label>
          <Textarea id="retire-reason" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} data-testid="retire-reason" />
        </div>
        <ActionError error={act.error} />
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={retire} disabled={reason.trim().length < 5 || !!act.busy} data-testid="retire-confirm">{act.busy === "retire" && <Spinner />} Retire</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
