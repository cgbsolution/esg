"use client";

// The company audit trail: every change, sign-in, decision and export, newest first. The filters live in the
// address, so an auditor can be sent a link to exactly these rows; the CSV takes the same filters.

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Download, ShieldCheck } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectItem } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { RequirePerm, useEsgMe } from "@/components/esg/esg-provider";
import { ActionError, useAction } from "@/components/esg/core";
import { DataState, EmptyState, Spinner } from "@/components/esg/ui";
import { Changes, EntryHistory, fieldLabel, type AuditRow } from "@/components/esg/history";
import { esgApi, esgDownload, useEsg } from "@/lib/esg/api";
import { actionLabel, fmtDateTime, fmtMonth, groupIn, roleLabel, shortHash } from "@/lib/esg/format";

type Options = { users: { id: string; name: string }[]; entities: string[]; actions: string[]; from: string | null; to: string | null };
type Page = { total: number; limit: number; offset: number; items: AuditRow[] };
type Check = { ok: boolean; rows: number; changed: string[]; changedCount: number; orphans: string[]; orphanCount: number; together: number; checkedAt: string };

const KEYS = ["user", "action", "entity", "entityId", "plantId", "month", "fy", "since", "until"] as const;
type Key = (typeof KEYS)[number];
const SIZE = 50;

/** "EsgActivityRecord" is an entry to the reader, not a table name. */
const ENTITY: Record<string, string> = {
  EsgActivityRecord: "Entry", EsgDataTask: "Task", EsgEvidence: "File", EsgEntryAnomaly: "Entry flag", EsgDataQualityIssue: "Data issue", EsgPeriod: "Month", EsgRestatement: "Restatement",
  EsgDocument: "Bill", EsgFactor: "Factor", EmissionFactorSet: "Factor set", EsgCalcRun: "Calculation", EsgNarrative: "BRSR text", EsgSocialForm: "Social form", TmpEmployee: "User", User: "User",
};
const KIND: Record<string, string> = { EsgActivityRecord: "record", EsgDataTask: "task", EsgRestatement: "restatement", EsgDataQualityIssue: "issue", EsgDocument: "document" };
const entityLabel = (e: string) => ENTITY[e] ?? fieldLabel(e.replace(/^Esg/, ""));

export default function AuditPage() {
  return (
    <RequirePerm perm="ESG.AUDIT">
      <Suspense>
        <AuditTrail />
      </Suspense>
    </RequirePerm>
  );
}

