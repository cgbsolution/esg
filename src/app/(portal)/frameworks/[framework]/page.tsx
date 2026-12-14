"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useMemo, useState } from "react";
import { Info } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { RequirePerm } from "@/components/esg/esg-provider";
import { CoverageBadge, DataState, FySelect } from "@/components/esg/ui";
import { useEsg } from "@/lib/esg/api";
import { DisclosureHeader, FiguresTable, NarrativeBlock, type FrameworkView, type NarrativeMeta } from "../../_reporting/figures";

type Fy = { fy: string; complete: boolean };

export default function FrameworkDetailPage() {
  return (
    <RequirePerm perm="ESG.READ">
      <FrameworkDetail />
    </RequirePerm>
  );
}

function FrameworkDetail() {
  const params = useParams<{ framework: string }>();
  const fw = decodeURIComponent(String(params.framework ?? ""));
  const fys = useEsg<Fy[]>("/fys");
  const defaultFy = useMemo(() => {
    const l = fys.data ?? [];
    return [...l].reverse().find((f) => f.complete)?.fy ?? l[l.length - 1]?.fy ?? "";
  }, [fys.data]);
  const [fySel, setFy] = useState("");
  const fy = fySel || defaultFy;
  const data = useEsg<FrameworkView>(fy ? `/frameworks/${encodeURIComponent(fw)}?fy=${encodeURIComponent(fy)}` : null);
  const narr = useEsg<NarrativeMeta[]>(fy ? `/narratives?fy=${encodeURIComponent(fy)}` : null);
  const narrBySlot = useMemo(() => Object.fromEntries((narr.data ?? []).map((n) => [n.slotKey, n])), [narr.data]);
  const label = data.data?.label ?? fw;

  return (
    <div className="space-y-6">
      <PageHeader
        title={label}
        description="Disclosures of this framework mapped to the shared metric store, with comparatives. Narratives are read-only here — edit them in the BRSR workspace."
        breadcrumbs={[{ label: "Frameworks", href: "/frameworks" }, { label: label }]}
        action={(fys.data?.length ?? 0) > 0 ? <FySelect value={fy} options={(fys.data ?? []).map((f) => f.fy)} onChange={setFy} /> : undefined}
      />
      <DataState state={fys} rows={6} empty={(l) => l.length === 0}>
        {() => (
          <DataState state={data} rows={8} empty={(d) => d.rows.length === 0}>
            {(d) => {
              const latest = d.fys[d.fys.length - 1];
              return (
                <div className="space-y-4" data-testid="framework-view">
                  <Alert variant="muted">
                    <Info />
                    <AlertDescription>
                      Calculation run <span className="font-semibold tabular-nums" data-testid="run-id">{d.runId ?? "—"}</span> — the same results every framework reads.
                      Coverage: <span data-testid="cov-full">{d.coverage.FULL ?? 0}</span> fully · <span data-testid="cov-partial">{d.coverage.PARTIAL ?? 0}</span> partly ·{" "}
                      <span data-testid="cov-not">{d.coverage.NOT_COVERED ?? 0}</span> not covered.{" "}
                      {fw === "BRSR" && <Link href="/brsr" className="font-medium text-primary-700 hover:underline">Open the BRSR workspace</Link>}
                    </AlertDescription>
                  </Alert>
                  {d.rows.map((r) => (
                    <Card key={r.id} data-testid={`disclosure-${r.code}`}>
                      <CardHeader className="pb-3">
                        <DisclosureHeader row={r} flags={d.flags} />
                      </CardHeader>
                      <CardContent className="space-y-3">
                        <FiguresTable figures={r.figures} fys={d.fys} flags={d.flags} />
                        {r.figures.filter((f) => f.kind === "NARRATIVE").map((f) => (
                          <NarrativeBlock key={f.resultCode} slotKey={f.resultCode} fy={latest} cell={(f.byFy as any)[latest]} meta={narrBySlot[f.resultCode]} editable={false} />
                        ))}
                        {!r.figures.length && (
                          <div className="flex items-center gap-2 text-sm text-slate-500">
                            <CoverageBadge coverage="NOT_COVERED" /> No metric in the store answers this disclosure yet.
                          </div>
                        )}
                      </CardContent>
                    </Card>
                  ))}
                </div>
              );
            }}
          </DataState>
        )}
      </DataState>
    </div>
  );
}
