"use client";

// F10 — partner detail: audit findings side by side with the supplier's
// questionnaire answers (contradictions highlighted), evidence, certificates
// and the green-credit note.

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { AlertTriangle, CheckCircle2, Download, FileText, Leaf, Send, ShieldAlert } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { RequirePerm } from "@/components/esg/esg-provider";
import { DataState, EmptyState, KpiCard, Section, Spinner, StatusBadge } from "@/components/esg/ui";
import { EntryHistory } from "@/components/esg/history";
import { esgApi, esgDownload, EsgApiError, useEsg } from "@/lib/esg/api";
import { fmtDate, fmtDateTime, fmtInr, fmtNum, groupTrim } from "@/lib/esg/format";
import { CertBadge, ContradictionBadge, CountCard, PartnerFlags, QuestionnaireBadge, catLabel } from "../parts";
import { SendQuestionnaireDialog } from "../send-dialog";

type Ev = { id: string; name: string; sizeBytes: number; mimeType: string; capturedAt: string };
type Answer = {
  id: string; questionCode: string; question: string; section: string | null; kind: string | null; unit: string | null;
  answer: string | null; numericValue: number | null; evidence: Ev | null; contradictsAudit: boolean; contradictionNote: string | null;
};
type Questionnaire = {
  id: string; status: string; tokenPrefix: string; sentBy: string | null; sentAt: string; dueDate: string | null; respondedAt: string | null;
  expiresAt: string; expired: boolean; accessCount: number; review: { by: string; at: string; note: string | null } | null; answers: Answer[];
};
type Detail = {
  partner: {
    id: string; code: string; name: string; side: string; category: string; state: string | null; country: string; isMsme: boolean; fy: string;
    spendInr: number; salesInr: number; sharePct: number; rank: number; isTwoPct: boolean; isTopTen: boolean; contactEmail: string | null;
    supplierScope3Tco2e: number | null; greenCreditNote: string | null;
  };
  audit: { auditRef: string; auditDate: string; findings: { area: string; result: string; note: string }[] } | null;
  comparison: { area: string; result: string; note: string; questionCode: string | null; question: string | null; answer: string | null; contradicts: boolean; contradictionNote: string | null }[];
  questionnaires: Questionnaire[];
  contradictions: { questionnaireId: string; questionCode: string; question: string; answer: string | null; note: string | null }[];
  dqIssues: { id: string; status: string; severity: string; message: string }[];
  evidence: Ev[];
  certificates: { id: string; certType: string; certNumber: string; scope: string | null; validFrom: string; validUntil: string; status: string; daysToExpiry: number }[];
};

function answerText(a: Pick<Answer, "answer" | "numericValue" | "unit">): string {
  if (a.numericValue !== null && a.numericValue !== undefined) return `${groupTrim(a.numericValue, 2)}${a.unit ? (a.unit === "%" ? "%" : ` ${a.unit}`) : ""}`;
  return a.answer ?? "—";
}

export default function PartnerPage() {
  return (
    <RequirePerm perm="ESG.VALUE_CHAIN">
      <Partner />
    </RequirePerm>
  );
}

function Partner() {
  const { id } = useParams<{ id: string }>();
  const st = useEsg<Detail>(`/value-chain/partners/${id}`);
  const [sendOpen, setSendOpen] = useState(false);
  const name = st.data?.partner.name ?? "Partner";

  return (
    <div className="space-y-6">
      <PageHeader
        title={name}
        description={st.data ? `${st.data.partner.code} · ${catLabel(st.data.partner.category)} · ${st.data.partner.state ?? st.data.partner.country} · ${st.data.partner.fy}` : undefined}
        breadcrumbs={[{ label: "Value-chain partners", href: "/value-chain" }, { label: name }]}
        action={st.data && (
          <Button onClick={() => setSendOpen(true)} data-testid="detail-send-questionnaire"><Send className="h-4 w-4" /> Send questionnaire</Button>
        )}
      />
      <DataState state={st} rows={8}>
        {(d) => <Body d={d} reload={st.reload} />}
      </DataState>
      {st.data && (
        <SendQuestionnaireDialog
          partner={{ id: st.data.partner.id, name: st.data.partner.name, questionnaireStatus: st.data.questionnaires[0]?.status }}
          open={sendOpen} onOpenChange={setSendOpen} onSent={() => st.reload()} />
      )}
    </div>
  );
}

