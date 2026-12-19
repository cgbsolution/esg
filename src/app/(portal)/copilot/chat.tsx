"use client";

// WS8C — Copilot v2: questions answered only from read-only look-ups. Every
// figure in an answer carries a [C#] citation that opens its lineage, record or
// run; a figure no look-up returned is taken out on the server before the answer
// is stored, and the answer says so.

import Link from "next/link";
import { Fragment, useState } from "react";
import { MessageSquarePlus, SendHorizonal, ShieldCheck, Sparkles, TriangleAlert, Wrench } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { AiBadge, DataState, Spinner } from "@/components/esg/ui";
import { EsgApiError, esgApi, useEsg } from "@/lib/esg/api";
import { fmtDateTime, groupTrim, providerLabel } from "@/lib/esg/format";
import { cn } from "@/lib/utils";

type Cite = { ref: string; label: string; value: number | string | null; unit: string | null; href: string | null; kind: string; runHash?: string; fy?: string; site?: string };
type ToolUse = { name: string; input: Record<string, unknown>; facts: number; error: string | null };
type Turn = { id: string; conversationId: string; question: string; answer: string; citations: Cite[]; removed: string[]; tools: ToolUse[]; provider: string; status: string; createdAt: string | null };
type Suggestions = { questions: string[]; provider: string | null; aiEnabled: boolean; assessor: boolean };
type Conversations = { items: { id: string; title: string | null; turns: number; lastAt: string }[] };

const UNVERIFIED = "\n\nCould not verify:";
const TOOL_LABEL: Record<string, string> = {
  get_metric: "Metric", get_lineage: "Lineage", get_decomposition: "Decomposition", list_anomalies: "Anomalies and close",
  get_mission_status: "Mission", get_supplier_status: "Supplier", search_disclosures: "Disclosures",
};

