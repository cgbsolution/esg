"use client";

// WS8B — one saved scenario. Opening it recomputes the result from the stored
// inputs and checks both hashes, so a reader can see it is still what was saved.

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { Archive, ArchiveRestore, CheckCircle2, Download, TriangleAlert } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { ActionError, useAction } from "@/components/esg/core";
import { DataState, Section } from "@/components/esg/ui";
import { esgApi, esgDownload, useEsg } from "@/lib/esg/api";
import { fmtDate } from "@/lib/esg/format";
import { fmtQty, type Setup } from "../../parts";
import { describeAssumptions, type Scenario, ScenarioChart, type Series, SeriesPicker, TargetList, YearTable, short } from "../../scenario-parts";

export default function ScenarioPage() {
  const { id } = useParams<{ id: string }>();
  const sc = useEsg<Scenario>(`/analytics/scenarios/${id}`);
  const setup = useEsg<Setup>("/analytics/setup");
  const [series, setSeries] = useState<Series>("S12_LB");
  const { run, busy, error } = useAction();
  const patch = (body: Record<string, boolean>) => run("patch", async () => {
    await esgApi(`/analytics/scenarios/${id}`, { method: "PATCH", json: body });
    sc.reload();
  });
  const canEdit = !!setup.data?.canEdit;

  return (
    <div className="space-y-6">
      <DataState state={sc} rows={6}>
        {(s) => {
          const out = s.outputs!;
          return (
            <>
              <PageHeader title={s.name} breadcrumbs={[{ label: "Improve" }, { label: "Scenarios", href: "/analytics/scenarios" }, { label: s.name }]}
                description={s.description ?? undefined}
                action={<Button variant="outline" onClick={() => esgDownload(`/analytics/scenarios/${s.id}/export.csv`, "scenario.csv")} data-testid="scenario-csv">
                  <Download />Download CSV</Button>} />
              {s.reproduced ? (
                <Alert data-testid="scenario-reproduced" data-ok="yes"><CheckCircle2 className="text-emerald-700" />
                  <div><AlertTitle>Recomputed from its stored inputs: same result</AlertTitle>
                    <AlertDescription className="text-xs">Inputs hash <span className="font-mono">{short(s.inputsHash)}</span> · result hash{" "}
                      <span className="font-mono">{short(s.outputsHash)}</span> · engine version {s.engineVersion}</AlertDescription></div></Alert>
              ) : (
                <Alert variant="destructive" data-testid="scenario-reproduced" data-ok="no"><TriangleAlert />
                  <div><AlertTitle>This scenario no longer recomputes to what was saved</AlertTitle>
                    <AlertDescription>Its stored figures or inputs have changed since it was saved. Do not use it in a board paper; save it again.</AlertDescription></div></Alert>
              )}
              {s.baseRunIsLatest === false && (
                <Alert><TriangleAlert className="text-amber-700" /><AlertDescription>A newer calculation run exists for {s.baseFy}. This scenario keeps the run it was saved on; save a new one to use the newer figures.</AlertDescription></Alert>
              )}
              <div className="grid gap-4 lg:grid-cols-3">
                <Card className="lg:col-span-2"><CardContent className="space-y-1 pt-6 text-sm">
                  <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Assumptions</p>
                  <ul className="list-disc space-y-1 pl-5 text-slate-700">{describeAssumptions(s.assumptions).map((x) => <li key={x}>{x}</li>)}</ul>
                  {s.projectsUsed && s.projectsUsed.length > 0 && (
                    <p className="pt-2 text-xs text-slate-600">Projects: {s.projectsUsed.map((p) => `${p.code} ${p.name} (${fmtQty(p.annualAbatement)} ${p.abatementUnit} a year from ${p.startYear})`).join("; ")}.</p>
                  )}
                  {out.notModelled.length > 0 && <p className="text-xs text-slate-500">Water projects are listed but not modelled in emissions.</p>}
                </CardContent></Card>
                <Card><CardContent className="space-y-2 pt-6 text-sm">
                  <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Base</p>
                  <p>{s.baseFy}, run <Link className="font-mono text-river-700 underline" href="/calculations" data-testid="scenario-run-hash">{short(s.baseRunHash)}</Link></p>
                  <p className="text-xs text-slate-500">{s.createdBy ? `Saved by ${s.createdBy}` : "Sample scenario"}{s.createdAt ? ` on ${fmtDate(s.createdAt)}` : ""}</p>
                  {canEdit && (
                    <div className="space-y-2 border-t border-slate-100 pt-2">
                      <label className="flex items-center justify-between gap-2">
                        <span>Include in the board pack</span>
                        <Switch checked={s.inBoardPack} disabled={!!busy || s.archived || !s.reproduced} onCheckedChange={(v) => patch({ inBoardPack: v })}
                          aria-label="Include in the board pack" data-testid="scenario-boardpack" />
                      </label>
                      <Button variant="outline" size="sm" disabled={!!busy} onClick={() => patch({ archived: !s.archived, ...(s.archived ? {} : { inBoardPack: false }) })}
                        data-testid="scenario-archive">{s.archived ? <><ArchiveRestore />Restore</> : <><Archive />Archive</>}</Button>
                    </div>
                  )}
                  <ActionError error={error} />
                </CardContent></Card>
              </div>
              <Section title="Year by year" action={<SeriesPicker value={series} onChange={setSeries} labels={out.labels} />}>
                <Card><CardContent className="space-y-4 pt-6">
                  <ScenarioChart out={out} series={series} />
                  <TargetList out={out} />
                  <YearTable out={out} />
                </CardContent></Card>
              </Section>
            </>
          );
        }}
      </DataState>
    </div>
  );
}
