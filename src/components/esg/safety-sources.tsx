"use client";

// WP09: where each site's safety figures come from. One source per site and month: SafeOps360 (the sync), the
// monthly return from the site's incident register, or the safety import. Set for the company with site overrides,
// each from a cutover month; a change starts in an open month, so a locked month keeps its source and its figures.

import { useState } from "react";
import { Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectItem } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useToast } from "@/components/ui/toast";
import { ActionError, useAction } from "@/components/esg/core";
import { DataState, Spinner } from "@/components/esg/ui";
import { esgApi, useEsg } from "@/lib/esg/api";
import { fmtMonth } from "@/lib/esg/format";

export type SourceRow = { id: string; scope: "COMPANY" | "SITE"; plantId: string | null; siteCode: string | null; source: string; label: string; fromMonth: string; note: string | null; setBy: string | null; setAt: string | null };
export type SafetySite = { plantId: string; code: string; name: string; source: string; label: string; fromMonth: string | null; scope: string; next: { source: string; label: string; fromMonth: string } | null };
export type SafetyOverview = {
  default: string; defaultLabel: string; rows: SourceRow[]; sites: SafetySite[]; sources: { code: string; label: string }[]; openMonths: string[];
  lockedThrough: string | null; safeops360: boolean; categories: string[]; importColumns: string[]; canConfigure: boolean; canEnter: boolean; canImport: boolean;
};

export const SOURCE_TONE: Record<string, string> = {
  SAFEOPS360: "border-sky-200 bg-sky-50 text-sky-800", MANUAL: "border-emerald-200 bg-emerald-50 text-emerald-800", IMPORT: "border-violet-200 bg-violet-50 text-violet-800",
};
export const SHORT: Record<string, string> = { SAFEOPS360: "SafeOps360", MANUAL: "Monthly return", IMPORT: "Safety import" };

export function SourceBadge({ source }: { source: string }) {
  return <Badge className={SOURCE_TONE[source] ?? "border-slate-200 bg-slate-50 text-slate-700"} data-source={source}>{SHORT[source] ?? source}</Badge>;
}

