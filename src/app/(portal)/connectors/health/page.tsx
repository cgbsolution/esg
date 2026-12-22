"use client";

// Connector health and the mapping queue (WP11): whether each feed is arriving, what became of
// its rows, the rejects still open with their reasons, meter gaps, and the values a person maps
// once so the waiting rows are read again. The unit table shows how units are converted.

import Link from "next/link";
import { useState } from "react";
import { AlertTriangle, ArrowLeft, CheckCircle2, Gauge, ListChecks } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectItem } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { RequirePerm } from "@/components/esg/esg-provider";
import { DataState, EmptyState, Spinner } from "@/components/esg/ui";
import { ActionError, useAction } from "@/components/esg/core";
import {
  ConnBadge, RunCounts, n0, say, useConnMessages, type CT, type HealthItem, type HealthOut, type MetaOut, type QueueItem, type QueueOut,
  type ResolveOut, type UnitsOut,
} from "@/components/esg/connectors";
import { esgApi, useEsg } from "@/lib/esg/api";
import { fmtDateTime, groupIn } from "@/lib/esg/format";

export default function ConnectorHealthPage() {
  return (
    <RequirePerm perm="ESG.IMPORT">
      <ConnectorHealth />
    </RequirePerm>
  );
}

const monthWords = (m: string) => new Date(`${m}T00:00:00`).toLocaleDateString("en-IN", { month: "short", year: "numeric" });

function ConnectorHealth() {
  const t = useConnMessages();
  const health = useEsg<HealthOut>("/connectors/health");
  const queue = useEsg<QueueOut>("/connectors/queue");
  const [done, setDone] = useState<ResolveOut | null>(null);
  const reload = () => { health.reload(); queue.reload(); };
  return (
    <div className="space-y-5">
      <PageHeader title={t("health")} description={t("healthDesc")}
        action={<Button asChild variant="outline"><Link href="/connectors" data-testid="back-connectors"><ArrowLeft className="h-4 w-4" /> {t("title")}</Link></Button>} />
      {done && <Answered r={done} t={t} onClose={() => setDone(null)} />}
      <Card data-testid="connector-health">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base"><Gauge className="h-4 w-4 text-slate-500" aria-hidden /> {t("healthTitle")}</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <DataState state={health}>
            {(d) => !d.items.length ? <EmptyState title={t("none")} /> : (
              <Table>
                <TableHeader><TableRow>
                  <TableHead>{t("name")}</TableHead><TableHead>{t("lastRunCol")}</TableHead><TableHead>{t("in30")}</TableHead>
                  <TableHead>{t("rejectsByReason")}</TableHead>
                </TableRow></TableHeader>
                <TableBody>{d.items.map((c) => <HealthRow key={c.id} c={c} t={t} />)}</TableBody>
              </Table>
            )}
          </DataState>
        </CardContent>
      </Card>
      <Card data-testid="mapping-queue">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base"><ListChecks className="h-4 w-4 text-slate-500" aria-hidden /> {t("queueTitle")}
            {!!queue.data?.items.length && <Badge className="border-amber-200 bg-amber-50 text-amber-900" data-testid="queue-count">{t("queueCount", { n: queue.data.items.length })}</Badge>}
          </CardTitle>
          <CardDescription>{t("queueDesc")}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5 overflow-x-auto">
          <DataState state={queue}>
            {(q) => <QueueTable q={q} t={t} onDone={(r) => { setDone(r); reload(); }} />}
          </DataState>
        </CardContent>
      </Card>
      <UnitTable t={t} />
    </div>
  );
}

