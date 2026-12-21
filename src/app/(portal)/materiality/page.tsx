"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { CartesianGrid, Legend, ReferenceLine, Scatter, ScatterChart, XAxis, YAxis, ZAxis } from "recharts";
import { CheckCircle2, Copy, ExternalLink, FileText, Info, RefreshCw, ShieldAlert, SlidersHorizontal, Users } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ChartContainer, ChartLegendContent, ChartTooltip, type ChartConfig } from "@/components/ui/chart";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectItem } from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast";
import { RequirePerm, useEsgMe } from "@/components/esg/esg-provider";
import { DataState, EmptyState, Section, Spinner, StatusBadge } from "@/components/esg/ui";
import { esgApi, useEsg } from "@/lib/esg/api";
import { fmtDate, fmtDateTime } from "@/lib/esg/format";

type Score = {
  code: string; name: string; pillar: string; impact: number | null; financial: number | null; material: boolean;
  impactN: number; financialN: number; computedImpact: number | null; computedFinancial: number | null; adjusted: boolean; reason: string | null;
};
type Topic = { id: string; code: string; name: string; pillar: string; description: string | null };
type MatOut = {
  topics: Topic[];
  assessments: { id: string; fy: string; name: string; status: string }[];
  method: string;
  assessment: null | {
    id: string; fy: string; name: string; status: string; impactThreshold: number; financialThreshold: number;
    approvedBy: string | null; approvedById: string | null; approvedAt: string | null; scored: boolean;
    lastScoredBy: { id: string; name: string; action: string; at: string } | null;
  };
  responses?: { total: number; byAudience: Record<string, number>; byGroup: { audience: string; group: string; count: number }[] };
  scores?: Score[];
  materialTopics?: Score[];
  narrative?: { id: string | null; slotKey: string; fy: string; status: string; text: string; author?: string | null; updatedAt?: string | null };
};
type LinkInfo = { audience: string; active: boolean; url: string | null; demoToken: boolean; fresh?: boolean };
type Links = { internal: LinkInfo; external: LinkInfo; note: string; expiresAt?: string };

const PILLAR: Record<string, string> = { ENV: "Environment", SOCIAL: "Social", GOV: "Governance" };
const chartConfig = {
  material: { label: "Material", color: "#1f74a8" },
  other: { label: "Not material", color: "#778882" },
} satisfies ChartConfig;

export default function MaterialityPage() {
  return (
    <RequirePerm perm="ESG.STRATEGY">
      <MaterialityInner />
    </RequirePerm>
  );
}

function MaterialityInner() {
  const [aid, setAid] = useState<string>("");
  const st = useEsg<MatOut>(`/materiality${aid ? `?assessmentId=${aid}` : ""}`);
  return (
    <div className="space-y-6">
      <PageHeader
        title="Double materiality"
        description="Apparel topic library, stakeholder survey, impact and financial scoring, and the approved material topics that feed the BRSR Principle 4 narrative."
        breadcrumbs={[{ label: "Double materiality" }]}
        action={st.data && st.data.assessments.length > 1 ? (
          <Select aria-label="Assessment" value={aid || st.data.assessment?.id || ""} onValueChange={setAid} className="w-72">
            {st.data.assessments.map((a) => <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>)}
          </Select>
        ) : undefined}
      />
      <DataState state={st} rows={6}>
        {(d) => (d.assessment ? <Workspace d={d} reload={st.reload} /> : (
          <>
            <EmptyState title="No materiality assessment yet" description="An assessment is created for each reporting year." />
            <TopicLibrary topics={d.topics} />
          </>
        ))}
      </DataState>
    </div>
  );
}