/** The company's sources and each site's source now; administrators add or remove a source from an open month. */
export function SafetySources({ data, onChanged }: { data?: SafetyOverview; onChanged?: () => void }) {
  const own = useEsg<SafetyOverview>(data ? null : "/safety");
  const d = data ?? own.data;
  const reload = () => { own.reload(); onChanged?.(); };
  if (!d) return <DataState state={own} rows={4}>{() => null}</DataState>;
  return (
    <Card data-testid="safety-sources">
      <CardHeader className="pb-3">
        <CardTitle className="text-base">Where safety figures come from</CardTitle>
        <CardDescription>
          Each site-month has one source, so no month is counted twice. Rates such as LTIFR are always worked out in the portal from the counts and the hours.
          {d.lockedThrough && <> Months up to {fmtMonth(d.lockedThrough)} are locked and keep their source.</>}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="overflow-x-auto">
          <Table data-testid="safety-site-sources">
            <TableHeader>
              <TableRow><TableHead>Site</TableHead><TableHead>Source now</TableHead><TableHead>Since</TableHead><TableHead>Next change</TableHead></TableRow>
            </TableHeader>
            <TableBody>
              {d.sites.map((s) => (
                <TableRow key={s.plantId} data-testid="safety-site-row" data-site={s.code} data-source={s.source}>
                  <TableCell className="whitespace-nowrap"><span className="font-medium">{s.code}</span> <span className="text-slate-500">{s.name}</span></TableCell>
                  <TableCell><SourceBadge source={s.source} /></TableCell>
                  <TableCell className="whitespace-nowrap text-sm text-slate-600">{s.fromMonth ? fmtMonth(s.fromMonth) : "always"}{s.scope === "SITE" && " (this site)"}</TableCell>
                  <TableCell className="text-sm text-slate-600">{s.next ? <>{SHORT[s.next.source]} from {fmtMonth(s.next.fromMonth)}</> : "—"}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        <div>
          <p className="mb-1 text-sm font-medium">Settings</p>
          <ul className="divide-y divide-slate-100 rounded-md border border-slate-200" data-testid="safety-source-rows">
            {d.rows.length === 0 && <li className="px-3 py-2 text-sm text-slate-600">None set: every site uses {d.defaultLabel.toLowerCase()}.</li>}
            {d.rows.map((r) => <SourceItem key={r.id} r={r} canRemove={d.canConfigure && (!d.lockedThrough || r.fromMonth > d.lockedThrough)} onRemoved={reload} />)}
          </ul>
        </div>
        {d.canConfigure && <AddSource d={d} onSaved={reload} />}
      </CardContent>
    </Card>
  );
}

function SourceItem({ r, canRemove, onRemoved }: { r: SourceRow; canRemove: boolean; onRemoved: () => void }) {
  const act = useAction();
  async function remove() {
    if (await act.run("rm", () => esgApi(`/safety/sources/${r.id}`, { method: "DELETE" }))) onRemoved();
  }
  return (
    <li className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm" data-testid="safety-source-row" data-scope={r.scope} data-source={r.source} data-from={r.fromMonth.slice(0, 7)}>
      <span className="flex flex-wrap items-center gap-2">
        <span className="font-medium">{r.scope === "COMPANY" ? "Every site" : r.siteCode}</span>
        <SourceBadge source={r.source} />
        <span className="text-slate-600">from {fmtMonth(r.fromMonth)}</span>
        {r.note && <span className="text-slate-500">— {r.note}</span>}
      </span>
      <span className="flex items-center gap-2 text-xs text-slate-500">
        {r.setBy && <>set by {r.setBy}</>}
        {canRemove && <Button variant="ghost" size="sm" onClick={remove} disabled={!!act.busy} aria-label="Remove this source" data-testid="safety-source-remove"><Trash2 className="h-4 w-4" /></Button>}
      </span>
      <ActionError error={act.error} title="Not removed" />
    </li>
  );
}

function AddSource({ d, onSaved }: { d: SafetyOverview; onSaved: () => void }) {
  const act = useAction();
  const { toast } = useToast();
  const first = d.openMonths[0]?.slice(0, 7) ?? "";
  const [scope, setScope] = useState("COMPANY");
  const [source, setSource] = useState(d.sources[0]?.code ?? "MANUAL");
  const [from, setFrom] = useState(first);
  const [note, setNote] = useState("");
  async function save() {
    const r = await act.run("save", () => esgApi<SourceRow & { tasks: number }>("/safety/sources", { method: "PUT", json: { scope, source, fromMonth: from, note: note || null } }));
    if (r) {
      toast({ title: "Safety source saved", description: r.tasks ? `${r.tasks} monthly safety tasks created for the sites concerned.` : undefined, variant: "success" });
      setNote("");
      onSaved();
    }
  }
  return (
    <div className="space-y-3 rounded-md border border-slate-200 p-3" data-testid="safety-source-form">
      <p className="text-sm font-medium">Change a source</p>
      <div className="grid gap-3 sm:grid-cols-4">
        <div className="space-y-1.5" data-testid="safety-source-scope">
          <Label htmlFor="ss-scope">For</Label>
          <Select value={scope} onValueChange={setScope} id="ss-scope">
            <SelectItem value="COMPANY">Every site</SelectItem>
            {d.sites.map((s) => <SelectItem key={s.plantId} value={s.plantId}>{s.code} only</SelectItem>)}
          </Select>
        </div>
        <div className="space-y-1.5" data-testid="safety-source-source">
          <Label htmlFor="ss-source">Source</Label>
          <Select value={source} onValueChange={setSource} id="ss-source">
            {d.sources.map((s) => <SelectItem key={s.code} value={s.code}>{s.label}</SelectItem>)}
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="ss-from">From (cutover month)</Label>
          <Input id="ss-from" type="month" value={from} min={first} onChange={(e) => setFrom(e.target.value)} data-testid="safety-source-from" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="ss-note">Note</Label>
          <Input id="ss-note" value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} placeholder="Why" />
        </div>
      </div>
      <Button onClick={save} disabled={!!act.busy || !from} data-testid="safety-source-save">{act.busy ? <Spinner /> : null} Save</Button>
      <ActionError error={act.error} title="Not saved" />
    </div>
  );
}
