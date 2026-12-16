"use client";

// WS8D — cited benchmarks. Every figure carries who published it, when, which
// peers it covers and where in the source it is printed. Nothing here is
// estimated; a figure stays marked until someone other than the person who
// entered it has found it in the source. The menu leaves this page out until the
// company has at least one cited figure.

import Link from "next/link";
import { useState } from "react";
import { BadgeCheck, ExternalLink, Plus, TriangleAlert } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectItem } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { ActionError, useAction } from "@/components/esg/core";
import { useEsgMe } from "@/components/esg/esg-provider";
import { DataState, EmptyState } from "@/components/esg/ui";
import { esgApi, useEsg } from "@/lib/esg/api";
import { groupTrim } from "@/lib/esg/format";

type Citation = { publisher: string; title: string; publicationYear: number; url: string | null; locator: string | null; accessedOn: string | null };
type Bench = {
  id: string; metricCode: string; metricLabel: string; value: number; unit: string; statistic: string; statisticLabel: string; periodLabel: string;
  peerSet: string; peerCount: number | null; citation: Citation; needsSourceCheck: boolean; note: string | null; createdById: string | null;
};
type Own = { value: number | null; unit: string; resultId: string; fy: string; runHash: string | null };
type Data = {
  count: number; canAdd: boolean; userId: string; metrics: { code: string; label: string; own: Own | null; benchmarks: Bench[] }[];
  metricOptions: { code: string; label: string; unit: string }[]; statistics: { code: string; label: string }[];
};

