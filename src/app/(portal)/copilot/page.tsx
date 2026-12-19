"use client";

// F16 — ESG Copilot. Drafts narrative from figures of a locked FY with inline
// [R#] references, and answers questions only from tenant data. The AI never
// computes a number; drafts become narratives only through an edit + a named
// approver other than the author. With aiEnabled=false this screen shows a
// notice and nothing else.

import Link from "next/link";
import { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Bot, CheckCircle2, MessageCircleQuestion, PenLine, PowerOff, Save, Sparkles } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectItem } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { useEsgMe } from "@/components/esg/esg-provider";
import { AiBadge, DataState, EmptyState, ErrorState, LineageValue, LoadingState, Section, Spinner, StatusBadge } from "@/components/esg/ui";
import { EsgApiError, esgApi, useEsg } from "@/lib/esg/api";
import { usePeriod } from "@/lib/esg/period";
import { YearsWithData } from "@/components/shell/period-control";
import { count, fmtDateTime, providerLabel } from "@/lib/esg/format";
import { type Citation, CitedText, Field } from "../_assurance/shared";
import { CopilotChat } from "./chat";

type Slot = { slotKey: string; title: string; framework: string | null; disclosureCode: string | null; factCodes: string[] };
type Slots = { slots: Slot[]; lockedFys: string[]; provider: string };
type Draft = { draftId: string; slotKey: string; fy: string; title: string; provider: string; text: string; citations: Citation[]; factsOffered: number; refused: boolean; message: string | null };
type Answer = { answerId: string; question: string; fys: string[]; provider: string; text: string; citations: Citation[]; refused: boolean; message: string | null };
type HistoryItem = { id: string; kind: "NARRATIVE" | "QA"; provider: string; slotKey: string | null; fy: string | null; question: string | null; output: string; citations: Citation[]; refused: boolean; requestedBy: string | null; createdAt: string; narrative: { id: string; status: string } | null };

export default function CopilotPage() {
  return (
    <Suspense fallback={<LoadingState rows={4} label="Loading Copilot" />}>
      <CopilotGate />
    </Suspense>
  );
}