export function CopilotChat() {
  const sug = useEsg<Suggestions>("/copilot/v2/suggestions");
  const [cid, setCid] = useState<string | null>(null);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const convs = useEsg<Conversations>(`/copilot/v2/conversations?t=${tick}`);

  const ask = async (question: string) => {
    if (question.trim().length < 3 || busy) return;
    setBusy(true);
    setErr(null);
    try {
      const t = await esgApi<Turn>("/copilot/v2/ask", { method: "POST", json: { question: question.trim(), conversationId: cid ?? undefined } });
      setCid(t.conversationId);
      setTurns((x) => [...x, t]);
      setQ("");
      setTick((n) => n + 1);
    } catch (e) {
      setErr((e as EsgApiError).message);
    } finally {
      setBusy(false);
    }
  };
  const open = async (id: string) => {
    setErr(null);
    try {
      const c = await esgApi<{ id: string; turns: Turn[] }>(`/copilot/v2/conversations/${id}`);
      setCid(c.id);
      setTurns(c.turns.filter((t) => t.status === "OK"));
    } catch (e) {
      setErr((e as EsgApiError).message);
    }
  };

  return (
    <div className="grid gap-6 xl:grid-cols-4" data-testid="copilot-v2">
      <Card className="xl:col-span-3">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base"><Sparkles className="h-4 w-4 text-violet-700" /> Ask about your figures</CardTitle>
          <CardDescription>
            Copilot looks figures up; it does not estimate them and cannot change anything. Each number links to where it came from.
            A number no look-up returned is taken out before you see the answer.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {sug.data?.assessor && (
            <Alert><ShieldCheck /><AlertDescription>As an assessor you see figures of locked periods only, and nothing about suppliers.</AlertDescription></Alert>
          )}
          {turns.length === 0 && (
            <DataState state={sug} rows={2}>
              {(s) => (
                <div className="space-y-2">
                  <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Try one of these</p>
                  <div className="flex flex-wrap gap-2">
                    {s.questions.map((x) => (
                      <button key={x} type="button" onClick={() => ask(x)} disabled={busy} data-testid="copilot-suggestion"
                        className="rounded-full border border-violet-200 bg-violet-50/60 px-3 py-1.5 text-left text-sm text-violet-900 hover:bg-violet-100 disabled:opacity-50">
                        {x}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </DataState>
          )}
          <ol className="space-y-5" aria-live="polite">
            {turns.map((t) => <TurnView key={t.id} t={t} />)}
          </ol>
          {busy && <p className="flex items-center gap-2 text-sm text-slate-500"><Spinner /> Looking it up…</p>}
          {err && <Alert variant="destructive" data-testid="copilot-error"><TriangleAlert /><AlertDescription>{err}</AlertDescription></Alert>}
          <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); ask(q); }}>
            <Textarea rows={2} value={q} onChange={(e) => setQ(e.target.value)} maxLength={500} aria-label="Your question"
              placeholder={turns.length ? "Ask a follow-up" : "e.g. Why did Scope 2 rise at a site last month?"} data-testid="copilot-input"
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); ask(q); } }} />
            <div className="flex items-center gap-2">
              {turns.length > 0 && <Button type="button" variant="outline" size="sm" onClick={() => { setCid(null); setTurns([]); setErr(null); }} data-testid="copilot-new">
                <MessageSquarePlus />New conversation</Button>}
              <Button type="submit" className="ml-auto bg-violet-700 hover:bg-violet-800" disabled={busy || q.trim().length < 3} data-testid="copilot-ask">
                {busy ? <Spinner /> : <SendHorizonal />} Ask</Button>
            </div>
          </form>
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle className="text-base">Your conversations</CardTitle></CardHeader>
        <CardContent>
          <DataState state={convs} rows={3}>
            {(c) => c.items.length === 0 ? <p className="text-sm text-slate-500">None yet.</p> : (
              <ul className="space-y-1" data-testid="copilot-conversations">
                {c.items.map((x) => (
                  <li key={x.id}>
                    <button type="button" onClick={() => open(x.id)}
                      className={cn("w-full rounded-md px-2 py-1.5 text-left text-sm hover:bg-slate-50", x.id === cid && "bg-violet-50")}>
                      <span className="line-clamp-2 text-slate-800">{x.title ?? "Untitled"}</span>
                      <span className="block text-xs text-slate-500">{x.turns} question{x.turns === 1 ? "" : "s"} · {fmtDateTime(x.lastAt)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </DataState>
        </CardContent>
      </Card>
    </div>
  );
}

function TurnView({ t }: { t: Turn }) {
  const cut = t.answer.indexOf(UNVERIFIED);
  const body = cut >= 0 ? t.answer.slice(0, cut) : t.answer;
  const note = cut >= 0 ? t.answer.slice(cut).trim() : null;
  return (
    <li className="space-y-2" data-testid="copilot-turn">
      <p className="ml-auto w-fit max-w-[85%] rounded-lg bg-slate-100 px-3 py-2 text-sm text-slate-800">{t.question}</p>
      <div className="space-y-3 rounded-lg border border-violet-100 bg-violet-50/30 p-3">
        <div className="flex items-center gap-2 text-xs text-slate-500"><AiBadge label="AI answer" /> {providerLabel(t.provider)}
          {t.tools.length > 0 && <span className="flex items-center gap-1"><Wrench className="h-3 w-3" />{t.tools.map((u) => TOOL_LABEL[u.name] ?? u.name).join(" → ")}</span>}
        </div>
        <Cited text={body} cites={t.citations} />
        {note && (
          <p className="flex items-start gap-2 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900" data-testid="copilot-unverified">
            <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />{note}</p>
        )}
        {t.citations.length > 0 && <Sources cites={t.citations} />}
      </div>
    </li>
  );
}

function Cited({ text, cites }: { text: string; cites: Cite[] }) {
  const by = new Map(cites.map((c) => [c.ref, c]));
  return (
    <div className="whitespace-pre-wrap text-sm leading-relaxed text-slate-800" data-testid="copilot-answer">
      {text.split(/(\[C\d+\])/g).map((p, i) => {
        const m = /^\[(C\d+)\]$/.exec(p);
        if (!m) return <Fragment key={i}>{p}</Fragment>;
        const c = by.get(m[1]);
        if (!c) return <Fragment key={i} />;
        const chip = "rounded bg-violet-100 px-1 text-xs font-semibold text-violet-800";
        const title = `${c.label}: ${show(c)}`;
        return c.href
          ? <Link key={i} href={c.href} className={cn(chip, "underline-offset-2 hover:underline")} title={title} data-testid="copilot-cite" data-kind={c.kind}>{m[1]}</Link>
          : <span key={i} className={chip} title={title} data-testid="copilot-cite" data-kind={c.kind}>{m[1]}</span>;
      })}
    </div>
  );
}

const show = (c: Cite) => `${typeof c.value === "number" ? groupTrim(c.value, 3) : c.value ?? "—"}${c.unit === "%" ? "%" : c.unit ? ` ${c.unit}` : ""}`;

function Sources({ cites }: { cites: Cite[] }) {
  return (
    <details className="text-xs" data-testid="copilot-sources">
      <summary className="cursor-pointer text-slate-600">Sources ({cites.length})</summary>
      <ul className="mt-2 space-y-1">
        {cites.map((c) => (
          <li key={c.ref} className="flex flex-wrap gap-x-2">
            <span className="font-semibold text-violet-800">{c.ref}</span>
            <span className="text-slate-700">{c.label}</span>
            <span className="font-medium tabular-nums text-slate-900">{c.kind === "run" ? <span className="font-mono">{String(c.value).slice(0, 12)}</span> : show(c)}</span>
            {c.runHash && c.kind !== "run" && <span className="font-mono text-slate-500">run {c.runHash.slice(0, 12)}</span>}
            {c.href && <Link href={c.href} className="text-river-700 underline">open</Link>}
          </li>
        ))}
      </ul>
    </details>
  );
}