function Body({ d, reload }: { d: Detail; reload: () => void }) {
  const p = d.partner;
  const latest = d.questionnaires.find((q) => q.status === "RESPONDED" || q.status === "REVIEWED") ?? null;
  return (
    <>
      {d.contradictions.length > 0 && (
        <Alert variant="destructive" size="lg" data-testid="contradiction-alert">
          <AlertTriangle />
          <div>
            <AlertTitle>Questionnaire answer contradicts the supplier audit</AlertTitle>
            <AlertDescription className="mt-1 space-y-1">
              {d.contradictions.map((c, i) => <p key={i} title={c.questionCode}><span className="font-semibold">{c.question}</span> {c.note}</p>)}
              {d.dqIssues.length > 0 && (
                <p>Raised in data quality as a supplier answer that contradicts a site audit ({d.dqIssues.map((i) => i.status.toLowerCase()).join(", ")}) —{" "}
                  <Link href="/quality" className="font-medium underline">open Data quality</Link>.</p>
              )}
            </AlertDescription>
          </div>
        </Alert>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard label={`Share of ${p.side === "UPSTREAM" ? "purchases" : "sales"}`} value={p.sharePct} unit="%" sub={<span className="flex items-center gap-2">Rank #{p.rank} <PartnerFlags p={p} /></span>} />
        <KpiCard label={p.side === "UPSTREAM" ? "Purchases" : "Sales"} value={p.side === "UPSTREAM" ? p.spendInr : p.salesInr} unit="INR" sub={`${fmtInr(p.side === "UPSTREAM" ? p.spendInr : p.salesInr)} in ${p.fy}`} />
        <KpiCard label="Supplier-specific Scope 3" value={p.supplierScope3Tco2e} unit="tCO2e" computable={p.supplierScope3Tco2e !== null}
          note="No supplier-reported figure yet — Scope 3 uses the spend-based method for this partner." sub={p.supplierScope3Tco2e !== null ? "Replaces the spend-based estimate in Scope 3" : "Spend-based estimate in use"} />
        <CountCard label="Latest response" value={latest ? latest.answers.length : 0} unit="answers" sub={<QuestionnaireBadge status={d.questionnaires[0]?.status ?? "NOT_SENT"} />} />
      </div>

      <Section title="Supplier audit against questionnaire answers" description={d.audit ? `Audit ${d.audit.auditRef} on ${d.audit.auditDate}, compared with the latest responded questionnaire.` : "No supplier audit is on record for this partner."}>
        {!d.audit || d.comparison.length === 0 ? (
          <EmptyState title="No audit findings to compare" description="Record a supplier audit to cross-check questionnaire answers." icon={<ShieldAlert className="h-8 w-8" />} />
        ) : (
          <div className="space-y-3" data-testid="audit-comparison">
            <div className="hidden grid-cols-2 gap-4 px-1 text-xs font-semibold text-slate-500 md:grid">
              <span>Audit finding</span><span>Supplier&apos;s answer</span>
            </div>
            {d.comparison.map((c, i) => (
              <div key={i} data-testid="comparison-row" data-contradicts={c.contradicts ? "1" : "0"}
                className={`grid gap-3 rounded-lg border p-3 md:grid-cols-2 ${c.contradicts ? "border-rose-300 bg-rose-50" : "border-slate-200"}`}>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-slate-800">{c.area}</span>
                    {c.result === "NC" ? <Badge className="border-rose-200 bg-rose-100 text-rose-800">Non-conformance</Badge> : <Badge className="border-emerald-200 bg-emerald-50 text-emerald-800">Conforms</Badge>}
                  </div>
                  <p className="mt-1 text-sm text-slate-600">{c.note}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-500">{c.question ?? "No related question"}</p>
                  <p className="mt-1 text-sm font-medium text-slate-800">{c.answer ?? <span className="italic text-slate-400">Not answered</span>}</p>
                  {c.contradicts && <div className="mt-2 flex flex-col items-start gap-1"><ContradictionBadge /><span className="text-xs text-rose-800">{c.contradictionNote}</span></div>}
                </div>
              </div>
            ))}
          </div>
        )}
      </Section>

      <Section title="Questionnaires" description="BRSR Core-lite + apparel chemistry. Links are single-purpose; only a fingerprint and prefix are stored.">
        {d.questionnaires.length === 0 ? (
          <EmptyState title="No questionnaire sent yet" description="Use “Send questionnaire” to create a private link for this partner." icon={<Send className="h-8 w-8" />} />
        ) : (
          <div className="space-y-6">
            {d.questionnaires.map((q) => <QuestionnaireCard key={q.id} q={q} onChange={reload} />)}
          </div>
        )}
      </Section>

      <div className="grid gap-6 lg:grid-cols-2">
        <Section title="Evidence from the supplier" description="Files uploaded through the supplier portal. Downloads are logged.">
          {d.evidence.length === 0 ? <EmptyState title="No evidence uploaded" /> : (
            <ul className="divide-y" data-testid="partner-evidence">
              {d.evidence.map((e) => (
                <li key={e.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                  <span className="flex min-w-0 items-center gap-2"><FileText className="h-4 w-4 shrink-0 text-slate-400" /><span className="truncate">{e.name}</span></span>
                  <span className="flex items-center gap-2 text-xs text-slate-500">
                    {fmtDate(e.capturedAt)} · {fmtNum(e.sizeBytes / 1024)} KB
                    <Button size="sm" variant="ghost" onClick={() => esgDownload(`/evidence/${e.id}/download`, e.name)} aria-label={`Download ${e.name}`}><Download className="h-3.5 w-3.5" /></Button>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Section>
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base"><Leaf className="h-4 w-4 text-emerald-700" /> Green credit</CardTitle>
            <CardDescription>{p.isTopTen ? "Top-10 partner — in scope for the BRSR Core green-credit disclosure." : "Not a top-10 partner; green-credit reporting is optional."}</CardDescription>
          </CardHeader>
          <CardContent className="text-sm" data-testid="partner-green-credit">
            {p.greenCreditNote ? <p className="text-slate-800">{p.greenCreditNote}</p> : <p className="italic text-slate-500">No green-credit activity reported.</p>}
          </CardContent>
        </Card>
      </div>

      <Section title="Input certificates" description="Certificates held by this partner for the inputs they supply. Validity is checked against today's date.">
        {d.certificates.length === 0 ? <EmptyState title="No certificates on file" /> : (
          <Table>
            <TableHeader><TableRow><TableHead>Certificate</TableHead><TableHead>Number</TableHead><TableHead className="hidden md:table-cell">Scope</TableHead><TableHead>Valid until</TableHead><TableHead>Status</TableHead></TableRow></TableHeader>
            <TableBody>
              {d.certificates.map((c) => (
                <TableRow key={c.id}>
                  <TableCell className="text-sm">{c.certType}</TableCell>
                  <TableCell className="font-mono text-xs">{c.certNumber}</TableCell>
                  <TableCell className="hidden md:table-cell text-sm">{c.scope}</TableCell>
                  <TableCell className="text-sm">{fmtDate(c.validUntil)}</TableCell>
                  <TableCell><CertBadge status={c.status} days={c.daysToExpiry} /></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Section>
      <EntryHistory kind="ValueChainPartner" id={p.id} />
    </>
  );
}

function QuestionnaireCard({ q, onChange }: { q: Questionnaire; onChange: () => void }) {
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const review = async () => {
    setBusy(true);
    setErr(null);
    try {
      await esgApi(`/value-chain/questionnaires/${q.id}/review`, { method: "POST", json: { note: note || null } });
      onChange();
    } catch (e) {
      setErr(e instanceof EsgApiError ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="rounded-lg border border-slate-200" data-testid="questionnaire-card" data-status={q.status}>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-slate-50 px-4 py-3">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <QuestionnaireBadge status={q.status} />
          <span className="text-slate-600">Sent {fmtDate(q.sentAt)}{q.sentBy ? ` by ${q.sentBy}` : ""}</span>
          {q.dueDate && <span className="text-slate-500">· due {fmtDate(q.dueDate)}</span>}
          {q.respondedAt && <span className="text-slate-500">· responded {fmtDateTime(q.respondedAt)}</span>}
        </div>
        <span className="text-xs text-slate-500">Link {q.tokenPrefix}… · opened {q.accessCount}× · {q.expired ? "expired / revoked" : `expires ${fmtDate(q.expiresAt)}`}</span>
      </div>
      {q.answers.length === 0 ? (
        <p className="px-4 py-6 text-sm text-slate-500">Awaiting the supplier&apos;s response.</p>
      ) : (
        <div className="px-4"><Table data-testid="answers-table">
          <TableHeader><TableRow><TableHead>Question</TableHead><TableHead>Answer</TableHead><TableHead className="hidden md:table-cell">Evidence</TableHead></TableRow></TableHeader>
          <TableBody>
            {q.answers.map((a) => (
              <TableRow key={a.id} className={a.contradictsAudit ? "bg-rose-50" : undefined} data-testid="answer-row" data-code={a.questionCode}>
                <TableCell className="max-w-md text-sm">
                  <div className="text-slate-800">{a.question}</div>
                  <div className="text-xs text-slate-400" title={a.questionCode}>{a.section}</div>
                </TableCell>
                <TableCell className="text-sm">
                  <span className="font-medium">{answerText(a)}</span>
                  {a.contradictsAudit && <div className="mt-1"><ContradictionBadge /></div>}
                </TableCell>
                <TableCell className="hidden md:table-cell text-xs">
                  {a.evidence ? (
                    <Button variant="link" size="sm" className="h-auto p-0" onClick={() => esgDownload(`/evidence/${a.evidence!.id}/download`, a.evidence!.name)}>
                      <FileText className="h-3.5 w-3.5" /> {a.evidence.name}
                    </Button>
                  ) : <span className="text-slate-400">—</span>}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table></div>
      )}
      {q.status === "RESPONDED" && (
        <div className="flex flex-col gap-2 border-t px-4 py-3 sm:flex-row sm:items-end">
          <Textarea rows={1} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Review note (optional)" className="sm:flex-1" aria-label="Review note" />
          <Button variant="success" onClick={review} disabled={busy} data-testid="mark-reviewed">{busy ? <Spinner /> : <CheckCircle2 className="h-4 w-4" />} Mark reviewed</Button>
        </div>
      )}
      {q.review && <p className="border-t px-4 py-2 text-xs text-slate-500">Reviewed {fmtDateTime(q.review.at)} by {q.review.by}{q.review.note ? ` — ${q.review.note}` : ""}</p>}
      {err && <div className="px-4 pb-3"><Alert variant="destructive"><AlertDescription>{err}</AlertDescription></Alert></div>}
      {q.status === "REVIEWED" && !q.review && <div className="px-4 pb-3"><StatusBadge status="REVIEWED" /></div>}
    </div>
  );
}