function HealthRow({ c, t }: { c: HealthItem; t: CT }) {
  return (
    <TableRow data-testid={`health-${c.id}`} data-name={c.name} data-open-rejects={c.openRejects} data-queue={c.queue} data-silent={c.silent ? "yes" : "no"}>
      <TableCell className="align-top">
        <Link href={`/connectors/${c.id}`} className="font-medium text-primary-700 hover:underline">{c.name}</Link>
        <span className="mt-0.5 flex flex-wrap items-center gap-1.5"><ConnBadge code={c.status} t={t} /><span className="text-xs text-slate-500">{c.family}</span></span>
        {c.silent && (
          <span className="mt-1.5 flex items-start gap-1 text-xs text-amber-900" data-testid="health-silent">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" aria-hidden /><span><span className="font-semibold">{t("silent")}:</span> {c.silent}</span>
          </span>
        )}
      </TableCell>
      <TableCell className="align-top">
        {c.lastRun ? (
          <div className="space-y-0.5">
            <div className="flex flex-wrap items-center gap-2"><ConnBadge code={c.lastRun.status} t={t} />
              <span className="text-xs text-slate-500">{fmtDateTime(c.lastRun.startedAt)} · {say(t, c.lastRun.trigger)}</span></div>
            {c.lastRun.rowsRead !== null && <RunCounts r={c.lastRun} t={t} />}
            {!!c.lastRun.rowsReplaced && <span className="block text-xs text-slate-500">{t("replaced")} {groupIn(c.lastRun.rowsReplaced)}</span>}
          </div>
        ) : <span className="text-sm text-slate-500">{t("never")}</span>}
      </TableCell>
      <TableCell className="align-top text-sm text-slate-600">
        <span className="block">{t("runsN", { n: c.last30.runs })}</span>
        {c.last30.runs > 0 && <RunCounts r={c.last30} t={t} />}
      </TableCell>
      <TableCell className="align-top">
        {c.rejectsByReason.length ? (
          <ul className="space-y-1 text-sm" data-testid="health-reasons">
            {c.rejectsByReason.map((b) => (
              <li key={b.code} data-code={b.code} data-rows={b.rows}>
                <span className="tabular-nums font-medium">{groupIn(b.rows)}</span> × {say(t, b.code)}
                {b.example && <span className="block text-xs text-slate-500">{b.example}</span>}
              </li>
            ))}
          </ul>
        ) : <span className="text-sm text-slate-500">{t("noRejects")}</span>}
        {c.queue > 0 && <span className="mt-1 block text-xs font-medium text-amber-900">{t("inQueue", { n: c.queue })}</span>}
        {c.meterGaps !== null && (
          <div className="mt-2" data-testid="health-gaps">
            <p className="text-xs font-semibold text-slate-700">{t("meterGaps")}</p>
            {c.meterGaps.length ? (
              <ul className="space-y-0.5 text-xs text-slate-600">
                {c.meterGaps.map((g) => <li key={g.id} data-meter={g.meter} data-missing={g.missing}>{g.message}</li>)}
              </ul>
            ) : <span className="text-xs text-slate-500">{t("noGaps")}</span>}
          </div>
        )}
      </TableCell>
    </TableRow>
  );
}

function fieldLabel(t: CT, f: string) {
  return f === "site" ? t("fieldSite") : f === "unit" ? t("fieldUnit") : t("fieldMetric");
}