function AuditTrail() {
  const { me } = useEsgMe();
  const router = useRouter();
  const sp = useSearchParams();
  const f = Object.fromEntries(KEYS.map((k) => [k, sp.get(k) ?? ""])) as Record<Key, string>;
  const page = Math.max(0, Number(sp.get("page") ?? 0) || 0);
  const filters = new URLSearchParams(KEYS.filter((k) => f[k]).map((k) => [k, f[k]]));
  const opts = useEsg<Options>("/audit/options");
  const st = useEsg<Page>(`/audit?${filters}${filters.size ? "&" : ""}limit=${SIZE}&offset=${page * SIZE}`);
  const act = useAction();
  const [check, setCheck] = useState<Check | null>(null);

  const go = (q: URLSearchParams) => router.replace(`/audit${q.size ? `?${q}` : ""}`, { scroll: false });
  const set = (k: Key) => (v: string) => {
    const q = new URLSearchParams(filters);
    if (v) q.set(k, v); else q.delete(k);
    if (k === "month" && v) q.delete("fy");
    if (k === "fy" && v) q.delete("month");
    go(q);
  };
  const turn = (n: number) => {
    const q = new URLSearchParams(filters);
    if (n) q.set("page", String(n));
    go(q);
  };
  const verify = async () => { const r = await act.run("verify", () => esgApi<Check>("/audit/verify")); if (r) setCheck(r); };

  return (
    <div className="space-y-5">
      <PageHeader title="Audit trail" description="Every change, decision, sign-in and export, with who did it, when, and the value before and after. Nothing here can be edited or removed."
        breadcrumbs={[{ label: "Report", href: "/reports" }, { label: "Audit trail" }]}
        action={<>
          <Button variant="outline" onClick={verify} disabled={!!act.busy} data-testid="audit-verify">{act.busy === "verify" ? <Spinner /> : <ShieldCheck className="h-4 w-4" />} Check the log</Button>
          <Button variant="outline" onClick={() => act.run("csv", () => esgDownload(`/audit/export.csv${filters.size ? `?${filters}` : ""}`, "audit-trail.csv"))} disabled={!!act.busy || !st.data?.total} data-testid="audit-csv">
            {act.busy === "csv" ? <Spinner /> : <Download className="h-4 w-4" />} Export CSV
          </Button>
        </>} />
      <ActionError error={act.error} />
      {check && (
        <Alert variant={check.ok ? "success" : "destructive"} data-testid="audit-check">
          <ShieldCheck />
          <div>
            <AlertTitle>{check.ok ? `All ${groupIn(check.rows)} rows are unchanged` : `${groupIn(check.changedCount + check.orphanCount)} of ${groupIn(check.rows)} rows do not match`}</AlertTitle>
            <AlertDescription>
              Each row carries a fingerprint of itself and of the row before it. Checked {fmtDateTime(check.checkedAt)}.
              {check.changedCount > 0 && ` ${groupIn(check.changedCount)} rows were changed after they were written.`}
              {check.orphanCount > 0 && ` ${groupIn(check.orphanCount)} rows point to a row that is no longer there.`}
              {check.together > 0 && ` ${groupIn(check.together)} rows were written at the same instant as another and share the row before them; their own content is unchanged.`}
            </AlertDescription>
          </div>
        </Alert>
      )}
      <Card>
        <CardContent className="grid gap-3 pt-6 sm:grid-cols-2 lg:grid-cols-4">
          <Field id="audit-user" label="User">
            <Select id="audit-user" aria-label="User" value={f.user} onValueChange={set("user")} data-testid="audit-user">
              <SelectItem value="">Everyone</SelectItem>
              {(opts.data?.users ?? []).map((u) => <SelectItem key={u.id} value={u.id}>{u.name}</SelectItem>)}
            </Select>
          </Field>
          <Field id="audit-action" label="Action">
            <Select id="audit-action" aria-label="Action" value={f.action} onValueChange={set("action")} data-testid="audit-action">
              <SelectItem value="">All actions</SelectItem>
              {(opts.data?.actions ?? []).map((a) => <SelectItem key={a} value={a}>{actionLabel(a)}</SelectItem>)}
            </Select>
          </Field>
          <Field id="audit-entity" label="Type">
            <Select id="audit-entity" aria-label="Type" value={f.entity} onValueChange={set("entity")} data-testid="audit-entity">
              <SelectItem value="">All types</SelectItem>
              {(opts.data?.entities ?? []).map((e) => <SelectItem key={e} value={e}>{entityLabel(e)}</SelectItem>)}
            </Select>
          </Field>
          <Field id="audit-site" label="Site">
            <Select id="audit-site" aria-label="Site" value={f.plantId} onValueChange={set("plantId")} data-testid="audit-site">
              <SelectItem value="">All sites</SelectItem>
              {me.sites.map((s) => <SelectItem key={s.id} value={s.id}>{s.code} · {s.name}</SelectItem>)}
            </Select>
          </Field>
          <Field id="audit-fy" label="Reporting year">
            <Select id="audit-fy" aria-label="Reporting year" value={f.fy} onValueChange={set("fy")} data-testid="audit-fy">
              <SelectItem value="">Any year</SelectItem>
              {[...new Set(me.periods.map((x) => x.fy))].sort().reverse().map((y) => <SelectItem key={y} value={y}>{y}</SelectItem>)}
            </Select>
          </Field>
          <Field id="audit-month" label="Reporting month"><Input id="audit-month" type="month" value={f.month} onChange={(e) => set("month")(e.target.value)} data-testid="audit-month" /></Field>
          <Field id="audit-since" label="Done from"><Input id="audit-since" type="date" value={f.since} max={f.until || undefined} onChange={(e) => set("since")(e.target.value)} data-testid="audit-since" /></Field>
          <Field id="audit-until" label="Done until"><Input id="audit-until" type="date" value={f.until} min={f.since || undefined} onChange={(e) => set("until")(e.target.value)} data-testid="audit-until" /></Field>
          {filters.size > 0 && (
            <div className="flex flex-wrap items-center gap-3 text-sm text-slate-600 sm:col-span-2 lg:col-span-4">
              {f.entityId && <span>One item only: <span className="font-mono text-xs">{shortHash(f.entityId)}</span></span>}
              <Button variant="ghost" size="sm" onClick={() => go(new URLSearchParams())} data-testid="audit-clear">Clear filters</Button>
            </div>
          )}
        </CardContent>
      </Card>
      <DataState state={st} rows={8}>
        {(d) => d.items.length === 0 ? (
          // an entry loaded before the log began has no rows of its own: the ledger still knows who entered and approved it
          f.entityId && KIND[f.entity] ? <EntryHistory kind={KIND[f.entity]} id={f.entityId} /> : <EmptyState title="No rows match these filters" description="Change or clear the filters." />
        ) : (
          <Card>
            <CardContent className="space-y-3 pt-6">
              <p className="text-sm text-slate-600" data-testid="audit-total">{groupIn(d.total)} rows</p>
              <div className="overflow-x-auto">
                <Table data-testid="audit-table">
                  <TableHeader><TableRow><TableHead>When</TableHead><TableHead>Who</TableHead><TableHead>What</TableHead><TableHead>Where</TableHead><TableHead className="min-w-[260px]">Before and after</TableHead></TableRow></TableHeader>
                  <TableBody>
                    {d.items.map((r) => <Row key={r.id} r={r} onOne={() => { if (r.entityId) go(new URLSearchParams({ entity: r.entity, entityId: r.entityId })); }} />)}
                  </TableBody>
                </Table>
              </div>
              <div className="flex items-center justify-between gap-3 text-sm text-slate-600">
                <span>{groupIn(d.offset + 1)} to {groupIn(d.offset + d.items.length)} of {groupIn(d.total)}</span>
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" onClick={() => turn(page - 1)} disabled={page === 0} data-testid="audit-prev">Newer</Button>
                  <Button variant="outline" size="sm" onClick={() => turn(page + 1)} disabled={d.offset + d.items.length >= d.total} data-testid="audit-next">Older</Button>
                </div>
              </div>
            </CardContent>
          </Card>
        )}
      </DataState>
    </div>
  );
}

