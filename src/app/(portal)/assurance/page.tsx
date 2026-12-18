"use client";

// F15 (internal side) — assessor engagements, the query log, answers and export.

import { useMemo, useState } from "react";
import { Download, MessageSquareReply, Plus, ShieldCheck, XCircle } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectItem } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { RequirePerm } from "@/components/esg/esg-provider";
import { DataState, EmptyState, Section, Spinner, StatusBadge } from "@/components/esg/ui";
import { EsgApiError, esgApi, esgDownload, useEsg } from "@/lib/esg/api";
import { fmtDate } from "@/lib/esg/format";
import { type AssuranceQuery, type Engagement, ENGAGEMENT_TYPES, Field, QueryStatusBadge, Thread, engagementTypeLabel } from "../_assurance/shared";
import Link from "next/link";

type Assessor = { id: string; name: string; email: string; firm: string };

export default function AssurancePage() {
  return (
    <RequirePerm perm="ESG.ASSURANCE_MANAGE">
      <AssuranceInner />
    </RequirePerm>
  );
}

function AssuranceInner() {
  const engagements = useEsg<Engagement[]>("/assurance/engagements");
  const [engFilter, setEngFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const qs = useMemo(() => {
    const p = new URLSearchParams();
    if (engFilter) p.set("engagementId", engFilter);
    if (statusFilter) p.set("status", statusFilter);
    const s = p.toString();
    return `/assurance/queries${s ? `?${s}` : ""}`;
  }, [engFilter, statusFilter]);
  const queries = useEsg<AssuranceQuery[]>(qs);
  const [creating, setCreating] = useState(false);
  const [answering, setAnswering] = useState<AssuranceQuery | null>(null);
  const [closing, setClosing] = useState<AssuranceQuery | null>(null);
  const [exportErr, setExportErr] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  const reloadAll = () => {
    engagements.reload();
    queries.reload();
  };

  const [engErr, setEngErr] = useState<string | null>(null);
  const patchEngagement = async (e: Engagement, json: { status?: string; assuranceLevel?: string }) => {
    setEngErr(null);
    try {
      await esgApi(`/assurance/engagements/${e.id}`, { method: "PATCH", json });
    } catch (x) {
      setEngErr((x as EsgApiError).message);
    }
    engagements.reload();
  };
  const toggleEngagement = (e: Engagement) => patchEngagement(e, { status: e.status === "ACTIVE" ? "CLOSED" : "ACTIVE" });

  const exportCsv = async () => {
    setExportErr(null);
    setExporting(true);
    try {
      await esgDownload(`/assurance/queries/export.csv${engFilter ? `?engagementId=${engFilter}` : ""}`, "assurance-query-log.csv");
    } catch (e) {
      setExportErr((e as Error).message);
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Assurance"
        description="Engagements with external assessors, their queries on locked figures, and your answers. Assessors see locked financial years only, read-only."
        breadcrumbs={[{ label: "Assurance" }]}
        action={
          <Button onClick={() => setCreating(true)} data-testid="new-engagement">
            <Plus className="h-4 w-4" /> New engagement
          </Button>
        }
      />

      <Section title="Engagements" description="Who may see which financial year. An engagement only opens once all 12 months of its FY are locked. BRSR Core can be assured or assessed: set the type on each engagement.">
        {engErr && <Alert variant="destructive" className="mb-3"><AlertDescription>{engErr}</AlertDescription></Alert>}
        <DataState state={engagements} empty={(d) => d.length === 0} rows={3}>
          {(rows) => (
            <Table data-testid="engagements-table">
              <TableHeader>
                <TableRow>
                  <TableHead>Engagement</TableHead>
                  <TableHead>Firm</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>FY</TableHead>
                  <TableHead>Assessors</TableHead>
                  <TableHead>Queries</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((e) => (
                  <TableRow key={e.id} data-testid="engagement-row" data-fy={e.fy}>
                    <TableCell className="font-medium">
                      {e.name}
                      <div className="text-xs text-slate-500">Created {fmtDate(e.createdAt)}{e.createdBy ? ` by ${e.createdBy}` : ""}</div>
                    </TableCell>
                    <TableCell>{e.firmName}</TableCell>
                    <TableCell>
                      <Select value={e.assuranceLevel} onValueChange={(v) => v !== e.assuranceLevel && patchEngagement(e, { assuranceLevel: v })}
                        className="w-48" aria-label={`Engagement type for ${e.name}`} data-testid="engagement-type">
                        {ENGAGEMENT_TYPES.map((t) => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}
                        {!ENGAGEMENT_TYPES.some((t) => t.value === e.assuranceLevel) && <SelectItem value={e.assuranceLevel}>{engagementTypeLabel(e.assuranceLevel)}</SelectItem>}
                      </Select>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-col gap-1">
                        <span>{e.fy}</span>
                        {e.fyLocked ? <StatusBadge status="LOCKED" label="All months locked" /> : <Badge className="border-amber-200 bg-amber-50 text-amber-900">Not locked — hidden from assessor</Badge>}
                      </div>
                    </TableCell>
                    <TableCell className="text-sm">{e.assessors.map((a) => a.name).join(", ") || "—"}</TableCell>
                    <TableCell className="text-sm">
                      <span className="font-semibold text-amber-800">{e.queryCounts.OPEN}</span> open · {e.queryCounts.ANSWERED} answered · {e.queryCounts.CLOSED} closed
                    </TableCell>
                    <TableCell><StatusBadge status={e.status === "ACTIVE" ? "APPROVED" : "SUPERSEDED"} label={e.status === "ACTIVE" ? "Active" : "Closed"} /></TableCell>
                    <TableCell className="text-right">
                      <Button size="sm" variant="outline" onClick={() => toggleEngagement(e)}>{e.status === "ACTIVE" ? "Close" : "Reopen"}</Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </DataState>
      </Section>

      <Section
        title="Query log"
        description="Questions raised by assessors on individual figures. Answer them here; the full thread is exportable for the assurance file."
        action={
          <Button variant="outline" onClick={exportCsv} disabled={exporting} data-testid="export-csv">
            {exporting ? <Spinner /> : <Download className="h-4 w-4" />} Export CSV
          </Button>
        }
      >
        <div className="mb-4 flex flex-col gap-3 sm:flex-row">
          <Select value={engFilter} onValueChange={setEngFilter} className="sm:w-80" aria-label="Engagement">
            <SelectItem value="">All engagements</SelectItem>
            {(engagements.data ?? []).map((e) => <SelectItem key={e.id} value={e.id}>{e.name}</SelectItem>)}
          </Select>
          <Select value={statusFilter} onValueChange={setStatusFilter} className="sm:w-48" aria-label="Status">
            <SelectItem value="">All statuses</SelectItem>
            <SelectItem value="OPEN">Open</SelectItem>
            <SelectItem value="ANSWERED">Answered</SelectItem>
            <SelectItem value="CLOSED">Closed</SelectItem>
          </Select>
        </div>
        {exportErr && <Alert variant="destructive" className="mb-3"><AlertDescription>{exportErr}</AlertDescription></Alert>}
        <DataState state={queries} rows={3}>
          {(rows) =>
            rows.length === 0 ? (
              <EmptyState title="No queries yet" description="When an assessor raises a query on a figure it appears here." icon={<ShieldCheck className="h-8 w-8" />} />
            ) : (
              <div className="space-y-3">
                {rows.map((q) => (
                  <Card key={q.id} data-testid="query-card" data-query-id={q.id} data-status={q.status}>
                    <CardHeader className="flex flex-col gap-2 space-y-0 pb-3 sm:flex-row sm:items-start sm:justify-between">
                      <div>
                        <CardTitle className="text-sm">
                          {q.label} <span className="font-normal text-slate-500">· {q.fy}</span>
                        </CardTitle>
                        <p className="mt-1 text-xs text-slate-500">
                          {q.engagementName} · raised by {q.raisedBy ?? "assessor"} on {fmtDate(q.createdAt)}
                          {q.resultId && (
                            <> · <Link href={`/lineage/${q.resultId}`} className="text-primary-700 hover:underline" data-testid="query-lineage">View lineage</Link></>
                          )}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <QueryStatusBadge status={q.status} />
                        {q.status !== "CLOSED" && (
                          <>
                            <Button size="sm" onClick={() => setAnswering(q)} data-testid="answer-btn">
                              <MessageSquareReply className="h-3.5 w-3.5" /> Answer
                            </Button>
                            <Button size="sm" variant="outline" onClick={() => setClosing(q)} data-testid="close-btn">
                              <XCircle className="h-3.5 w-3.5" /> Close
                            </Button>
                          </>
                        )}
                      </div>
                    </CardHeader>
                    <CardContent className="pt-0">
                      <Thread entries={q.thread} />
                    </CardContent>
                  </Card>
                ))}
              </div>
            )
          }
        </DataState>
      </Section>

      <CreateEngagementDialog open={creating} onOpenChange={setCreating} onCreated={reloadAll} />
      <ReplyDialog
        query={answering}
        title="Answer query"
        actionLabel="Send answer"
        placeholder="Explain the figure, its source records and method. Link evidence by name where helpful."
        path={(q) => `/assurance/queries/${q.id}/answer`}
        field="text"
        onClose={() => setAnswering(null)}
        onDone={reloadAll}
      />
      <ReplyDialog
        query={closing}
        title="Close query"
        actionLabel="Close query"
        placeholder="Optional closing note (e.g. 'Assessor confirmed — no adjustment needed')."
        path={(q) => `/assurance/queries/${q.id}/close`}
        field="note"
        optional
        onClose={() => setClosing(null)}
        onDone={reloadAll}
      />
    </div>
  );
}

function ReplyDialog({ query, title, actionLabel, placeholder, path, field, optional, onClose, onDone }: {
  query: AssuranceQuery | null; title: string; actionLabel: string; placeholder: string; path: (q: AssuranceQuery) => string;
  field: "text" | "note"; optional?: boolean; onClose: () => void; onDone: () => void;
}) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const submit = async () => {
    if (!query) return;
    setBusy(true);
    setErr(null);
    try {
      await esgApi(path(query), { method: "POST", json: { [field]: text.trim() || undefined } });
      setText("");
      onClose();
      onDone();
    } catch (e) {
      setErr((e as EsgApiError).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog open={!!query} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {query && <DialogDescription>{query.label} · {query.fy} · {query.engagementName}</DialogDescription>}
        </DialogHeader>
        {query && <Thread entries={query.thread} />}
        <Textarea value={text} onChange={(e) => setText(e.target.value)} rows={5} placeholder={placeholder} data-testid="reply-text" />
        {err && <Alert variant="destructive"><AlertDescription>{err}</AlertDescription></Alert>}
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={submit} disabled={busy || (!optional && !text.trim())} data-testid="reply-submit">
            {busy && <Spinner />} {actionLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function CreateEngagementDialog({ open, onOpenChange, onCreated }: { open: boolean; onOpenChange: (o: boolean) => void; onCreated: () => void }) {
  const assessors = useEsg<Assessor[]>(open ? "/assurance/assessors" : null);
  const fys = useEsg<{ fy: string; complete: boolean }[]>(open ? "/fys" : null);
  const [name, setName] = useState("");
  const [firm, setFirm] = useState("");
  const [level, setLevel] = useState("REASONABLE");
  const [fy, setFy] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const fyOptions = fys.data ?? [];
  const activeFy = fy || [...fyOptions].reverse().find((f) => f.complete)?.fy || fyOptions[fyOptions.length - 1]?.fy || "";
  const fyInfo = fyOptions.find((f) => f.fy === activeFy);

  const submit = async () => {
    setBusy(true);
    setErr(null);
    try {
      await esgApi("/assurance/engagements", { method: "POST", json: { name: name.trim(), firmName: firm.trim(), assuranceLevel: level, fy: activeFy, assessorUserIds: picked } });
      setName("");
      setFirm("");
      setPicked([]);
      onOpenChange(false);
      onCreated();
    } catch (e) {
      setErr((e as EsgApiError).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>New assessor engagement</DialogTitle>
          <DialogDescription>Named assessors get read-only access to the BRSR Core figures, lineage and evidence of the chosen FY, once all its months are locked.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          <Field label="Engagement name" htmlFor="eng-name">
            <Input id="eng-name" value={name} onChange={(e) => setName(e.target.value)} placeholder={`BRSR Core ${engagementTypeLabel(level).toLowerCase()} ${activeFy || "FY 2025-26"}`} data-testid="eng-name" />
          </Field>
          <Field label="Assurance firm" htmlFor="eng-firm">
            <Input id="eng-firm" value={firm} onChange={(e) => setFirm(e.target.value)} placeholder="Firm name" data-testid="eng-firm" />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Engagement type" hint="BRSR Core can be assured or assessed. You can change this later.">
              <Select value={level} onValueChange={setLevel} aria-label="Engagement type" data-testid="eng-type">
                {ENGAGEMENT_TYPES.map((t) => <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>)}
              </Select>
            </Field>
            <Field label="Financial year" hint={fyInfo ? (fyInfo.complete ? "All 12 months locked." : "Not fully locked — the assessor sees nothing until it is.") : undefined}>
              <Select value={activeFy} onValueChange={setFy} aria-label="Financial year" data-testid="eng-fy">
                {fyOptions.map((f) => <SelectItem key={f.fy} value={f.fy}>{f.fy}{f.complete ? "" : " (not locked)"}</SelectItem>)}
              </Select>
            </Field>
          </div>
          <Field label="Assessors" hint="Only users holding the Assessor role are listed.">
            <DataState state={assessors} empty={(d) => d.length === 0} rows={2}>
              {(rows) => (
                <div className="space-y-2 rounded-md border border-slate-200 p-3">
                  {rows.map((a) => (
                    <Label key={a.id} className="flex cursor-pointer items-center gap-3 font-normal">
                      <Checkbox
                        checked={picked.includes(a.id)}
                        onCheckedChange={(c) => setPicked((p) => (c ? [...p, a.id] : p.filter((x) => x !== a.id)))}
                        data-testid="eng-assessor"
                        data-email={a.email}
                      />
                      <span className="font-medium">{a.name}</span>
                      <span className="text-xs text-slate-500">{a.email}</span>
                    </Label>
                  ))}
                </div>
              )}
            </DataState>
          </Field>
          {err && <Alert variant="destructive"><AlertDescription>{err}</AlertDescription></Alert>}
        </div>
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={submit} disabled={busy || name.trim().length < 3 || firm.trim().length < 2 || !activeFy || picked.length === 0} data-testid="eng-submit">
            {busy && <Spinner />} Create engagement
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
