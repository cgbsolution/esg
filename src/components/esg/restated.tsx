"use client";

// A figure that changed after its month was closed: marked where it stands, with the value first reported, and
// listed once with the reason, the approver and the date.

import Link from "next/link";
import { RotateCcw } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { fmtDate, fmtNum, groupIn } from "@/lib/esg/format";

export type RestatedCell = { was: number | null; now: number | null; changes: string[] };
export type RestatedChange = {
  id: string; fy: string; kind: string; what: string; reason: string | null; approver: string | null; requestedBy: string | null; at: string; href: string;
  figures: { resultCode: string; label: string; before: number | null; after: number | null }[];
};
export type Restated = { figures: Record<string, Record<string, RestatedCell>>; changes: RestatedChange[] };

/** Both values with as many decimals as it takes to see that they differ. */
export function pair(before: number | null, after: number | null): [string, string] {
  if (before === null || after === null) return [before === null ? "not computed" : fmtNum(before), after === null ? "not computed" : fmtNum(after)];
  for (let dp = 2; dp <= 6; dp++) {
    const a = groupIn(before, dp), b = groupIn(after, dp);
    if (a !== b) return [a, b];
  }
  return [groupIn(before, 6), groupIn(after, 6)];
}

export function RestatedMark({ cell }: { cell: RestatedCell | null | undefined }) {
  if (!cell) return null;
  return (
    <span className="mt-0.5 flex items-center justify-end gap-1 whitespace-nowrap text-xs text-orange-800" data-testid="restated-mark">
      <RotateCcw className="h-3 w-3 shrink-0" aria-hidden /> Restated, was {pair(cell.was, cell.now)[0]}
    </span>
  );
}

export function RestatedList({ r, id = "restated" }: { r: Restated | undefined; id?: string }) {
  if (!r?.changes.length) return null;
  return (
    <Card id={id} data-testid="restated-list">
      <CardHeader className="pb-2">
        <CardTitle className="text-base">Restated figures</CardTitle>
        <CardDescription>Figures that changed after their month was closed, with the value reported before. The exports carry the same list.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        {r.changes.map((c) => (
          <div key={c.id} className="space-y-2" data-testid="restated-change">
            <p className="text-sm"><Link href={c.href} className="font-medium text-river-700 hover:underline">{c.what}</Link> <span className="text-slate-500">({c.fy})</span></p>
            <p className="text-sm text-slate-600">{c.reason ?? "No reason given"}{c.approver ? `, approved by ${c.approver}` : ""} on {fmtDate(c.at)}</p>
            <details>
              <summary className="cursor-pointer text-sm text-river-700">{c.figures.length === 1 ? "1 figure moved" : `${c.figures.length} figures moved`}</summary>
              <div className="mt-2 overflow-x-auto">
                <Table>
                  <TableHeader><TableRow><TableHead>Figure</TableHead><TableHead className="text-right">Reported before</TableHead><TableHead className="text-right">Restated</TableHead></TableRow></TableHeader>
                  <TableBody>
                    {c.figures.map((f) => {
                      const [a, b] = pair(f.before, f.after);
                      return <TableRow key={f.resultCode}><TableCell className="text-sm">{f.label}</TableCell><TableCell className="text-right tabular-nums text-sm">{a}</TableCell><TableCell className="text-right tabular-nums text-sm">{b}</TableCell></TableRow>;
                    })}
                  </TableBody>
                </Table>
              </div>
            </details>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