function QueueTable({ q, t, onDone }: { q: QueueOut; t: CT; onDone: (r: ResolveOut) => void }) {
  const [open, setOpen] = useState<QueueItem | null>(null);
  return (
    <>
      {!q.items.length ? (
        <p className="flex items-center gap-2 text-sm text-slate-600" data-testid="queue-empty"><CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden /> {t("queueEmpty")}</p>
      ) : (
        <Table data-testid="queue-items">
          <TableHeader><TableRow>
            <TableHead>{t("title")}</TableHead><TableHead>{t("fieldSite")} / {t("fieldUnit")} / {t("fieldMetric")}</TableHead><TableHead>{t("reason")}</TableHead>
            <TableHead className="text-right">{t("waitingRows")}</TableHead><TableHead>{t("months")}</TableHead>{q.canResolve && <TableHead />}
          </TableRow></TableHeader>
          <TableBody>
            {q.items.map((i) => (
              <TableRow key={`${i.connectorId}|${i.field}|${i.value}`} data-testid="queue-item" data-field={i.field} data-value={i.value} data-code={i.code} data-rows={i.rows}>
                <TableCell className="text-sm">{i.connector}</TableCell>
                <TableCell><span className="text-xs text-slate-500">{fieldLabel(t, i.field)}</span><code className="block font-mono text-sm font-semibold text-slate-900">{i.value}</code></TableCell>
                <TableCell className="max-w-md text-sm text-slate-700"><span className="font-medium">{say(t, i.code)}.</span> {i.reason}</TableCell>
                <TableCell className="text-right tabular-nums">{groupIn(i.rows)}</TableCell>
                <TableCell className="text-sm">{i.months.map(monthWords).join(", ") || "—"}</TableCell>
                {q.canResolve && <TableCell><Button size="sm" onClick={() => setOpen(i)} data-testid="queue-resolve">{t("resolve")}</Button></TableCell>}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      <div>
        <p className="mb-1.5 text-sm font-semibold text-slate-800">{t("decisions")}</p>
        {!q.decisions.length ? <p className="text-sm text-slate-500">{t("noDecisions")}</p> : (
          <Table data-testid="queue-decisions">
            <TableHeader><TableRow>
              <TableHead>{t("title")}</TableHead><TableHead>{t("answer")}</TableHead><TableHead>{t("template")}</TableHead>
              <TableHead>{t("rows")}</TableHead><TableHead>{t("by")}</TableHead>
            </TableRow></TableHeader>
            <TableBody>
              {q.decisions.map((d) => (
                <TableRow key={d.id} data-testid="queue-decision" data-value={d.value} data-mapped={d.mappedTo ?? ""}>
                  <TableCell className="text-sm">{d.connector}</TableCell>
                  <TableCell className="text-sm"><code className="font-mono">{d.value}</code> → {d.mappedTo ?? (d.field === "metric" ? t("notTracked") : t("notOurs"))}
                    {d.note && <span className="block text-xs text-slate-500">{d.note}</span>}</TableCell>
                  <TableCell className="text-sm">{d.templateVersion ? `v${d.templateVersion}` : "—"}</TableCell>
                  <TableCell className="text-sm">{t("read")} {d.rowsRead} · {t("accepted")} {d.rowsAccepted}{d.rowsSkipped ? ` · ${t("skipped")} ${d.rowsSkipped}` : ""}{d.rowsStillRejected ? ` · ${t("rejected")} ${d.rowsStillRejected}` : ""}</TableCell>
                  <TableCell className="text-sm">{d.decidedBy ?? "—"}<span className="block text-xs text-slate-500">{fmtDateTime(d.decidedAt)}</span></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>
      {open && <Resolve item={open} t={t} onClose={() => setOpen(null)} onDone={(r) => { setOpen(null); onDone(r); }} />}
    </>
  );
}

const SKIP = "__skip__";

function Resolve({ item, t, onClose, onDone }: { item: QueueItem; t: CT; onClose: () => void; onDone: (r: ResolveOut) => void }) {
  const meta = useEsg<MetaOut>("/connectors/meta");
  const [to, setTo] = useState(item.field === "unit" ? item.units?.[0] ?? "" : "");
  const [kind, setKind] = useState(item.kinds?.[0] ?? "");
  const [note, setNote] = useState("");
  const act = useAction();
  const meter = item.code === "UNKNOWN_METER";

  async function save() {
    const out = await act.run("resolve", () => esgApi<ResolveOut>("/connectors/queue/resolve", {
      method: "POST",
      json: { connectorId: item.connectorId, field: item.field, value: item.value, mappedTo: to === SKIP ? null : to, kind: meter && to !== SKIP ? kind : null, note: note || null },
    }));
    if (out) onDone(out);
  }

  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-lg" data-testid="resolve-dialog">
        <DialogHeader>
          <DialogTitle>{t("resolveTitle", { value: item.value, connector: item.connector })}</DialogTitle>
          <DialogDescription>{item.reason}</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          {item.field === "site" && (
            <div className="space-y-1.5"><Label htmlFor="rq-site">{t("mapSite")}</Label>
              <Select id="rq-site" value={to} onValueChange={setTo} data-testid="resolve-site">
                <SelectItem value="" disabled>—</SelectItem>
                {(meta.data?.sites ?? []).map((s) => <SelectItem key={s.code} value={s.code}>{s.code} · {s.name}</SelectItem>)}
                <SelectItem value={SKIP}>{t("notOurs")}</SelectItem>
              </Select></div>
          )}
          {meter && to && to !== SKIP && (
            <div className="space-y-1.5"><Label htmlFor="rq-kind">{t("meterKind")}</Label>
              <Select id="rq-kind" value={kind} onValueChange={setKind} data-testid="resolve-kind">
                {(item.kinds ?? []).map((k) => <SelectItem key={k} value={k}>{say(t, `kind${k}`)}</SelectItem>)}
              </Select></div>
          )}
          {item.field === "unit" && (
            <div className="space-y-1.5"><Label htmlFor="rq-unit">{t("inUnit")}</Label>
              <Select id="rq-unit" value={to} onValueChange={setTo} data-testid="resolve-unit">
                {(item.units ?? []).map((u) => <SelectItem key={u} value={u}>{u}</SelectItem>)}
              </Select>
              {item.toUnit && <p className="text-xs text-slate-500">→ {item.toUnit}</p>}</div>
          )}
          {item.field === "metric" && (
            <div className="space-y-1.5"><Label htmlFor="rq-metric">{t("fieldMetric")}</Label>
              <Select id="rq-metric" value={to} onValueChange={setTo} data-testid="resolve-metric">
                <SelectItem value="" disabled>—</SelectItem>
                {(meta.data?.metrics ?? []).map((m) => <SelectItem key={m.code} value={m.code}>{m.name} ({m.unit})</SelectItem>)}
                <SelectItem value={SKIP}>{t("notTracked")}</SelectItem>
              </Select></div>
          )}
          <div className="space-y-1.5"><Label htmlFor="rq-note">{t("note")}</Label>
            <Input id="rq-note" value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} data-testid="resolve-note" /></div>
          <ActionError error={act.error} />
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>{t("cancel")}</Button>
          <Button onClick={save} disabled={!to || !!act.busy} data-testid="resolve-confirm">{act.busy ? <Spinner /> : <CheckCircle2 className="h-4 w-4" />} {t("save")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Answered({ r, t, onClose }: { r: ResolveOut; t: CT; onClose: () => void }) {
  return (
    <Alert variant={r.rowsStillRejected ? "warning" : "success"} data-testid="resolve-result" data-accepted={r.rowsAccepted} data-still={r.rowsStillRejected}>
      <CheckCircle2 />
      <div className="flex-1">
        <AlertTitle>{t("answerSaved", { words: r.words.charAt(0).toUpperCase() + r.words.slice(1), read: r.rowsRead, acc: r.rowsAccepted, skip: r.rowsSkipped, rej: r.rowsStillRejected })}</AlertTitle>
        <AlertDescription>
          {r.newVersion ? t("newVersion", { v: r.templateVersion }) : t("meterRegistered")}
          {r.filed.length > 0 && (
            <ul className="mt-1 space-y-0.5" data-testid="resolve-filed">
              {r.filed.map((f) => <li key={`${f.siteCode}|${f.metricCode}|${f.month}`}>{f.siteCode} · {f.metricName} · {f.period}: {say(t, f.outcome, f.outcome === "held" || f.outcome === "rejected" ? "_" : "")}{f.value !== undefined ? ` (${n0(f.value)} ${f.unit})` : ""}</li>)}
            </ul>
          )}
          {r.stillRejected.length > 0 && (
            <p className="mt-1">{t("stillRejectedFor")} {r.stillRejected.map((x) => `#${x.rowNo}: ${x.errors.map((e) => e.message).join(" ")}`).join("; ")}</p>
          )}
        </AlertDescription>
      </div>
      <Button size="sm" variant="ghost" onClick={onClose}>×</Button>
    </Alert>
  );
}

function UnitTable({ t }: { t: CT }) {
  const st = useEsg<UnitsOut>("/connectors/units");
  return (
    <Card data-testid="unit-table">
      <CardHeader className="pb-3"><CardTitle className="text-base">{t("units")}</CardTitle><CardDescription>{t("unitsDesc")}</CardDescription></CardHeader>
      <CardContent className="overflow-x-auto">
        <DataState state={st}>
          {(u) => (
            <div className="space-y-3">
              <Table>
                <TableHeader><TableRow><TableHead>{t("dimension")}</TableHead><TableHead>{t("baseUnit")}</TableHead><TableHead>{t("factor")}</TableHead></TableRow></TableHeader>
                <TableBody>
                  {u.dimensions.map((d) => (
                    <TableRow key={d.key} data-testid={`units-${d.key}`}>
                      <TableCell className="text-sm font-medium">{d.dimension}</TableCell>
                      <TableCell className="font-mono text-sm">{d.base}</TableCell>
                      <TableCell className="text-sm">
                        {d.units.map((x) => <span key={x.unit} className="mr-3 inline-block whitespace-nowrap" data-unit={x.unit}><span className="font-mono">1 {x.unit}</span> = {x.factor.toLocaleString("en-IN", { maximumFractionDigits: 9 })} {d.base}</span>)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <p className="text-sm text-slate-700" data-testid="units-ambiguous"><span className="font-semibold">{t("ambiguousUnits")}:</span>{" "}
                {Object.entries(Object.entries(u.ambiguous).reduce<Record<string, string[]>>((acc, [k, v]) => ({ ...acc, [v]: [...(acc[v] ?? []), k.toUpperCase()] }), {}))
                  .map(([v, ks]) => `${ks.join(", ")}: ${v}`).join("; ")}</p>
            </div>
          )}
        </DataState>
      </CardContent>
    </Card>
  );
}
