"use client";

// WS7 — review one supplier's answers. Each answer shows last year's figure,
// its evidence and the checks that fired. Send single answers back with a
// comment the supplier sees, or accept: a blocking check needs a reason and a
// justification. Only accepted answers reach BRSR and Scope 3.

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { CheckCircle2, FileText, Fingerprint, MessageSquareWarning, ShieldCheck, Undo2 } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectItem } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { ActionError, evidenceUrl, useAction } from "@/components/esg/core";
import { RequirePerm, useEsgMe } from "@/components/esg/esg-provider";
import { DataState, Section, Spinner } from "@/components/esg/ui";
import { EntryHistory } from "@/components/esg/history";
import { esgApi, useEsg } from "@/lib/esg/api";
import { fmtDateTime, fmtInrCompact, fmtShare, groupTrim, shortHash } from "@/lib/esg/format";
import { fmtSize } from "@/lib/esg/photo";
import { catLabel } from "../../parts";
import { FlagBadge, StateBadge, SupplierTabs } from "../../supplier-parts";

type Flag = {
  id: string; questionCode: string; ruleCode: string; title: string; severity: string; explanation: string; observed: number | null;
  expectedLow: number | null; expectedHigh: number | null; status: string; reasonCode: string | null; justification: string | null; resolvedBy: string | null;
};
type Q = {
  code: string; text: string; kind: string; unit: string | null; required: boolean; brsr: string | null; answer: string | null; entered: string | null;
  prefillSource: string | null; evidence: { id: string; name: string; sizeBytes: number; mimeType: string; sha256: string } | null;
  lastYear: string | null; reviewStatus: string | null; reviewComment: string | null; contradictsAudit: boolean; flags: Flag[];
};
type Detail = {
  questionnaireId: string; state: string; round: number; templateVersion: number;
  partner: { id: string; code: string; name: string; category: string; fy: string; sharePct: number; spendInr: number; supplierScope3Tco2e: number | null };
  audit: { auditRef?: string; auditDate?: string; findings?: { area: string; result: string; note: string }[] } | null; lastYearFy: string | null;
  attestation: { name: string | null; designation: string | null; at: string | null; ip: string | null; contact: string | null };
  submittedAt: string | null; reviewedBy: string | null; reviewedAt: string | null; reviewNote: string | null;
  sections: { code: string; title: string; questions: Q[] }[];
  flags: { open: number; blocking: number; rulesVersion: string }; reasonCodes: Record<string, string>; minJustification: number;
};
type Accepted = { status: string; overridden: string[]; scope3: { before: number | null; after: number; changed: boolean; restatementNeeded?: boolean } | null };

export default function SupplierAnswerPage() {
  const { id } = useParams<{ id: string }>();
  return (
    <RequirePerm perm="ESG.VALUE_CHAIN">
      <Review id={id} />
    </RequirePerm>
  );
}

