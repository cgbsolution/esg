"use client";

// F17 — peer benchmarking. The company's own figures (from the latest calculation,
// with lineage) against a peer set. Fictional peers are labelled "Sample data";
// peers can be added from a public BRSR XBRL filing (tested with a synthetic fixture).

import { useRef, useState } from "react";
import { Bar, BarChart, CartesianGrid, Cell, LabelList, ReferenceLine, XAxis, YAxis } from "recharts";
import { FileUp, Info } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { RequirePerm, useEsgMe } from "@/components/esg/esg-provider";
import { DataState, LineageValue, SampleBadge, Section, Spinner } from "@/components/esg/ui";
import { EsgApiError, esgUpload, useEsg } from "@/lib/esg/api";
import { YearsWithData } from "@/components/shell/period-control";
import { usePeriod } from "@/lib/esg/period";
import { fmtNum, fmtTick, fmtValue } from "@/lib/esg/format";
import { CitedBenchmarks } from "./cited";

type PeerVal = { peerId: string; name: string; segment: string; isDemoData: boolean; source: string; value: number };
type Metric = {
  code: string; label: string; unit: string; direction: "LOWER_IS_BETTER" | "HIGHER_IS_BETTER";
  own: { value: number | null; resultId: string | null; computable: boolean; note: string | null };
  peers: PeerVal[];
  stats: { count: number; median: number | null; min: number | null; max: number | null };
  betterThan: number | null;
};
type Bench = {
  fy: string; availableFys: string[]; yearLocked: boolean; companyName: string;
  peers: { id: string; name: string; segment: string; isDemoData: boolean; source: string; fys: string[] }[];
  metrics: Metric[];
};
type IngestResult = { peer: { id: string; name: string; isDemoData: boolean; source: string }; created: boolean; fys: string[]; metrics: { code: string; label: string; fy: string; value: number; unit: string; action: string }[]; unmappedElements: string[] };

const OWN = "#1f74a8";
/** Seeded peers carry "(DEMO)" in their stored name; the badge says it instead. */
const peerName = (n: string) => n.replace(/\s*\(DEMO\)$/i, "");
const PEER = "#93a49d";

export default function BenchmarksPage() {
  return (
    <RequirePerm perm="ESG.BENCHMARK">
      <BenchmarksMode />
    </RequirePerm>
  );
}

// With ff_analytics on, only cited, published figures are shown; the sample
// peer set below is the older screen.
function BenchmarksMode() {
  const { flag } = useEsgMe();
  return flag("ff_analytics") ? <CitedBenchmarks /> : <BenchmarksInner />;
}

function BenchmarksInner() {
  const { fy } = usePeriod();
  const st = useEsg<Bench>(fy ? `/benchmarks?fy=${encodeURIComponent(fy)}` : null);
  return (
    <div className="space-y-6">
      <PageHeader
        title="Peer benchmarks"
        description="Intensity and people metrics against listed apparel & textile peers."
        breadcrumbs={[{ label: "Peer benchmarks" }]}
      />
      {st.data && <YearsWithData years={st.data.availableFys} what="peer figures" />}
      <Alert variant="warning" size="lg" data-testid="demo-banner">
        <Info />
        <div>
          <AlertTitle className="flex items-center gap-2">The peer set is sample data <SampleBadge /></AlertTitle>
          <AlertDescription className="mt-1">
            Its companies and values are fictional, so the charts show how the comparison works, not where you stand. Add a listed peer&apos;s BRSR filing below to compare with published figures. Your own figures come from your locked calculations and link to their lineage.
          </AlertDescription>
        </div>
      </Alert>
      <DataState state={st} rows={6}>
        {(d) => (
          <>
            {!d.yearLocked && d.fy && (
              <Alert variant="info"><AlertDescription>{d.fy} is not fully locked — {d.companyName}&apos;s figures for it are provisional.</AlertDescription></Alert>
            )}
            <div className="grid gap-4 lg:grid-cols-2" data-testid="bench-charts">
              {d.metrics.map((m) => <MetricCard key={m.code} m={m} fy={d.fy} company={d.companyName} />)}
            </div>
            <PeerTable peers={d.peers} />
          </>
        )}
      </DataState>
      <IngestCard onDone={st.reload} />
    </div>
  );
}