function Workspace({ d, reload }: { d: MatOut; reload: () => void }) {
  const a = d.assessment!;
  const { me } = useEsgMe();
  const { toast } = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [adjusting, setAdjusting] = useState<Score | null>(null);
  const scores = d.scores ?? [];
  const sel = scores.find((s) => s.code === selected) ?? null;
  const approved = a.status === "APPROVED";
  const iAmLastScorer = a.lastScoredBy?.id === me.user.id;

  const act = async (key: string, path: string, okMsg: string) => {
    setBusy(key);
    setErr(null);
    try {
      await esgApi(path, { method: "POST" });
      toast({ title: okMsg, variant: "success" });
      reload();
    } catch (e: any) {
      setErr(e?.message ?? String(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      <Card>
        <CardContent className="flex flex-wrap items-center gap-x-6 gap-y-3 py-4">
          <div>
            <p className="text-sm font-semibold text-slate-900">{a.name}</p>
            <p className="text-xs text-slate-500">
              Thresholds: impact ≥ {a.impactThreshold} · financial ≥ {a.financialThreshold} (1–5 scale)
              {a.lastScoredBy ? ` · last ${a.lastScoredBy.action === "MATERIALITY_ADJUST" ? "adjusted" : "scored"} by ${a.lastScoredBy.name} on ${fmtDateTime(a.lastScoredBy.at)}` : " · not scored yet"}
            </p>
          </div>
          <StatusBadge status={a.status} label={a.status === "SCORING" ? "Scoring" : a.status === "SURVEY_OPEN" ? "Survey open" : "Approved"} />
          <div className="ml-auto flex flex-wrap gap-2">
            {!approved && (
              <Button variant="outline" onClick={() => act("score", `/materiality/${a.id}/score`, "Scores recalculated from survey responses")} disabled={!!busy} data-testid="score-btn">
                {busy === "score" ? <Spinner /> : <RefreshCw className="h-4 w-4" />} {a.scored ? "Re-score from responses" : "Score"}
              </Button>
            )}
            {!approved && a.scored && (
              <Button onClick={() => act("approve", `/materiality/${a.id}/approve`, "Assessment approved. A draft of the BRSR Principle 4 narrative has been written.")} disabled={!!busy} data-testid="approve-btn">
                {busy === "approve" ? <Spinner /> : <CheckCircle2 className="h-4 w-4" />} Approve material topics
              </Button>
            )}
            {approved && (
              <Button variant="outline" onClick={() => act("reopen", `/materiality/${a.id}/reopen`, "Assessment reopened for scoring")} disabled={!!busy} data-testid="reopen-btn">
                {busy === "reopen" ? <Spinner /> : <RefreshCw className="h-4 w-4" />} Reopen
              </Button>
            )}
          </div>
          {!approved && a.scored && iAmLastScorer && (
            <p className="w-full text-xs text-amber-800">You scored or adjusted this assessment last — a different person must approve it.</p>
          )}
        </CardContent>
      </Card>
      {err && (
        <Alert variant="destructive" size="lg" data-testid="materiality-error">
          <ShieldAlert />
          <div><AlertTitle>Not allowed</AlertTitle><AlertDescription className="mt-1">{err}</AlertDescription></div>
        </Alert>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <SurveyLinks aid={a.id} closed={approved} />
        <ResponseCounts r={d.responses!} />
      </div>

      {approved && <ApprovedCard d={d} />}

      {a.scored ? (
        <>
          <Section title="Materiality matrix" description="Financial materiality (x, internal stakeholders) against impact materiality (y, external stakeholders). Click a topic for detail.">
            <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
              <Matrix scores={scores} it={a.impactThreshold} ft={a.financialThreshold} selected={selected} onSelect={setSelected} />
              <TopicDetail s={sel} canAdjust={!approved} onAdjust={setAdjusting} />
            </div>
          </Section>
          <Section title="Topic scores" description={d.method}>
            <ScoreTable scores={scores} canAdjust={!approved} onAdjust={setAdjusting} onSelect={setSelected} />
          </Section>
        </>
      ) : (
        <>
          <Alert variant="info" size="lg"><Info /><AlertDescription>{d.method}</AlertDescription></Alert>
          <TopicLibrary topics={d.topics} />
        </>
      )}
      <AdjustDialog aid={a.id} score={adjusting} onClose={() => setAdjusting(null)} onDone={() => { setAdjusting(null); reload(); }} />
    </>
  );
}

function TopicLibrary({ topics }: { topics: Topic[] }) {
  return (
    <Section title="Topic library" description="Apparel-relevant sustainability topics rated in the stakeholder survey.">
      {topics.length === 0 ? <EmptyState title="No topics in the library" /> : (
        <Table data-testid="topic-library">
          <TableHeader><TableRow><TableHead>Code</TableHead><TableHead>Topic</TableHead><TableHead>Pillar</TableHead></TableRow></TableHeader>
          <TableBody>
            {topics.map((t) => (
              <TableRow key={t.id}><TableCell className="text-xs text-slate-500">{t.code}</TableCell><TableCell>{t.name}</TableCell><TableCell>{PILLAR[t.pillar] ?? t.pillar}</TableCell></TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </Section>
  );
}

function SurveyLinks({ aid, closed }: { aid: string; closed: boolean }) {
  const st = useEsg<Links>(`/materiality/${aid}/links`);
  const [fresh, setFresh] = useState<Links | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [days, setDays] = useState("60");
  const [err, setErr] = useState<string | null>(null);
  const { toast } = useToast();
  const daysOk = /^\d+$/.test(days) && +days >= 1 && +days <= 365;
  const links = fresh ?? st.data;
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const regenerate = async () => {
    setBusy(true);
    setErr(null);
    try {
      const r = await esgApi<Links>(`/materiality/${aid}/links`, { method: "POST", json: { audience: "BOTH", validDays: Number(days) } });
      setFresh(r);
      setConfirm(false);
      toast({ title: "New survey links issued", description: "The previous links no longer work.", variant: "success" });
    } catch (e: any) {
      setErr(e?.message ?? String(e));
    } finally {
      setBusy(false);
    }
  };
  const copy = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      toast({ title: "Link copied", variant: "success" });
    } catch {
      toast({ title: "Copy failed — select the link and copy it manually", variant: "error" });
    }
  };
  return (
    <Card data-testid="survey-links">
      <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0">
        <div>
          <CardTitle className="text-base">Stakeholder survey links</CardTitle>
          <CardDescription className="mt-1">No login needed. Internal link → financial materiality; external link → impact materiality.</CardDescription>
        </div>
        {!closed && (
          <Button size="sm" variant="outline" onClick={() => setConfirm(true)} data-testid="regenerate-links"><RefreshCw className="h-3.5 w-3.5" /> Regenerate</Button>
        )}
      </CardHeader>
      <CardContent className="space-y-3">
        {st.loading && !links ? <Spinner /> : st.error && !links ? <p className="text-sm text-rose-700">{st.error.message}</p> : links ? (
          <>
            {[links.internal, links.external].map((l) => {
              const url = l.url ? `${origin}${l.url}` : "";
              return (
                <div key={l.audience} className="space-y-1">
                  <Label className="text-xs">{l.audience === "INTERNAL" ? "Internal stakeholders (employees, management)" : "External stakeholders (investors, customers, suppliers, communities, NGOs)"}</Label>
                  {url ? (
                    <div className="flex gap-2">
                      <Input readOnly value={url} className="font-mono text-xs" data-testid={`link-${l.audience.toLowerCase()}`} onFocus={(e) => e.currentTarget.select()} />
                      <Button size="icon" variant="outline" onClick={() => copy(url)} aria-label="Copy link" data-testid={`copy-${l.audience.toLowerCase()}`}><Copy className="h-4 w-4" /></Button>
                      <Button size="icon" variant="outline" asChild aria-label="Open link"><a href={url} target="_blank" rel="noreferrer"><ExternalLink className="h-4 w-4" /></a></Button>
                    </div>
                  ) : (
                    <p className="text-xs text-slate-500">{l.active ? "Link active — it is stored hashed and cannot be shown again. Regenerate to get a copyable link." : "No link issued yet."}</p>
                  )}
                  {l.demoToken && <p className="text-[11px] text-slate-400">Issued with the setup data, so it stays readable. Regenerate it before sending it outside the company.</p>}
                  {l.fresh && <p className="text-[11px] text-amber-700">Copy it now — it will not be shown again.</p>}
                </div>
              );
            })}
            {closed ? <p className="text-xs text-slate-500">The survey is closed because the assessment is approved.</p>
              : links.expiresAt && <p className="text-sm text-slate-600" data-testid="links-end">{new Date(links.expiresAt) < new Date() ? "These links stopped working on" : "These links work until"} {fmtDateTime(links.expiresAt)}.</p>}
          </>
        ) : null}
      </CardContent>
      <Dialog open={confirm} onOpenChange={setConfirm}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Regenerate survey links?</DialogTitle>
            <DialogDescription>Both links are replaced with new random tokens. Anyone holding an old link can no longer respond. Responses already received are kept.</DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="links-days">Links stay open for (days)</Label>
            <Input id="links-days" type="number" min={1} max={365} value={days} onChange={(e) => setDays(e.target.value)} aria-invalid={!daysOk} data-testid="links-days" />
            {!daysOk && <p className="text-sm text-rose-700">Enter a number of days from 1 to 365.</p>}
          </div>
          {err && <Alert variant="destructive"><AlertDescription>{err}</AlertDescription></Alert>}
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirm(false)}>Cancel</Button>
            <Button onClick={regenerate} disabled={busy || !daysOk} data-testid="regenerate-confirm">{busy && <Spinner />} Regenerate</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}

function ResponseCounts({ r }: { r: NonNullable<MatOut["responses"]> }) {
  return (
    <Card data-testid="response-counts">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base"><Users className="h-4 w-4 text-slate-500" /> Survey responses</CardTitle>
        <CardDescription className="mt-1">
          <span className="font-semibold text-slate-900" data-testid="responses-total" data-value={r.total}>{r.total}</span> responses — {r.byAudience.INTERNAL ?? 0} internal, {r.byAudience.EXTERNAL ?? 0} external
        </CardDescription>
      </CardHeader>
      <CardContent>
        {r.byGroup.length === 0 ? <EmptyState title="No responses yet" description="Share the survey links to collect ratings." /> : (
          <Table>
            <TableHeader><TableRow><TableHead>Audience</TableHead><TableHead>Stakeholder group</TableHead><TableHead className="text-right">Responses</TableHead></TableRow></TableHeader>
            <TableBody>
              {r.byGroup.map((g) => (
                <TableRow key={`${g.audience}-${g.group}`}>
                  <TableCell className="text-xs">{g.audience === "INTERNAL" ? "Internal" : "External"}</TableCell>
                  <TableCell>{g.group}</TableCell>
                  <TableCell className="text-right tabular-nums">{g.count}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}

function MatrixTooltip({ active, payload }: { active?: boolean; payload?: any[] }) {
  if (!active || !payload?.length) return null;
  const p = payload[0].payload as Score;
  return (
    <div className="rounded-md border border-slate-300 bg-white px-3 py-2 text-[13px] shadow-pop">
      <p className="font-semibold text-slate-800">{p.name}</p>
      <p className="text-slate-600">Impact {p.impact?.toFixed(2)} · Financial {p.financial?.toFixed(2)}</p>
      <p className="text-slate-500">{p.material ? "Material" : "Not material"}{p.adjusted ? " · adjusted" : ""}</p>
    </div>
  );
}

type LabelPos = { dx: number; dy: number; anchor: "start" | "end" | "middle" };

/** Greedy label placement: right, left, above, below, then none (the tooltip and the table still name it). */
function placeLabels(pts: Score[], pxX: number, pxY: number): Record<string, LabelPos> {
  type Rect = [number, number, number, number];
  const at = (p: Score): [number, number] => [(p.financial as number) * pxX, -(p.impact as number) * pxY];
  const taken: Rect[] = pts.map((p) => { const [x, y] = at(p); return [x - 8, y - 8, x + 8, y + 8]; });
  const clash = (a: Rect, own: number) => taken.some((b, i) => i !== own && a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1]);
  const out: Record<string, LabelPos> = {};
  pts.forEach((p, i) => {
    const [x, y] = at(p);
    const w = p.code.length * 7.4;
    const options: [LabelPos, Rect][] = [
      [{ dx: 11, dy: 4, anchor: "start" }, [x + 11, y - 6, x + 11 + w, y + 6]],
      [{ dx: -11, dy: 4, anchor: "end" }, [x - 11 - w, y - 6, x - 11, y + 6]],
      [{ dx: 0, dy: -12, anchor: "middle" }, [x - w / 2, y - 23, x + w / 2, y - 11]],
      [{ dx: 0, dy: 20, anchor: "middle" }, [x - w / 2, y + 10, x + w / 2, y + 22]],
    ];
    const free = options.find(([, r]) => !clash(r, i));
    if (free) { out[p.code] = free[0]; taken.push(free[1]); }
  });
  return out;
}

function Matrix({ scores, it, ft, selected, onSelect }: { scores: Score[]; it: number; ft: number; selected: string | null; onSelect: (c: string) => void }) {
  const pts = useMemo(() => scores.filter((s) => s.impact !== null && s.financial !== null), [scores]);
  const material = pts.filter((s) => s.material);
  const other = pts.filter((s) => !s.material);
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(900);
  useEffect(() => {
    if (!box.current) return;
    const ro = new ResizeObserver(([e]) => setWidth(e.contentRect.width));
    ro.observe(box.current);
    return () => ro.disconnect();
  }, []);
  const labels = useMemo(() => placeLabels(pts, (width - 80) / 4.4, 76), [pts, width]);
  const shape = (color: string) => (props: any) => {
    const isSel = props.payload?.code === selected;
    const label = labels[props.payload?.code];
    return (
      <g style={{ cursor: "pointer" }} data-testid="matrix-point">
        <circle cx={props.cx} cy={props.cy} r={isSel ? 9 : 7} fill={color} stroke="#fff" strokeWidth={2} />
        {label && <text x={props.cx + label.dx} y={props.cy + label.dy} textAnchor={label.anchor} fontSize={11} fill="#33423d">{props.payload?.code}</text>}
      </g>
    );
  };
  return (
    <div ref={box} data-testid="materiality-matrix">
      <ChartContainer config={chartConfig} className="h-[460px] w-full">
        <ScatterChart margin={{ top: 20, right: 28, bottom: 24, left: 4 }}>
          <CartesianGrid />
          <XAxis type="number" dataKey="financial" domain={[1, 5.4]} ticks={[1, 2, 3, 4, 5]} name="Financial" label={{ value: "Financial materiality (internal, 1–5)", position: "insideBottom", offset: -12, fill: "#586a64", fontSize: 11 }} />
          <YAxis type="number" dataKey="impact" domain={[1, 5.4]} ticks={[1, 2, 3, 4, 5]} name="Impact" width={48} label={{ value: "Impact (external, 1–5)", angle: -90, position: "insideLeft", fill: "#586a64", fontSize: 11 }} />
          <ZAxis range={[80, 80]} />
          <ReferenceLine x={ft} stroke="#d9742f" strokeDasharray="5 4" label={{ value: `financial ≥ ${ft}`, position: "top", fill: "#944617", fontSize: 10 }} />
          <ReferenceLine y={it} stroke="#d9742f" strokeDasharray="5 4" label={{ value: `impact ≥ ${it}`, position: "insideTopRight", fill: "#944617", fontSize: 10 }} />
          <ChartTooltip content={<MatrixTooltip />} cursor={{ strokeDasharray: "3 3" }} />
          <Legend verticalAlign="bottom" wrapperStyle={{ paddingTop: 28 }} content={<ChartLegendContent />} />
          <Scatter name="material" data={material} fill="var(--color-material)" shape={shape("#1f74a8")} onClick={(p: any) => onSelect(p.code ?? p.payload?.code)} isAnimationActive={false} />
          <Scatter name="other" data={other} fill="var(--color-other)" shape={shape("#778882")} onClick={(p: any) => onSelect(p.code ?? p.payload?.code)} isAnimationActive={false} />
        </ScatterChart>
      </ChartContainer>
    </div>
  );
}

function TopicDetail({ s, canAdjust, onAdjust }: { s: Score | null; canAdjust: boolean; onAdjust: (s: Score) => void }) {
  if (!s) {
    return (
      <Card className="border-dashed">
        <CardContent className="flex h-full items-center justify-center py-10 text-center text-sm text-slate-500">Select a topic on the matrix or in the table to see its scores.</CardContent>
      </Card>
    );
  }
  return (
    <Card data-testid="topic-detail">
      <CardHeader className="pb-2">
        <CardDescription className="text-xs">{s.code} · {PILLAR[s.pillar] ?? s.pillar}</CardDescription>
        <CardTitle className="text-base">{s.name}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        <div className="grid grid-cols-2 gap-3">
          <div><p className="text-xs text-slate-500">Impact</p><p className="text-lg font-semibold tabular-nums">{s.impact?.toFixed(2) ?? "—"}</p><p className="text-[11px] text-slate-400">{s.impactN} external ratings</p></div>
          <div><p className="text-xs text-slate-500">Financial</p><p className="text-lg font-semibold tabular-nums">{s.financial?.toFixed(2) ?? "—"}</p><p className="text-[11px] text-slate-400">{s.financialN} internal ratings</p></div>
        </div>
        {s.material ? <Badge className="border-blue-200 bg-blue-50 text-blue-800">Material</Badge> : <Badge className="border-slate-200 bg-slate-50 text-slate-600">Not material</Badge>}
        {s.adjusted && (
          <p className="rounded-md bg-amber-50 p-2 text-xs text-amber-900">
            Adjusted from computed {s.computedImpact?.toFixed(2)} / {s.computedFinancial?.toFixed(2)} — {s.reason}
          </p>
        )}
        {canAdjust && <Button size="sm" variant="outline" onClick={() => onAdjust(s)} data-testid="detail-adjust"><SlidersHorizontal className="h-3.5 w-3.5" /> Adjust scores</Button>}
      </CardContent>
    </Card>
  );
}

function ScoreTable({ scores, canAdjust, onAdjust, onSelect }: { scores: Score[]; canAdjust: boolean; onAdjust: (s: Score) => void; onSelect: (c: string) => void }) {
  if (scores.length === 0) return <EmptyState title="No scores yet" />;
  return (
    <div className="overflow-x-auto">
      <Table data-testid="score-table">
        <TableHeader>
          <TableRow>
            <TableHead>Topic</TableHead>
            <TableHead>Pillar</TableHead>
            <TableHead className="text-right">Impact</TableHead>
            <TableHead className="text-right">Financial</TableHead>
            <TableHead>Result</TableHead>
            <TableHead>Adjustment</TableHead>
            {canAdjust && <TableHead className="text-right">Action</TableHead>}
          </TableRow>
        </TableHeader>
        <TableBody>
          {scores.map((s) => (
            <TableRow key={s.code} data-testid="score-row" data-code={s.code} data-material={s.material ? "1" : "0"} onClick={() => onSelect(s.code)} className="cursor-pointer">
              <TableCell><span className="mr-2 text-xs text-slate-400">{s.code}</span>{s.name}</TableCell>
              <TableCell className="text-xs">{PILLAR[s.pillar] ?? s.pillar}</TableCell>
              <TableCell className="text-right tabular-nums" data-testid="impact-cell">{s.impact?.toFixed(2) ?? "—"}</TableCell>
              <TableCell className="text-right tabular-nums" data-testid="financial-cell">{s.financial?.toFixed(2) ?? "—"}</TableCell>
              <TableCell>{s.material ? <Badge className="border-blue-200 bg-blue-50 text-blue-800">Material</Badge> : <Badge className="border-slate-200 bg-slate-50 text-slate-600">Not material</Badge>}</TableCell>
              <TableCell className="max-w-xs text-xs text-slate-600">{s.adjusted ? s.reason : "—"}</TableCell>
              {canAdjust && (
                <TableCell className="text-right">
                  <Button size="sm" variant="ghost" onClick={(e) => { e.stopPropagation(); onAdjust(s); }} data-testid="adjust-btn">Adjust</Button>
                </TableCell>
              )}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

function AdjustDialog({ aid, score, onClose, onDone }: { aid: string; score: Score | null; onClose: () => void; onDone: () => void }) {
  const [impact, setImpact] = useState(3);
  const [financial, setFinancial] = useState(3);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [lastCode, setLastCode] = useState<string | null>(null);
  const { toast } = useToast();
  if (score && score.code !== lastCode) {
    setLastCode(score.code);
    setImpact(score.impact ?? 3);
    setFinancial(score.financial ?? 3);
    setReason("");
    setErr(null);
  }
  const close = () => { setLastCode(null); onClose(); };
  const save = async () => {
    if (!score) return;
    setBusy(true);
    setErr(null);
    try {
      await esgApi(`/materiality/${aid}/scores`, { method: "PATCH", json: { topicCode: score.code, impact, financial, reason: reason.trim() } });
      toast({ title: `${score.name} adjusted`, variant: "success" });
      setLastCode(null);
      onDone();
    } catch (e: any) {
      setErr(e?.message ?? String(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog open={!!score} onOpenChange={(o) => { if (!o) close(); }}>
      <DialogContent data-testid="adjust-dialog">
        <DialogHeader>
          <DialogTitle>Adjust {score?.name}</DialogTitle>
          <DialogDescription>Computed from responses: impact {score?.computedImpact?.toFixed(2) ?? "—"}, financial {score?.computedFinancial?.toFixed(2) ?? "—"}. Adjustments are audited and need a reason.</DialogDescription>
        </DialogHeader>
        <div className="space-y-5">
          <div className="space-y-2">
            <div className="flex justify-between"><Label>Impact materiality</Label><span className="text-sm font-semibold tabular-nums" data-testid="adjust-impact-value">{impact.toFixed(2)}</span></div>
            <Slider min={1} max={5} step={0.05} value={[impact]} onValueChange={(v) => setImpact(v[0])} aria-label="Impact score" data-testid="adjust-impact" />
          </div>
          <div className="space-y-2">
            <div className="flex justify-between"><Label>Financial materiality</Label><span className="text-sm font-semibold tabular-nums">{financial.toFixed(2)}</span></div>
            <Slider min={1} max={5} step={0.05} value={[financial]} onValueChange={(v) => setFinancial(v[0])} aria-label="Financial score" data-testid="adjust-financial" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="adj-reason">Reason (required)</Label>
            <Textarea id="adj-reason" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. regulator consultation flagged this topic; survey under-represented communities" data-testid="adjust-reason" />
          </div>
          {err && <Alert variant="destructive"><AlertDescription>{err}</AlertDescription></Alert>}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={close}>Cancel</Button>
          <Button onClick={save} disabled={busy || reason.trim().length < 5} data-testid="adjust-save">{busy && <Spinner />} Save adjustment</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ApprovedCard({ d }: { d: MatOut }) {
  const a = d.assessment!;
  const mats = d.materialTopics ?? [];
  const n = d.narrative;
  return (
    <Card className="border-emerald-200" data-testid="approved-card">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base"><CheckCircle2 className="h-4 w-4 text-emerald-600" /> Approved material topics ({mats.length})</CardTitle>
        <CardDescription className="mt-1">Approved by {a.approvedBy ?? "—"} on {fmtDate(a.approvedAt)}. The list was written to the BRSR Principle 4 narrative slot as a draft for the report approver.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap gap-2" data-testid="approved-topics">
          {mats.map((s) => <Badge key={s.code} className="border-blue-200 bg-blue-50 text-blue-800">{s.name}</Badge>)}
        </div>
        {n && (
          <div className="rounded-md border border-slate-200 bg-slate-50 p-3">
            <div className="mb-2 flex flex-wrap items-center gap-2 text-xs text-slate-600">
              <FileText className="h-3.5 w-3.5" /> {n.slotKey} · {n.fy} <StatusBadge status={n.status} />
              <Link href="/brsr" className="ml-auto font-medium text-primary-700 hover:underline" data-testid="p4-link">Open BRSR Principle 4 narrative →</Link>
            </div>
            <p className="whitespace-pre-line text-sm text-slate-800" data-testid="p4-text">{n.text || "—"}</p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