function CopilotGate() {
  const { me, has, flag } = useEsgMe();
  // With Copilot v2 on, questions go through read-only look-ups with a citation on
  // every figure; assessors may ask too. Drafting narrative stays with ESG.COPILOT.
  const v2 = flag("ff_copilot_v2");
  const canDraft = has("ESG.COPILOT");
  const canAsk = v2 && (canDraft || has("ESG.ASSURE"));
  const header = (
    <PageHeader
      title="ESG Copilot"
      description="Answers questions and drafts disclosure narrative from this company's own calculated figures. Every number cites its source."
      breadcrumbs={[{ label: "Copilot" }]}
    />
  );
  if (!me.aiEnabled) {
    return (
      <div className="space-y-6">
        {header}
        <Card data-testid="copilot-off">
          <CardContent className="flex flex-col items-center gap-2 py-12 text-center">
            <PowerOff className="h-8 w-8 text-slate-400" />
            <p className="text-sm font-semibold text-slate-800">AI assistance is turned off</p>
            <p className="max-w-md text-sm text-slate-500">
              Your ESG administrator has switched AI off for {me.companyName}. Narratives and bills are entered and reviewed manually; no data is sent to any AI provider.
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }
  if (!canDraft && !canAsk) {
    return (
      <div className="space-y-6">
        {header}
        <ErrorState error={Object.assign(new Error("This screen needs the ESG.COPILOT permission."), { status: 403 }) as any} />
      </div>
    );
  }
  return (
    <div className="space-y-6">
      {header}
      {canAsk && <CopilotChat />}
      {canDraft && <CopilotWorkspace v2={v2} />}
    </div>
  );
}

function CopilotWorkspace({ v2 }: { v2: boolean }) {
  const slots = useEsg<Slots>("/copilot/slots");
  const [historyTick, setHistoryTick] = useState(0);
  return (
    <>
      <Alert variant="brand" size="lg">
        <Bot />
        <div>
          <AlertTitle>How Copilot works</AlertTitle>
          <AlertDescription className="mt-1">
            Copilot is handed the calculated figures of a locked financial year, numbered R1, R2 … It may only cite those; any other reference is removed.
            It never calculates. A draft becomes a narrative only after you edit and save it, and a different person approves it.
          </AlertDescription>
        </div>
      </Alert>
      <DataState state={slots} rows={4}>
        {(d) => (
          v2 ? <DraftPanel data={d} onDone={() => setHistoryTick((t) => t + 1)} /> : (
            <div className="grid gap-6 xl:grid-cols-5">
              <div className="xl:col-span-3"><DraftPanel data={d} onDone={() => setHistoryTick((t) => t + 1)} /></div>
              <div className="xl:col-span-2"><AskPanel lockedFys={d.lockedFys} onDone={() => setHistoryTick((t) => t + 1)} /></div>
            </div>
          )
        )}
      </DataState>
      <History tick={historyTick} />
    </>
  );
}

function DraftPanel({ data, onDone }: { data: Slots; onDone: () => void }) {
  const sp = useSearchParams();
  const qSlot = sp.get("slot");
  const [slot, setSlot] = useState(qSlot && data.slots.some((s) => s.slotKey === qSlot) ? qSlot : "NARR.P6");
  // Drafts use the year in the period control, and only a locked year.
  const period = usePeriod();
  const fy = data.lockedFys.includes(period.fy) ? period.fy : "";
  const [draft, setDraft] = useState<Draft | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [saved, setSaved] = useState<{ id: string; aiAssisted: boolean } | null>(null);
  const current = data.slots.find((s) => s.slotKey === slot);

  useEffect(() => {
    setDraft(null);
    setSaved(null);
    setErr(null);
  }, [slot, fy]);

  const run = async () => {
    setBusy(true);
    setErr(null);
    setSaved(null);
    try {
      const d = await esgApi<Draft>("/copilot/draft", { method: "POST", json: { slotKey: slot, fy } });
      setDraft(d);
      setText(d.text);
      onDone();
    } catch (e) {
      setErr((e as EsgApiError).message);
    } finally {
      setBusy(false);
    }
  };
  const save = async () => {
    if (!draft) return;
    setSaving(true);
    setErr(null);
    try {
      const r = await esgApi<{ id: string; aiAssisted: boolean }>("/narratives", { method: "PUT", json: { fy: draft.fy, slotKey: draft.slotKey, text: text.trim(), aiDraftId: draft.draftId } });
      setSaved(r);
      onDone();
    } catch (e) {
      setErr((e as EsgApiError).message);
    } finally {
      setSaving(false);
    }
  };

  if (data.lockedFys.length === 0) {
    return <EmptyState title="No locked financial year yet" description="Copilot drafts only from figures of a fully locked FY. Lock all 12 months first." />;
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base"><PenLine className="h-4 w-4 text-violet-700" /> Draft narrative</CardTitle>
        <CardDescription>Pick a disclosure slot and a locked FY. Copilot writes a first draft citing each figure.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <YearsWithData years={data.lockedFys} what="locked figures to draft from" />
        <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
          <Field label="Narrative slot">
            <Select value={slot} onValueChange={setSlot} aria-label="Narrative slot" data-testid="draft-slot">
              {data.slots.map((s) => (
                <SelectItem key={s.slotKey} value={s.slotKey}>{s.slotKey.replace("NARR.", "")} — {s.title}</SelectItem>
              ))}
            </Select>
          </Field>
          <Button onClick={run} disabled={busy || !fy} data-testid="draft-run" className="bg-violet-700 hover:bg-violet-800">
            {busy ? <Spinner /> : <Sparkles className="h-4 w-4" />} Draft with Copilot
          </Button>
        </div>
        {current && <p className="text-xs text-slate-500">{current.framework} {current.disclosureCode} · draws on {current.factCodes.length} calculated figures of the chosen FY.</p>}
        {err && <Alert variant="destructive"><AlertDescription>{err}</AlertDescription></Alert>}
        {draft && draft.refused && (
          <Alert variant="warning" data-testid="draft-refused"><AlertDescription>{draft.message ?? "No locked figures are available for this slot, so no draft was produced."}</AlertDescription></Alert>
        )}
        {draft && !draft.refused && (
          <div className="space-y-4" data-testid="draft-result">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <AiBadge label="AI draft" /> <span>{providerLabel(draft.provider)}</span> · <span>{count(draft.citations.length, "figure")} cited from {draft.fy}</span>
            </div>
            <Field label="Edit the draft" hint="Keep the [R#] references next to the figures they support. Unknown references are struck through below.">
              <Textarea value={text} onChange={(e) => setText(e.target.value)} rows={9} data-testid="draft-text" />
            </Field>
            <div className="rounded-md border border-slate-200 bg-slate-50 p-3">
              <p className="mb-2 text-xs font-semibold text-slate-500">Preview with references</p>
              <CitedText text={text} citations={draft.citations} className="text-sm" />
            </div>
            <CitationTable citations={draft.citations} />
            <div className="flex flex-wrap items-center gap-3">
              <Button onClick={save} disabled={saving || !text.trim()} data-testid="draft-save">
                {saving ? <Spinner /> : <Save className="h-4 w-4" />} Save as draft narrative
              </Button>
              <span className="text-xs text-slate-500">Saved narratives are flagged AI-assisted and need approval by someone other than you.</span>
            </div>
            {saved && (
              <Alert variant="success" size="lg" data-testid="draft-saved">
                <CheckCircle2 />
                <div>
                  <AlertTitle>Saved as a draft narrative{saved.aiAssisted ? " (AI-assisted)" : ""}</AlertTitle>
                  <AlertDescription className="mt-1">
                    It now waits for approval by a named approver other than you. Approvers find it on the{" "}
                    <Link href="/brsr" className="font-medium underline">BRSR workspace</Link>; until then it is not part of the report.
                  </AlertDescription>
                </div>
              </Alert>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function CitationTable({ citations }: { citations: Citation[] }) {
  if (!citations.length) return null;
  return (
    <Table data-testid="citation-table">
      <TableHeader>
        <TableRow>
          <TableHead className="w-14">Ref</TableHead>
          <TableHead>Figure</TableHead>
          <TableHead>FY</TableHead>
          <TableHead className="text-right">Value</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {citations.map((c) => (
          <TableRow key={c.ref} data-testid="citation-row" data-fy={c.fy}>
            <TableCell className="font-mono text-xs font-semibold text-violet-800">{c.ref}</TableCell>
            <TableCell className="text-sm">{c.label}</TableCell>
            <TableCell className="text-sm">{c.fy}</TableCell>
            <TableCell className="text-right"><LineageValue resultId={c.resultId} value={c.value} unit={c.unit} /></TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function AskPanel({ lockedFys, onDone }: { lockedFys: string[]; onDone: () => void }) {
  const [q, setQ] = useState("");
  // Questions are about the year in the period control when it is locked, otherwise any locked year.
  const period = usePeriod();
  const fy = lockedFys.includes(period.fy) ? period.fy : "";
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [ans, setAns] = useState<Answer | null>(null);
  const ask = async () => {
    setBusy(true);
    setErr(null);
    try {
      const a = await esgApi<Answer>("/copilot/ask", { method: "POST", json: { question: q.trim(), fy: fy || undefined } });
      setAns(a);
      onDone();
    } catch (e) {
      setErr((e as EsgApiError).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base"><MessageCircleQuestion className="h-4 w-4 text-violet-700" /> Ask the data</CardTitle>
        <CardDescription>Answers come only from this company&apos;s locked figures, with a citation for each. If the data isn&apos;t there, Copilot says so.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <Input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && q.trim().length >= 3 && !busy && ask()}
          placeholder="e.g. What was total water withdrawal in FY 2025-26?"
          data-testid="ask-input"
        />
        <div className="flex gap-2">
          <p className="flex-1 self-center text-sm text-slate-600" data-testid="ask-scope">{fy ? `Answers use locked figures for ${fy}.` : "Answers use any locked year."}</p>
          <Button onClick={ask} disabled={busy || q.trim().length < 3} data-testid="ask-run" className="bg-violet-700 hover:bg-violet-800">
            {busy ? <Spinner /> : <Sparkles className="h-4 w-4" />} Ask
          </Button>
        </div>
        {err && <Alert variant="destructive"><AlertDescription>{err}</AlertDescription></Alert>}
        {ans && ans.refused && (
          <Alert variant="warning" size="lg" data-testid="ask-refusal">
            <MessageCircleQuestion />
            <div>
              <AlertTitle>No answer from the data</AlertTitle>
              <AlertDescription className="mt-1">{ans.message}</AlertDescription>
            </div>
          </Alert>
        )}
        {ans && !ans.refused && (
          <div className="space-y-3 rounded-md border border-violet-100 bg-violet-50/40 p-3" data-testid="ask-answer">
            <div className="flex items-center gap-2 text-xs text-slate-500"><AiBadge label="AI answer" /> {providerLabel(ans.provider)}</div>
            <CitedText text={ans.text} citations={ans.citations} className="text-sm" />
            <CitationTable citations={ans.citations} />
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function History({ tick }: { tick: number }) {
  const path = useMemo(() => `/copilot/history?limit=20&t=${tick}`, [tick]);
  const h = useEsg<HistoryItem[]>(path);
  return (
    <Section title="Recent Copilot activity" description="Every draft and answer is stored with the figures it was given and the citations it used.">
      <DataState state={h} rows={3}>
        {(rows) =>
          rows.length === 0 ? (
            <EmptyState title="No Copilot activity yet" />
          ) : (
            <Table data-testid="copilot-history">
              <TableHeader>
                <TableRow>
                  <TableHead>When</TableHead>
                  <TableHead>Kind</TableHead>
                  <TableHead>Request</TableHead>
                  <TableHead>Result</TableHead>
                  <TableHead>By</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="whitespace-nowrap text-xs">{fmtDateTime(r.createdAt)}</TableCell>
                    <TableCell className="text-xs">{r.kind === "QA" ? "Question" : "Narrative draft"}</TableCell>
                    <TableCell className="max-w-xs truncate text-sm" title={r.question ?? r.slotKey ?? ""}>
                      {r.kind === "QA" ? r.question : `${r.slotKey} · ${r.fy}`}
                    </TableCell>
                    <TableCell className="text-xs">
                      {r.refused ? <StatusBadge status="REJECTED" label="Refused — no data" /> : `${r.citations.length} citation${r.citations.length === 1 ? "" : "s"}`}
                      {r.narrative && <span className="ml-2"><StatusBadge status={r.narrative.status} label={`Narrative ${r.narrative.status.toLowerCase()}`} /></span>}
                    </TableCell>
                    <TableCell className="text-xs">{r.requestedBy}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )
        }
      </DataState>
    </Section>
  );
}
