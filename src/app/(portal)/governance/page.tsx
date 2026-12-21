"use client";

// WS6 — the policy register (policy, owner, board approval, reviews, document),
// the BRSR Section B answers kept beside it for each year (questions 5 to 9 and 12)
// and the Section B matrix built from both.

import { useEffect, useState } from "react";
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
import { EntryHistory } from "@/components/esg/history";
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

// Section B answers kept for each financial year (questions 5, 6 and 12 per principle; 7, 8 and 9 for the company)
type PrincipleAnswer = {
  id: string | null; principle: string; title: string; covered: boolean; policies: string[]; commitments: string | null; performance: string | null;
  notCoveredReasons: string[]; notCoveredOther: string | null; version: number; updatedAt: string | null; updatedBy: string | null;
  suggested: { commitments: string | null; performance: string | null };
};
type GovernanceAnswer = {
  id: string | null; directorStatement: string | null; authorityName: string | null; authorityDesignation: string | null; authorityDin: string | null;
  hasCommittee: boolean | null; committeeDetails: string | null; version: number; updatedAt: string | null; updatedBy: string | null;
};
type Answers = { fy: string; principles: PrincipleAnswer[]; governance: GovernanceAnswer; reasons: { code: string; label: string }[]; canEdit: boolean };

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
  const answers = useEsg<Answers>(fy ? `/social/policy-answers?fy=${encodeURIComponent(fy)}` : null);
  const [tab, setTab] = useState("register");
  const [editing, setEditing] = useState<{ id: string | null; draft: Draft; docName: string | null } | null>(null);
  const [retiring, setRetiring] = useState<Policy | null>(null);
  const [answering, setAnswering] = useState<PrincipleAnswer | null>(null);
  const [governing, setGoverning] = useState(false);
  const reload = () => { reg.reload(); matrix.reload(); answers.reload(); };
  useEffect(() => {
    if (window.location.hash === "#answers") setTab("answers");
  }, []);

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
          <TabsTrigger value="answers" data-testid="tab-answers">Section B answers</TabsTrigger>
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
        <TabsContent value="answers" className="mt-4">
          <DataState state={answers} rows={6}>
            {(a) => <AnswersPanel a={a} onPrinciple={setAnswering} onGovernance={() => setGoverning(true)} />}
          </DataState>
        </TabsContent>
        <TabsContent value="matrix" className="mt-4">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Policy and management processes — {fy}</CardTitle>
              <CardDescription>BRSR Section B as it will be filed: questions 1 to 4, 10 and 11 come from the policies in force at the end of the year, the rest from the Section B answers.</CardDescription>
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
      {answering && answers.data && (
        <PrincipleAnswerDialog fy={answers.data.fy} a={answering} reasons={answers.data.reasons} onClose={() => setAnswering(null)}
          onSaved={() => { setAnswering(null); reload(); }} />
      )}
      {governing && answers.data && (
        <GovernanceDialog fy={answers.data.fy} g={answers.data.governance} onClose={() => setGoverning(false)}
          onSaved={() => { setGoverning(false); reload(); }} />
      )}
    </div>
  );
}

const NOT_ANSWERED = <span className="italic text-slate-400">Not answered</span>;

