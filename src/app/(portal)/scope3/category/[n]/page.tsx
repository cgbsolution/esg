"use client";

// One Scope 3 category for a year: total with lineage, method share, DQI,
// emissions by method and every line item with the factor the engine chose.

import { useParams } from "next/navigation";
import { useMemo, useState } from "react";
import { PageHeader } from "@/components/page-header";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectItem } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { RequirePerm, useEsgMe } from "@/components/esg/esg-provider";
import { DataState, LineageValue } from "@/components/esg/ui";
import { DqiBadge, METHOD_COLOR, MethodBar, useS3M, type Method, type Shares } from "@/components/esg/scope3";
import { RelevanceBadge, runLabel, type Run } from "@/components/esg/scope3-v2";
import { useEsg } from "@/lib/esg/api";
import { usePeriod } from "@/lib/esg/period";
import { groupIn, groupTrim } from "@/lib/esg/format";

type Line = {
  id: string; lineKey: string; category: number; activityType: string | null; activityLabel: string | null; description: string | null; supplierName: string | null;
  materialGroup: string | null; quantity: number | null; unit: string | null; factorId: string | null; factorLabel: string | null; method: Method; tco2e: number | null;
  dqi: number | null; dqiParts: Record<string, number> | null; note: string | null;
};
type Detail = {
  fy: string; n: number; name: string; side: string; relevance: string; justification: string | null; run: Run | null; resultId: string | null; tco2e: number | null;
  note: string | null; dqi: number | null; shares: Shares; byMethod: { method: Method; label: string; lines: number; tco2e: number }[]; lineCount: number; lines: Line[];
};

export default function CategoryPage() {
  return (
    <RequirePerm perm="ESG.READ">
      <Category />
    </RequirePerm>
  );
}