export function CitedBenchmarks() {
  const { reload: reloadMe } = useEsgMe();
  const d = useEsg<Data>("/analytics/benchmarks");
  const [adding, setAdding] = useState(false);
  const { run, busy, error } = useAction();
  const check = (id: string) => run(id, async () => { await esgApi(`/analytics/benchmarks/${id}/checked`, { method: "POST", json: { checked: true } }); d.reload(); });

  return (
    <div className="space-y-6">
      <PageHeader title="Peer benchmarks" breadcrumbs={[{ label: "Peer benchmarks" }]}
        description="Published peer figures next to your own, each with its source, year and the peers it covers."
        action={d.data?.canAdd ? <Button onClick={() => setAdding(true)} data-testid="bench-add"><Plus />Add a cited figure</Button> : undefined} />
      <ActionError error={error} />
      <DataState state={d} rows={4}>
        {(x) => x.count === 0 ? (
          <EmptyState title="No cited benchmark yet"
            description="A peer figure is shown only with its publisher, year, peer set and where it is printed. Until one is entered, this page stays out of the menu." />
        ) : (
          <div className="space-y-4" data-testid="bench-metrics">
            {x.metrics.map((m) => (
              <Card key={m.code} data-testid="bench-metric" data-code={m.code}>
                <CardHeader className="flex flex-row flex-wrap items-baseline justify-between gap-2">
                  <CardTitle className="text-base">{m.label}</CardTitle>
                  <p className="text-sm text-slate-600">Yours{m.own ? ` (${m.own.fy})` : ""}:{" "}
                    {m.own?.value != null ? (
                      <Link href={`/lineage/${m.own.resultId}`} className="font-semibold tabular-nums text-river-700 underline" data-testid="bench-own">
                        {groupTrim(m.own.value, 2)} {m.own.unit}</Link>
                    ) : <span className="text-slate-500">no final figure</span>}
                    {m.own?.runHash && <span className="ml-2 font-mono text-xs text-slate-400">run {m.own.runHash.slice(0, 12)}</span>}
                  </p>
                </CardHeader>
                <CardContent>
                  <ul className="divide-y divide-slate-100">
                    {m.benchmarks.map((b) => (
                      <li key={b.id} className="grid gap-2 py-3 md:grid-cols-[12rem_1fr_auto]" data-testid="bench-row">
                        <div>
                          <p className="text-lg font-semibold tabular-nums text-slate-900">{groupTrim(b.value, 2)} <span className="text-sm font-normal text-slate-500">{b.unit}</span></p>
                          <p className="text-xs text-slate-500">{b.statisticLabel} · {b.periodLabel}</p>
                        </div>
                        <div className="space-y-1 text-sm">
                          <p className="text-slate-700"><span className="text-slate-500">Peers:</span> {b.peerSet}{b.peerCount ? ` (${b.peerCount} companies)` : ""}</p>
                          <p className="text-slate-700" data-testid="bench-citation">
                            <span className="text-slate-500">Source:</span> {b.citation.publisher}, <em>{b.citation.title}</em>, {b.citation.publicationYear}
                            {b.citation.locator ? `, ${b.citation.locator}` : ""}
                            {b.citation.url && <a href={b.citation.url} target="_blank" rel="noreferrer noopener" className="ml-1 inline-flex items-center gap-0.5 text-river-700 underline">link<ExternalLink className="h-3 w-3" /></a>}
                            {b.citation.accessedOn && <span className="text-xs text-slate-500"> · accessed {new Date(b.citation.accessedOn).toLocaleDateString("en-IN")}</span>}
                          </p>
                          {b.note && <p className="text-xs text-slate-500">{b.note}</p>}
                        </div>
                        <div className="flex items-start">
                          {b.needsSourceCheck ? (
                            <div className="space-y-1 text-right">
                              <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800 ring-1 ring-inset ring-amber-200" data-testid="bench-unchecked">
                                <TriangleAlert className="h-3 w-3" />Not yet checked against the source</span>
                              {x.canAdd && b.createdById !== x.userId && (
                                <Button size="sm" variant="outline" disabled={!!busy} onClick={() => check(b.id)} data-testid="bench-check">I found it in the source</Button>
                              )}
                            </div>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-800 ring-1 ring-inset ring-emerald-200">
                              <BadgeCheck className="h-3 w-3" />Checked against the source</span>
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </DataState>
      {adding && d.data && <AddDialog data={d.data} onClose={() => setAdding(false)} onSaved={() => { setAdding(false); d.reload(); reloadMe(); }} />}
    </div>
  );
}

type Form = {
  metricCode: string; value: string; unit: string; statistic: string; periodLabel: string; peerSet: string; peerCount: string; publisher: string; title: string;
  publicationYear: string; url: string; locator: string; accessedOn: string; note: string;
};

function AddDialog({ data, onClose, onSaved }: { data: Data; onClose: () => void; onSaved: () => void }) {
  const { run, busy, error } = useAction();
  const [f, setF] = useState<Form>({
    metricCode: "", value: "", unit: "", statistic: "MEDIAN", periodLabel: "", peerSet: "", peerCount: "", publisher: "", title: "",
    publicationYear: String(new Date().getFullYear()), url: "", locator: "", accessedOn: "", note: "",
  });
  const set = (p: Partial<Form>) => setF((x) => ({ ...x, ...p }));
  const save = () => run("save", async () => {
    await esgApi("/analytics/benchmarks", {
      method: "POST", json: {
        metricCode: f.metricCode, value: Number(f.value), unit: f.unit.trim(), statistic: f.statistic, periodLabel: f.periodLabel.trim(), peerSet: f.peerSet.trim(),
        peerCount: f.peerCount ? Number(f.peerCount) : null, publisher: f.publisher.trim(), title: f.title.trim(), publicationYear: Number(f.publicationYear),
        url: f.url.trim() || null, locator: f.locator.trim() || null, accessedOn: f.accessedOn || null, note: f.note.trim() || null,
      },
    });
    onSaved();
  });
  const text = (k: keyof Form, label: string, props: Record<string, unknown> = {}) => (
    <div><Label htmlFor={`b-${k}`}>{label}</Label><Input id={`b-${k}`} value={f[k]} onChange={(e) => set({ [k]: e.target.value } as Partial<Form>)} data-testid={`b-${k}`} {...props} /></div>
  );
  const ready = f.metricCode && f.value && f.unit && f.periodLabel.length >= 4 && f.peerSet.length >= 10 && f.publisher && f.title && (f.url || f.locator);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader><DialogTitle>Add a cited peer figure</DialogTitle>
          <DialogDescription>Enter it exactly as published. Someone else then checks it against the source.</DialogDescription></DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2"><Label>Metric</Label>
            <Select value={f.metricCode} onValueChange={(v) => set({ metricCode: v, unit: f.unit || (data.metricOptions.find((m) => m.code === v)?.unit ?? "") })} aria-label="Metric">
              {data.metricOptions.map((m) => <SelectItem key={m.code} value={m.code}>{m.label}</SelectItem>)}</Select></div>
          {text("value", "Value", { inputMode: "decimal" })}
          {text("unit", "Unit as published")}
          <div><Label>Statistic</Label><Select value={f.statistic} onValueChange={(v) => set({ statistic: v })} aria-label="Statistic">
            {data.statistics.map((s) => <SelectItem key={s.code} value={s.code}>{s.label}</SelectItem>)}</Select></div>
          {text("periodLabel", "Period it covers", { placeholder: "FY 2024-25" })}
          <div className="sm:col-span-2"><Label htmlFor="b-peerSet">Peer set</Label><Textarea id="b-peerSet" rows={2} value={f.peerSet} data-testid="b-peerSet"
            onChange={(e) => set({ peerSet: e.target.value })} placeholder="Which companies, how chosen, and on what basis" /></div>
          {text("peerCount", "Number of companies", { inputMode: "numeric" })}
          {text("publicationYear", "Year published", { inputMode: "numeric" })}
          {text("publisher", "Publisher")}
          {text("title", "Title of the publication")}
          {text("url", "Link", { placeholder: "https://" })}
          {text("locator", "Page or table", { placeholder: "Table 4, p. 23" })}
          {text("accessedOn", "Accessed on", { type: "date" })}
          <div className="sm:col-span-2"><Label htmlFor="b-note">Note</Label><Textarea id="b-note" rows={2} value={f.note} onChange={(e) => set({ note: e.target.value })} /></div>
        </div>
        <Alert><TriangleAlert /><AlertTitle>Only published figures</AlertTitle>
          <AlertDescription className="text-xs">Do not estimate a peer figure or copy one without its source. Give a link or the page and table where it is printed.</AlertDescription></Alert>
        <ActionError error={error} />
        <DialogFooter><Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={save} disabled={!!busy || !ready} data-testid="b-save">{busy ? "Saving…" : "Add"}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