function Field({ id, label, children }: { id: string; label: string; children: React.ReactNode }) {
  return <div className="space-y-1.5"><Label htmlFor={id}>{label}</Label>{children}</div>;
}

function Row({ r, onOne }: { r: AuditRow; onOne: () => void }) {
  return (
    <TableRow data-testid="audit-row" data-action={r.action} data-entity={r.entity} className="align-top">
      <TableCell className="whitespace-nowrap text-sm">{fmtDateTime(r.at)}{r.hash && <div className="font-mono text-[11px] text-slate-500" title={r.hash}>{shortHash(r.hash)}</div>}</TableCell>
      <TableCell className="text-sm">{r.actor ?? "System"}<div className="text-xs text-slate-500">{[r.role ? roleLabel(r.role) : null, r.ip].filter(Boolean).join(" · ")}</div></TableCell>
      <TableCell className="text-sm"><span className="font-medium text-slate-900">{actionLabel(r.action)}</span>
        <div className="text-xs text-slate-600">{entityLabel(r.entity)}{r.name ? ` · ${r.name}` : ""}</div>
        {r.entityId && <button type="button" onClick={onOne} className="text-xs text-river-700 hover:underline" data-testid="audit-one">Only this item</button>}
      </TableCell>
      <TableCell className="whitespace-nowrap text-sm" title={r.site ?? undefined}>{r.siteCode ?? "—"}{r.month && <div className="text-xs text-slate-500">{fmtMonth(r.month)}</div>}</TableCell>
      <TableCell><Changes row={r} empty="empty" />{r.reason && <p className="mt-0.5 break-words text-sm text-slate-600"><span className="text-slate-500">Reason: </span>{r.reason}</p>}</TableCell>
    </TableRow>
  );
}