function MetricCard({ m, fy, company }: { m: Metric; fy: string; company: string }) {
  const own = { name: company.replace(/ Ltd$/, ""), value: m.own.value, own: true };
  const rows = [own, ...m.peers.map((p) => ({ name: peerName(p.name), value: p.value, own: false }))]
    .filter((r) => r.value !== null)
    .sort((a, b) => (m.direction === "LOWER_IS_BETTER" ? (a.value as number) - (b.value as number) : (b.value as number) - (a.value as number)));
  const config: ChartConfig = { value: { label: m.unit, color: PEER } };
  const height = Math.max(180, rows.length * 30 + 40);
  return (
    <Card data-testid="bench-metric" data-code={m.code}>
      <CardHeader className="pb-2">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <CardTitle className="text-sm">{m.label}</CardTitle>
            <CardDescription className="mt-1 text-xs">{fy} · {m.unit} · {m.direction === "LOWER_IS_BETTER" ? "lower is better" : "higher is better"}</CardDescription>
          </div>
          {m.peers.some((p) => p.isDemoData) && <SampleBadge />}
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex flex-wrap items-baseline gap-x-6 gap-y-1 text-sm">
          <div>
            <span className="text-xs text-slate-500">{company}</span>
            <div className="text-lg"><LineageValue resultId={m.own.resultId} value={m.own.value} unit={m.unit} computable={m.own.computable} note={m.own.note} /></div>
          </div>
          <div>
            <span className="text-xs text-slate-500">Peer median</span>
            <div className="text-lg tabular-nums">{m.stats.median === null ? "—" : fmtValue(m.stats.median, m.unit)}</div>
          </div>
          {m.betterThan !== null && (
            <Badge className="border-slate-200 bg-slate-50 text-slate-700" data-testid="better-than">Better than {m.betterThan} of {m.stats.count} peers</Badge>
          )}
        </div>
        {rows.length > 0 ? (
          <ChartContainer config={config} className="w-full" style={{ height }} data-testid="bench-chart">
            <BarChart data={rows} layout="vertical" margin={{ left: 8, right: 48, top: 4, bottom: 4 }}>
              <CartesianGrid horizontal={false} />
              <XAxis type="number" tickLine={false} axisLine={false} tickFormatter={fmtTick} />
              <YAxis type="category" dataKey="name" width={150} tickLine={false} axisLine={false} tick={{ fontSize: 11 }} />
              <ChartTooltip cursor={{ fill: "rgba(148,163,184,0.12)" }} content={<ChartTooltipContent />} />
              {m.stats.median !== null && <ReferenceLine x={m.stats.median} stroke="#586a64" strokeDasharray="4 3" label={{ value: "median", position: "top", fontSize: 10, fill: "#586a64" }} />}
              <Bar dataKey="value" radius={[0, 4, 4, 0]} barSize={16} isAnimationActive={false}>
                {rows.map((r) => <Cell key={r.name} fill={r.own ? OWN : PEER} />)}
                <LabelList dataKey="value" position="right" formatter={(v: number) => fmtNum(v)} className="fill-slate-600 text-[10px]" />
              </Bar>
            </BarChart>
          </ChartContainer>
        ) : (
          <p className="text-sm text-slate-500">No values for {fy}.</p>
        )}
        <div className="flex items-center gap-4 text-[11px] text-slate-500">
          <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full" style={{ background: OWN }} /> {company}</span>
          <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full" style={{ background: PEER }} /> Peers</span>
        </div>
      </CardContent>
    </Card>
  );
}

function PeerTable({ peers }: { peers: Bench["peers"] }) {
  return (
    <Section title="Peer set" description="Listed apparel and textile companies. Peers marked Sample data are fictional; peers added from an XBRL filing show source XBRL.">
      <Table data-testid="peer-table">
        <TableHeader>
          <TableRow>
            <TableHead>Company</TableHead>
            <TableHead>Segment</TableHead>
            <TableHead>Source</TableHead>
            <TableHead>Years</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {peers.map((p) => (
            <TableRow key={p.id} data-testid="peer-row" data-source={p.source}>
              <TableCell className="font-medium">
                <span className="mr-2">{peerName(p.name)}</span>
                {p.isDemoData && <SampleBadge />}
              </TableCell>
              <TableCell className="text-sm">{p.segment}</TableCell>
              <TableCell><Badge className={p.source === "XBRL" ? "border-teal-200 bg-teal-50 text-teal-800" : "border-slate-200 bg-slate-50 text-slate-700"}>{p.source === "XBRL" ? "XBRL filing" : "Synthetic"}</Badge></TableCell>
              <TableCell className="text-sm">{p.fys.join(", ")}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Section>
  );
}

function IngestCard({ onDone }: { onDone: () => void }) {
  const ref = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [res, setRes] = useState<IngestResult | null>(null);
  const go = async () => {
    if (!file) return;
    setBusy(true);
    setErr(null);
    setRes(null);
    try {
      const r = await esgUpload<IngestResult>("/benchmarks/ingest", file);
      setRes(r);
      onDone();
      if (ref.current) ref.current.value = "";
      setFile(null);
    } catch (e) {
      setErr((e as EsgApiError).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base"><FileUp className="h-4 w-4 text-primary-700" /> Add a peer from a BRSR XBRL filing</CardTitle>
        <CardDescription>Upload the XBRL instance of a listed company&apos;s BRSR filing. Contexts and facts are parsed and mapped to benchmark metrics; re-uploading the same filing changes nothing.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex flex-col gap-2 sm:flex-row">
          <Input ref={ref} type="file" accept=".xml,.xbrl,application/xml,text/xml" onChange={(e) => setFile(e.target.files?.[0] ?? null)} data-testid="xbrl-file" className="sm:max-w-md" />
          <Button onClick={go} disabled={!file || busy} data-testid="xbrl-ingest">{busy && <Spinner />} Ingest filing</Button>
        </div>
        {err && <Alert variant="destructive" data-testid="xbrl-error"><AlertDescription>{err}</AlertDescription></Alert>}
        {res && (
          <Alert variant="success" size="lg" data-testid="xbrl-result">
            <div className="space-y-2">
              <AlertTitle className="flex flex-wrap items-center gap-2">
                {res.created ? "Peer added" : "Peer already known — figures checked"}: {peerName(res.peer.name)} {res.peer.isDemoData && <SampleBadge />}
              </AlertTitle>
              <AlertDescription>
                {res.metrics.map((m) => (
                  <div key={`${m.code}-${m.fy}`} className="text-sm">
                    {m.label} · {m.fy}: <span className="font-medium tabular-nums">{fmtValue(m.value, m.unit)}</span>{" "}
                    <span className="text-xs text-slate-500">({m.action.toLowerCase()})</span>
                  </div>
                ))}
                {res.unmappedElements.length > 0 && <p className="mt-1 text-xs text-slate-500">Not mapped: {res.unmappedElements.join(", ")}</p>}
              </AlertDescription>
            </div>
          </Alert>
        )}
      </CardContent>
    </Card>
  );
}