function Review({ id }: { id: string }) {
  const lead = useEsgMe().has("ESG.FLAG_OVERRIDE");
  const st = useEsg<Detail>(`/suppliers/review/${id}`);
  const { run, busy, error } = useAction();
  const [back, setBack] = useState<Record<string, string>>({});
  const [message, setMessage] = useState("");
  const [comment, setComment] = useState("");
  const [reason, setReason] = useState("");
  const [why, setWhy] = useState("");
  const [result, setResult] = useState<{ kind: "returned"; n: number } | { kind: "accepted"; r: Accepted } | null>(null);

  return (
    <div className="space-y-5">
      <DataState state={st}>
        {(d) => {
          const reviewing = d.state === "SUBMITTED";
          const picked = Object.entries(back).filter(([, v]) => v !== undefined);
          const ready = picked.length > 0 && picked.every(([, v]) => v.trim().length > 0);
          const needWhy = d.flags.blocking > 0;
          const whyOk = !needWhy || (lead && !!reason && why.trim().length >= d.minJustification);
          const ncs = (d.audit?.findings ?? []).filter((f) => String(f.result).toUpperCase() === "NC");
          return (
            <>
              <PageHeader title={d.partner.name}
                breadcrumbs={[{ label: "Supplier answers", href: "/value-chain/supplier-answers" }, { label: d.partner.name }]}
                description={`${d.partner.fy} · ${catLabel(d.partner.category)} · ${fmtShare(d.partner.sharePct, 2)} of purchases · questionnaire version ${d.templateVersion}${d.round > 1 ? ` · round ${d.round}` : ""}`}
                action={<StateBadge state={d.state} />} />
              <SupplierTabs />

              {result?.kind === "returned" && (
                <Alert variant="info" data-testid="returned-ok"><Undo2 /><AlertDescription>{result.n} answer{result.n === 1 ? "" : "s"} sent back. The supplier has been emailed and sees your comments in the portal.</AlertDescription></Alert>
              )}
              {result?.kind === "accepted" && (
                <Alert variant="success" data-testid="accepted-ok">
                  <CheckCircle2 />
                  <div>
                    <AlertTitle>Accepted</AlertTitle>
                    <AlertDescription>
                      {result.r.scope3
                        ? `Supplier Scope 3 for ${d.partner.fy}: ${result.r.scope3.before === null ? "none" : `${groupTrim(result.r.scope3.before, 3)} tCO₂e`} → ${groupTrim(result.r.scope3.after, 3)} tCO₂e.`
                        : "No emissions figure in these answers, so Scope 3 is unchanged."}
                      {result.r.scope3?.restatementNeeded && " This year's figures are already issued: a disclosure flag has been raised for a restatement decision."}
                    </AlertDescription>
                  </div>
                </Alert>
              )}

              <div className="grid gap-4 lg:grid-cols-3">
                <Card>
                  <CardContent className="space-y-1.5 pt-5 text-sm">
                    <p className="flex items-center gap-1.5 font-medium text-slate-900"><ShieldCheck className="h-4 w-4 text-emerald-700" /> Attestation</p>
                    {d.attestation.name ? (
                      <>
                        <p>{d.attestation.name}{d.attestation.designation ? `, ${d.attestation.designation}` : ""}</p>
                        <p className="text-slate-600">{d.attestation.contact}</p>
                        <p className="text-slate-600">{fmtDateTime(d.attestation.at)}{d.attestation.ip ? ` · from ${d.attestation.ip}` : ""}</p>
                      </>
                    ) : <p className="text-slate-600">Submitted through an older link, without attestation.</p>}
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="space-y-1.5 pt-5 text-sm">
                    <p className="font-medium text-slate-900">Partner</p>
                    <p>Spend {fmtInrCompact(d.partner.spendInr)}</p>
                    <p>Supplier Scope 3 in use: {d.partner.supplierScope3Tco2e === null ? "none yet" : `${groupTrim(d.partner.supplierScope3Tco2e, 3)} tCO₂e`}</p>
                    <Link href={`/value-chain/${d.partner.id}`} className="text-river-700 hover:underline">Partner page</Link>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="space-y-1.5 pt-5 text-sm">
                    <p className="font-medium text-slate-900">Site audit{d.audit?.auditRef ? ` ${d.audit.auditRef}` : ""}</p>
                    {ncs.length ? ncs.map((f, i) => <p key={i}><span className="font-medium">{f.area}</span>: {f.note}</p>) : <p className="text-slate-600">No non-conformities recorded.</p>}
                  </CardContent>
                </Card>
              </div>

              {d.flags.open > 0 && (
                <Alert variant={d.flags.blocking ? "destructive" : "warning"} data-testid="flag-summary">
                  <MessageSquareWarning />
                  <AlertDescription>
                    {d.flags.open} check{d.flags.open === 1 ? "" : "s"} flagged these answers{d.flags.blocking ? `, ${d.flags.blocking} blocking acceptance without a reason` : ""}. Checks version {d.flags.rulesVersion}.
                  </AlertDescription>
                </Alert>
              )}

              {d.sections.map((s) => (
                <Section key={s.code} title={s.title}>
                  <div className="divide-y divide-slate-100">
                    {s.questions.map((q) => (
                      <div key={q.code} className="grid gap-3 py-3 lg:grid-cols-[1fr_18rem]" data-testid={`rv-${q.code}`}>
                        <div className="space-y-1.5">
                          <p className="text-sm text-slate-900">{q.text}{q.brsr && <Badge className="ml-2 border-slate-200 bg-slate-50 text-slate-600">{q.brsr}</Badge>}</p>
                          <p className="text-base font-semibold text-slate-900">{q.answer ?? <span className="font-normal text-slate-400">Not answered</span>}
                            {q.entered && <span className="ml-2 text-xs font-normal text-slate-500">entered as {q.entered}</span>}
                            {q.prefillSource && <span className="ml-2 text-xs font-normal text-river-700">confirmed from {q.prefillSource === "LAST_YEAR" ? "last year" : q.prefillSource}</span>}
                          </p>
                          {q.lastYear && <p className="text-xs text-slate-600">{d.lastYearFy ?? "Last year"}: {q.lastYear}</p>}
                          {q.evidence && (
                            <p className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                              <FileText className="h-3.5 w-3.5" />
                              <a href={evidenceUrl(q.evidence.id)} target="_blank" rel="noreferrer" className="text-river-700 hover:underline">{q.evidence.name}</a>
                              <span>{fmtSize(q.evidence.sizeBytes)}</span>
                              <span className="inline-flex items-center gap-0.5" title={q.evidence.sha256}><Fingerprint className="h-3 w-3" />{shortHash(q.evidence.sha256)}</span>
                            </p>
                          )}
                          {q.flags.map((f) => (
                            <div key={f.id} className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs" data-testid="rv-flag" data-rule={f.ruleCode}>
                              <div className="flex flex-wrap items-center gap-1.5">
                                <FlagBadge severity={f.severity} /> <span className="font-medium text-slate-900">{f.title}</span>
                                {f.status !== "OPEN" && <span className="text-slate-500">· {f.status.toLowerCase()}{f.resolvedBy ? ` by ${f.resolvedBy}` : ""}</span>}
                              </div>
                              <p className="mt-0.5 text-slate-700">{f.explanation}</p>
                              {f.justification && <p className="mt-0.5 text-slate-500">{d.reasonCodes[f.reasonCode ?? ""] ?? f.reasonCode}: {f.justification}</p>}
                            </div>
                          ))}
                          {q.reviewStatus === "RETURNED" && q.reviewComment && (
                            <p className="rounded-md border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-xs text-amber-950">Sent back: {q.reviewComment}</p>
                          )}
                        </div>
                        {reviewing && (
                          <div className="space-y-1.5">
                            <label className="flex items-center gap-2 text-sm">
                              <Checkbox checked={back[q.code] !== undefined} data-testid={`rv-back-${q.code}`}
                                onCheckedChange={(v) => setBack((b) => { const n = { ...b }; if (v === true) n[q.code] = ""; else delete n[q.code]; return n; })} />
                              Send back
                            </label>
                            {back[q.code] !== undefined && (
                              <Textarea rows={2} placeholder="What should change? The supplier sees this." value={back[q.code]} data-testid={`rv-comment-${q.code}`}
                                onChange={(e) => setBack((b) => ({ ...b, [q.code]: e.target.value }))} />
                            )}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </Section>
              ))}

              {reviewing && (
                <Section title="Decision">
                  <ActionError error={error} />
                  <div className="grid gap-6 lg:grid-cols-2">
                    <div className="space-y-2">
                      <p className="text-sm font-medium text-slate-900">Send back {picked.length || ""} answer{picked.length === 1 ? "" : "s"}</p>
                      <Textarea rows={2} placeholder="A note for the supplier (optional)" value={message} onChange={(e) => setMessage(e.target.value)} />
                      <Button variant="outline" disabled={!ready || !!busy} data-testid="rv-return" onClick={() => run("return", async () => {
                        const r = await esgApi<{ returned: string[] }>(`/suppliers/review/${id}/return`, {
                          method: "POST", json: { fields: picked.map(([questionCode, c]) => ({ questionCode, comment: c.trim() })), message: message.trim() || null },
                        });
                        setResult({ kind: "returned", n: r.returned.length });
                        setBack({});
                        st.reload();
                      })}>{busy === "return" ? <Spinner /> : <Undo2 className="h-4 w-4" />} Send back with comments</Button>
                      {!ready && picked.length > 0 && <p className="text-xs text-slate-600">Write a comment for each answer you send back.</p>}
                    </div>
                    <div className="space-y-2">
                      <p className="text-sm font-medium text-slate-900">Accept</p>
                      <Input placeholder="Comment (optional)" value={comment} onChange={(e) => setComment(e.target.value)} />
                      {needWhy && !lead && <p className="text-sm text-slate-700" data-testid="lead-only">A check blocks these answers. Only the Sustainability Lead can accept this as it is, giving the reason. Return it with a comment, or leave it for the lead.</p>}
                      {needWhy && lead && (
                        <>
                          <Label>Reason for accepting despite the blocking check</Label>
                          <Select value={reason} onValueChange={setReason} aria-label="Reason" data-testid="rv-reason">
                            <SelectItem value="" disabled>Choose a reason</SelectItem>
                            {Object.entries(d.reasonCodes).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}
                          </Select>
                          <Textarea rows={2} placeholder={`Justification, at least ${d.minJustification} characters`} value={why} onChange={(e) => setWhy(e.target.value)} data-testid="rv-why" />
                        </>
                      )}
                      <Button disabled={!whyOk || !!busy || picked.length > 0} data-testid="rv-accept" onClick={() => run("accept", async () => {
                        const r = await esgApi<Accepted>(`/suppliers/review/${id}/accept`, {
                          method: "POST", json: { comment: comment.trim() || null, reasonCode: reason || null, justification: why.trim() || null },
                        });
                        setResult({ kind: "accepted", r });
                        st.reload();
                      })}>{busy === "accept" ? <Spinner /> : <CheckCircle2 className="h-4 w-4" />} Accept answers</Button>
                      {picked.length > 0 && <p className="text-xs text-slate-600">Clear the answers marked to send back before accepting.</p>}
                    </div>
                  </div>
                </Section>
              )}
              {!reviewing && d.reviewedBy && (
                <p className="text-sm text-slate-600">Last decision by {d.reviewedBy}, {fmtDateTime(d.reviewedAt)}{d.reviewNote ? `: ${d.reviewNote}` : ""}</p>
              )}
              <EntryHistory key={d.state} kind="SupplierQuestionnaire" id={id} />
            </>
          );
        }}
      </DataState>
    </div>
  );
}