function Category() {
  const { n } = useParams<{ n: string }>();
  const { fy } = usePeriod();
  const { flag } = useEsgMe();
  const t = useS3M();
  const st = useEsg<Detail>(fy && flag("ff_scope3_v2") ? `/scope3/v2/categories/${n}?fy=${encodeURIComponent(fy)}` : null);
  const [q, setQ] = useState("");
  const [method, setMethod] = useState("");
  const lines = useMemo(() => (st.data?.lines ?? []).filter((x) => (!method || x.method === method)
    && (!q || `${x.description ?? ""} ${x.supplierName ?? ""} ${x.materialGroup ?? ""} ${x.factorLabel ?? ""}`.toLowerCase().includes(q.toLowerCase()))), [st.data, q, method]);

  return (
    <div className="space-y-5">
      <DataState state={st} rows={8}>
        {(d) => (
          <>
            <PageHeader title={<span data-testid="s3-cat-title">Cat {d.n} · {d.name}</span>} description={`${d.side === "UPSTREAM" ? "Upstream" : "Downstream"} · ${d.fy} · ${runLabel(d.run)}`}
              breadcrumbs={[{ label: "Scope 3", href: `/scope3?fy=${encodeURIComponent(d.fy)}` }, { label: `Cat ${d.n}` }]} action={<RelevanceBadge v={d.relevance} />} />
            {d.justification && <p className="-mt-4 text-sm text-slate-600">{d.justification}</p>}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
              <Card className="min-w-0"><CardHeader className="pb-2"><CardDescription className="text-xs font-medium">Emissions</CardDescription>
                <CardTitle className="text-2xl" data-testid="s3-cat-total">{d.resultId ? <LineageValue resultId={d.resultId} value={d.tco2e} unit="tCO2e" computable={d.tco2e !== null} note={d.note} className="text-2xl" /> : "—"}</CardTitle></CardHeader>
                <CardContent className="text-xs text-slate-600">{groupIn(d.lineCount)} line items{d.note && d.tco2e === null ? ` · ${d.note}` : ""}</CardContent></Card>
              <Card className="min-w-0"><CardHeader className="pb-2"><CardDescription className="text-xs font-medium">Data quality</CardDescription>
                <CardTitle className="text-2xl tabular-nums">{d.dqi !== null ? groupIn(d.dqi, 2) : "—"}</CardTitle></CardHeader><CardContent><DqiBadge score={d.dqi} testId="s3-cat-dqi" /></CardContent></Card>
              <Card className="min-w-0"><CardHeader className="pb-2"><CardDescription className="text-xs font-medium">{t("methodShare")}</CardDescription></CardHeader>
                <CardContent><MethodBar shares={d.shares} testId="s3-cat-method" /></CardContent></Card>
            </div>
            {d.lineCount === 0 ? (
              <Alert variant="muted"><AlertDescription>No line item for this category in {d.fy}. Import lines from the Scope 3 page, or record why the category is not relevant.</AlertDescription></Alert>
            ) : (
              <>
                <Card>
                  <CardHeader className="pb-2"><CardTitle className="text-base">By method</CardTitle></CardHeader>
                  <CardContent>
                    <Table data-testid="s3-by-method">
                      <TableHeader><TableRow><TableHead>Method</TableHead><TableHead className="text-right">Lines</TableHead><TableHead className="text-right">tCO2e</TableHead></TableRow></TableHeader>
                      <TableBody>{d.byMethod.map((m) => (
                        <TableRow key={m.method}><TableCell className="text-sm"><span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: METHOD_COLOR[m.method] }} aria-hidden />{m.label}</span></TableCell>
                          <TableCell className="text-right tabular-nums text-sm">{groupIn(m.lines)}</TableCell><TableCell className="text-right tabular-nums text-sm">{groupTrim(m.tco2e, 3)}</TableCell></TableRow>
                      ))}</TableBody>
                    </Table>
                  </CardContent>
                </Card>
                <Card>
                  <CardHeader className="pb-2"><CardTitle className="text-base">Line items</CardTitle><CardDescription>Largest first. The factor is the one the engine selected: supplier-specific, then site, national, default.</CardDescription></CardHeader>
                  <CardContent className="space-y-3">
                    <div className="grid grid-cols-1 gap-2 sm:flex">
                      <Input aria-label="Filter lines" placeholder="Supplier, material, description or factor" value={q} onChange={(e) => setQ(e.target.value)} className="sm:w-80" data-testid="s3-line-filter" />
                      <Select aria-label="Method" value={method} onValueChange={setMethod} className="sm:w-52" data-testid="s3-line-method">
                        <SelectItem value="">All methods</SelectItem>{d.byMethod.map((m) => <SelectItem key={m.method} value={m.method}>{m.label}</SelectItem>)}
                      </Select>
                    </div>
                    <Table data-testid="s3-lines">
                      <TableHeader><TableRow><TableHead className="min-w-[220px]">Line</TableHead><TableHead className="text-right">Quantity</TableHead><TableHead className="min-w-[200px]">Factor</TableHead><TableHead>Method</TableHead><TableHead className="text-right">tCO2e</TableHead><TableHead>DQI</TableHead></TableRow></TableHeader>
                      <TableBody>
                        {lines.slice(0, 500).map((x) => (
                          <TableRow key={x.id} data-testid="s3-line" data-method={x.method}>
                            <TableCell className="text-sm">{x.supplierName ?? x.description ?? x.lineKey}<div className="text-xs text-slate-500">{[x.materialGroup, x.activityLabel, x.supplierName ? x.description : null].filter(Boolean).join(" · ")}</div></TableCell>
                            <TableCell className="whitespace-nowrap text-right tabular-nums text-sm">{x.quantity !== null ? `${groupTrim(x.quantity, 2)} ${x.unit ?? ""}` : "—"}</TableCell>
                            <TableCell className="text-xs text-slate-700">{x.factorLabel ?? <span className="text-amber-800">{x.note ?? "No factor"}</span>}</TableCell>
                            <TableCell className="whitespace-nowrap text-xs"><span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: METHOD_COLOR[x.method] }} aria-hidden />{t(x.method)}</span></TableCell>
                            <TableCell className="text-right tabular-nums text-sm">{x.tco2e !== null ? groupTrim(x.tco2e, 3) : "—"}</TableCell>
                            <TableCell className="text-xs" title={x.dqiParts ? Object.entries(x.dqiParts).map(([k, v]) => `${k} ${v}`).join(", ") : undefined}>{x.dqi !== null ? groupIn(x.dqi, 1) : "—"}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                    {lines.length > 500 && <p className="text-xs text-slate-500">Showing 500 of {groupIn(lines.length)} lines. Filter to narrow down.</p>}
                  </CardContent>
                </Card>
              </>
            )}
          </>
        )}
      </DataState>
    </div>
  );
}