function AnswersPanel({ a, onPrinciple, onGovernance }: { a: Answers; onPrinciple: (p: PrincipleAnswer) => void; onGovernance: () => void }) {
  const g = a.governance;
  const reasonLabel = Object.fromEntries(a.reasons.map((r) => [r.code, r.label]));
  const authority = [g.authorityName, g.authorityDesignation].filter(Boolean).join(", ");
  return (
    <div className="space-y-4" data-testid="section-b-answers">
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3 space-y-0 pb-3">
          <div className="space-y-1">
            <CardTitle className="text-base">Governance, leadership and oversight — {a.fy}</CardTitle>
            <CardDescription>Questions 7, 8 and 9 of Section B, answered once for the company.</CardDescription>
          </div>
          {a.canEdit && <Button variant="outline" size="sm" onClick={onGovernance} data-testid="governance-edit"><Pencil className="h-4 w-4" /> Edit</Button>}
        </CardHeader>
        <CardContent>
          <dl className="space-y-4 text-sm">
            <div>
              <dt className="font-medium text-slate-900">7. Statement by the director responsible for the business responsibility report</dt>
              <dd className="mt-1 max-w-3xl whitespace-pre-line text-slate-700" data-testid="answer-7">{g.directorStatement ?? NOT_ANSWERED}</dd>
            </div>
            <div>
              <dt className="font-medium text-slate-900">8. Highest authority responsible for the business responsibility policies</dt>
              <dd className="mt-1 text-slate-700" data-testid="answer-8">
                {authority ? <>{authority}{g.authorityDin && <span className="text-slate-500"> · DIN {g.authorityDin}</span>}</> : NOT_ANSWERED}
              </dd>
            </div>
            <div>
              <dt className="font-medium text-slate-900">9. Committee of the Board or director deciding on sustainability</dt>
              <dd className="mt-1 max-w-3xl text-slate-700" data-testid="answer-9">
                {g.hasCommittee === null ? NOT_ANSWERED : g.hasCommittee ? <>Yes. <span className="whitespace-pre-line">{g.committeeDetails}</span></> : "No"}
              </dd>
            </div>
          </dl>
          {g.updatedBy && g.updatedAt && <p className="mt-4 text-xs text-slate-500">Last changed by {g.updatedBy} on {fmtDate(g.updatedAt)} · version {g.version}</p>}
        </CardContent>
      </Card>
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Commitments, performance and reasons, by principle — {a.fy}</CardTitle>
          <CardDescription>
            Questions 5 and 6 for each principle, and question 12 where no policy covers it. Suggestions come from the company&apos;s objectives;
            nothing reaches the report until it is saved.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <Table data-testid="principle-answers">
              <TableHeader>
                <TableRow>
                  <TableHead className="min-w-[10rem]">Principle</TableHead>
                  <TableHead className="min-w-[16rem]">5. Commitments, goals and targets</TableHead>
                  <TableHead className="min-w-[16rem]">6. Performance against them</TableHead>
                  <TableHead className="min-w-[12rem]">12. Why no policy</TableHead>
                  {a.canEdit && <TableHead className="w-12" />}
                </TableRow>
              </TableHeader>
              <TableBody>
                {a.principles.map((p) => (
                  <TableRow key={p.principle} data-principle={p.principle}>
                    <TableCell className="align-top text-sm">
                      <span className="font-medium text-slate-900">{p.principle}</span>
                      <span className="block text-xs text-slate-500">{p.title}</span>
                    </TableCell>
                    {(["commitments", "performance"] as const).map((k) => (
                      <TableCell key={k} className="align-top text-xs text-slate-700">
                        {p[k] ? <span className="line-clamp-6 whitespace-pre-line" title={p[k] ?? undefined}>{p[k]}</span>
                          : <>{NOT_ANSWERED}{p.suggested[k] && <Badge className="ml-2 border-sky-200 bg-sky-50 text-sky-800">Suggestion ready</Badge>}</>}
                      </TableCell>
                    ))}
                    <TableCell className="align-top text-xs text-slate-700">
                      {p.covered ? <span className="text-slate-500">Not applicable: a policy covers it</span>
                        : p.notCoveredReasons.length ? <>
                          {p.notCoveredReasons.map((c) => <span key={c} className="block">{reasonLabel[c] ?? c}</span>)}
                          {p.notCoveredOther && <span className="block text-slate-500">{p.notCoveredOther}</span>}
                        </> : NOT_ANSWERED}
                    </TableCell>
                    {a.canEdit && (
                      <TableCell className="align-top">
                        <Button variant="ghost" size="sm" aria-label={`Edit the answers for ${p.principle}`} data-testid="answer-edit"
                          onClick={() => onPrinciple(p)}><Pencil className="h-4 w-4" /></Button>
                      </TableCell>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function PrincipleAnswerDialog({ fy, a, reasons, onClose, onSaved }: {
  fy: string; a: PrincipleAnswer; reasons: { code: string; label: string }[]; onClose: () => void; onSaved: () => void;
}) {
  const { toast } = useToast();
  const act = useAction();
  const [commitments, setCommitments] = useState(a.commitments ?? a.suggested.commitments ?? "");
  const [performance, setPerformance] = useState(a.performance ?? a.suggested.performance ?? "");
  const [codes, setCodes] = useState<string[]>(a.notCoveredReasons);
  const [other, setOther] = useState(a.notCoveredOther ?? "");
  const [reason, setReason] = useState("");
  const ok = !codes.includes("OTHER") || !!other.trim();

  async function save() {
    const body = {
      fy, commitments, performance, notCoveredReasons: a.covered ? [] : codes,
      notCoveredOther: !a.covered && codes.includes("OTHER") ? other : null, reason: reason.trim() || null,
    };
    const r = await act.run("save", () => esgApi(`/social/policy-answers/principles/${a.principle}`, { method: "PUT", json: body }));
    if (r) {
      toast({ title: `Answers for ${a.principle} saved`, variant: "success" });
      onSaved();
    }
  }

  const field = (id: string, label: string, value: string, set: (v: string) => void, stored: string | null, suggested: string | null) => (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Label htmlFor={id}>{label}</Label>
        {suggested && stored && suggested !== value && (
          <Button variant="link" size="sm" className="h-auto p-0 text-xs" onClick={() => set(suggested)}>Use the suggestion</Button>
        )}
      </div>
      <Textarea id={id} rows={5} value={value} onChange={(e) => set(e.target.value)} data-testid={id} />
      {!stored && suggested && value === suggested && (
        <p className="text-xs text-sky-800">Suggested from the company&apos;s objectives. Check it and change it as needed before you save.</p>
      )}
    </div>
  );

  return (
    <Dialog open onOpenChange={(v) => { if (!v) onClose(); }}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl" data-testid="answer-dialog">
        <DialogHeader>
          <DialogTitle>{a.principle} — {a.title}, {fy}</DialogTitle>
          <DialogDescription>Every change is kept in the audit log with the reason you give.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          {field("ans-commitments", "5. Specific commitments, goals and targets, with timelines", commitments, setCommitments, a.commitments, a.suggested.commitments)}
          {field("ans-performance", "6. Performance against them, with reasons where they are not met", performance, setPerformance, a.performance, a.suggested.performance)}
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium text-slate-700">12. Why no policy covers this principle</legend>
            {a.covered ? (
              <p className="text-sm text-slate-500">A policy covers {a.principle} at the end of {fy} ({a.policies.join("; ")}), so this question does not apply.</p>
            ) : (
              <>
                {reasons.map((r) => (
                  <label key={r.code} className="flex items-start gap-2 text-sm">
                    <Checkbox checked={codes.includes(r.code)} data-testid={`ans-reason-${r.code}`} className="mt-0.5"
                      onCheckedChange={(c) => setCodes(c === true ? [...codes, r.code] : codes.filter((x) => x !== r.code))} /> {r.label}
                  </label>
                ))}
                {codes.includes("OTHER") && (
                  <div className="space-y-1.5">
                    <Label htmlFor="ans-other">The other reason</Label>
                    <Textarea id="ans-other" rows={2} value={other} onChange={(e) => setOther(e.target.value)} data-testid="ans-other" />
                  </div>
                )}
              </>
            )}
          </fieldset>
          <div className="space-y-1.5">
            <Label htmlFor="ans-reason">Reason for the change</Label>
            <Input id="ans-reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Agreed at the sustainability committee" />
          </div>
        </div>
        <ActionError error={act.error} />
        {a.id && <EntryHistory kind="EsgPolicyPrinciple" id={a.id} />}
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={save} disabled={!ok || !!act.busy} data-testid="ans-save">{act.busy === "save" && <Spinner />} Save answers</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function GovernanceDialog({ fy, g, onClose, onSaved }: { fy: string; g: GovernanceAnswer; onClose: () => void; onSaved: () => void }) {
  const { toast } = useToast();
  const act = useAction();
  const [d, setD] = useState({
    directorStatement: g.directorStatement ?? "", authorityName: g.authorityName ?? "", authorityDesignation: g.authorityDesignation ?? "",
    authorityDin: g.authorityDin ?? "", committee: g.hasCommittee === null ? "" : g.hasCommittee ? "yes" : "no", committeeDetails: g.committeeDetails ?? "",
    reason: "",
  });
  const set = (k: keyof typeof d, v: string) => setD((x) => ({ ...x, [k]: v }));
  const dinOk = !d.authorityDin.trim() || /^\d{8}$/.test(d.authorityDin.trim());
  const ok = dinOk && (d.committee !== "yes" || !!d.committeeDetails.trim());

  async function save() {
    const body = {
      fy, directorStatement: d.directorStatement, authorityName: d.authorityName, authorityDesignation: d.authorityDesignation,
      authorityDin: d.authorityDin, hasCommittee: d.committee === "" ? null : d.committee === "yes",
      committeeDetails: d.committee === "yes" ? d.committeeDetails : null, reason: d.reason.trim() || null,
    };
    const r = await act.run("save", () => esgApi("/social/policy-answers/governance", { method: "PUT", json: body }));
    if (r) {
      toast({ title: "Governance answers saved", variant: "success" });
      onSaved();
    }
  }

  return (
    <Dialog open onOpenChange={(v) => { if (!v) onClose(); }}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl" data-testid="governance-dialog">
        <DialogHeader>
          <DialogTitle>Governance, leadership and oversight — {fy}</DialogTitle>
          <DialogDescription>Every change is kept in the audit log with the reason you give.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="gov-statement">7. Director&apos;s statement: ESG challenges, targets and achievements</Label>
            <Textarea id="gov-statement" rows={8} value={d.directorStatement} onChange={(e) => set("directorStatement", e.target.value)} data-testid="gov-statement" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="gov-name">8. Highest authority: name</Label>
            <Input id="gov-name" value={d.authorityName} onChange={(e) => set("authorityName", e.target.value)} data-testid="gov-name" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="gov-designation">Designation</Label>
            <Input id="gov-designation" value={d.authorityDesignation} onChange={(e) => set("authorityDesignation", e.target.value)} placeholder="e.g. Whole-time Director" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="gov-din">DIN, if a director</Label>
            <Input id="gov-din" inputMode="numeric" value={d.authorityDin} onChange={(e) => set("authorityDin", e.target.value)} placeholder="8 digits" data-testid="gov-din" />
            {!dinOk && <p className="text-xs text-red-700">A DIN is 8 digits.</p>}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="gov-committee">9. A committee of the Board or a director decides on sustainability</Label>
            <Select id="gov-committee" value={d.committee} onValueChange={(v) => set("committee", v)} placeholder="Not answered">
              <SelectItem value="yes">Yes</SelectItem>
              <SelectItem value="no">No</SelectItem>
            </Select>
          </div>
          {d.committee === "yes" && (
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="gov-details">The committee or director: name, members, how often it meets</Label>
              <Textarea id="gov-details" rows={3} value={d.committeeDetails} onChange={(e) => set("committeeDetails", e.target.value)} data-testid="gov-details" />
            </div>
          )}
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="gov-reason">Reason for the change</Label>
            <Input id="gov-reason" value={d.reason} onChange={(e) => set("reason", e.target.value)} placeholder="e.g. Approved at the board meeting" />
          </div>
        </div>
        <ActionError error={act.error} />
        {g.id && <EntryHistory kind="EsgPolicyGovernance" id={g.id} />}
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={save} disabled={!ok || !!act.busy} data-testid="gov-save">{act.busy === "save" && <Spinner />} Save answers</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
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
        {start.id && <EntryHistory kind="EsgPolicy" id={start.id} />}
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
