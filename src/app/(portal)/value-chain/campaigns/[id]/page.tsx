"use client";

// WS7 — one supplier campaign: the status board (Not opened, In progress,
// Submitted, Returned, Accepted), launch, reminders now, and close.

import Link from "next/link";
import { useParams } from "next/navigation";
import { useMemo, useState } from "react";
import { BellRing, CircleStop, Rocket, TriangleAlert } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ActionError, useAction } from "@/components/esg/core";
import { RequirePerm } from "@/components/esg/esg-provider";
import { DataState, EmptyState, Section, Spinner } from "@/components/esg/ui";
import { esgApi, useEsg } from "@/lib/esg/api";
import { fmtDate, fmtDateTime, fmtPct } from "@/lib/esg/format";
import { catLabel } from "../../parts";
import { CampaignBadge, FILTER_LABEL, STATES, STATE_LABEL, StateBadge, SupplierTabs } from "../../supplier-parts";

type Row = {
  questionnaireId: string; partnerId: string; partnerCode: string; partnerName: string; category: string; sharePct: number; state: string;
  dueDate: string | null; openedAt: string | null; submittedAt: string | null; answered: number; asked: number; returnedFields: number;
  flags: number; blocking: number; lastReminderAt: string | null; escalatedAt: string | null;
  contacts: { name: string; email: string; locale: string; remindersOff: boolean }[];
};
type Detail = {
  id: string; name: string; fy: string; templateVersion: number; dueDate: string; filter: Record<string, any>; reminderDays: number[];
  overdueEveryDays: number; managers: Record<string, string>; managerNames: Record<string, string | null>; message: string | null;
  shareScorecard: boolean; status: string; createdBy: string | null; launchedAt: string | null; closedAt: string | null;
  counts: Record<string, number>; board: Row[]; targets?: { code: string; name: string; category: string; sharePct: number }[];
};
type Launched = { sent: number; joined: number; noContact: string[]; inOtherCampaign: string[]; alreadyAccepted: string[]; emails: number };

export default function CampaignPage() {
  const { id } = useParams<{ id: string }>();
  return (
    <RequirePerm perm="ESG.VALUE_CHAIN">
      <Campaign id={id} />
    </RequirePerm>
  );
}

function Campaign({ id }: { id: string }) {
  const st = useEsg<Detail>(`/suppliers/campaigns/${id}`);
  const { run, busy, error } = useAction();
  const [launched, setLaunched] = useState<Launched | null>(null);
  const [reminded, setReminded] = useState<number | null>(null);
  const [only, setOnly] = useState<string | null>(null);

  return (
    <div className="space-y-5">
      <DataState state={st}>
        {(c) => (
          <>
            <PageHeader
              title={c.name}
              breadcrumbs={[{ label: "Supplier campaigns", href: "/value-chain/campaigns" }, { label: c.name }]}
              description={`${c.fy} · questionnaire version ${c.templateVersion} · due ${fmtDate(c.dueDate)} · ${FILTER_LABEL[c.filter?.flag ?? "NONE"] ?? ""}${c.filter?.category ? `, ${catLabel(c.filter.category)}` : ""}`}
              action={
                <div className="flex flex-wrap items-center gap-2">
                  <CampaignBadge status={c.status} />
                  {c.status === "DRAFT" && (
                    <Button disabled={!!busy} data-testid="cam-launch" onClick={() => run("launch", async () => {
                      setLaunched(await esgApi<Launched>(`/suppliers/campaigns/${id}/launch`, { method: "POST" }));
                      st.reload();
                    })}>{busy === "launch" ? <Spinner /> : <Rocket className="h-4 w-4" />} Launch and send invitations</Button>
                  )}
                  {c.status === "ACTIVE" && (
                    <>
                      <Button variant="outline" disabled={!!busy} data-testid="cam-remind" onClick={() => run("remind", async () => {
                        setReminded((await esgApi<{ emails: number }>(`/suppliers/campaigns/${id}/remind`, { method: "POST", json: {} })).emails);
                        st.reload();
                      })}>{busy === "remind" ? <Spinner /> : <BellRing className="h-4 w-4" />} Remind now</Button>
                      <Button variant="outline" disabled={!!busy} onClick={() => run("close", async () => { await esgApi(`/suppliers/campaigns/${id}/close`, { method: "POST" }); st.reload(); })}>
                        <CircleStop className="h-4 w-4" /> Close
                      </Button>
                    </>
                  )}
                </div>
              }
            />
            <SupplierTabs />
            <ActionError error={error} />
            {launched && (
              <Alert variant={launched.noContact.length ? "warning" : "success"} data-testid="cam-launched">
                <AlertTitle>Launched</AlertTitle>
                <AlertDescription>
                  {launched.sent} new request{launched.sent === 1 ? "" : "s"}, {launched.joined} already open joined this campaign, {launched.emails} invitation email{launched.emails === 1 ? "" : "s"} queued.
                  {launched.noContact.length > 0 && ` No contact yet for ${launched.noContact.join(", ")}: add one, then start a new campaign for them.`}
                  {launched.inOtherCampaign.length > 0 && ` Already in another running campaign: ${launched.inOtherCampaign.join(", ")}.`}
                  {launched.alreadyAccepted.length > 0 && ` Not asked again, answers for the year already accepted: ${launched.alreadyAccepted.join(", ")}.`}
                </AlertDescription>
              </Alert>
            )}
            {reminded !== null && (
              <Alert variant="info"><AlertDescription>{reminded} reminder email{reminded === 1 ? "" : "s"} queued. A supplier gets at most one manual reminder a day.</AlertDescription></Alert>
            )}

            <Card>
              <CardContent className="grid gap-4 pt-5 text-sm sm:grid-cols-3">
                <div><p className="text-xs text-slate-500">Reminders</p>
                  <p className="text-slate-900">{c.reminderDays.map((d) => `T-${d}`).join(", ")}, then every {c.overdueEveryDays} days when late</p></div>
                <div><p className="text-xs text-slate-500">Late answers escalate to</p>
                  <p className="text-slate-900">{Object.keys(c.managerNames).length
                    ? Object.entries(c.managerNames).map(([k, v]) => `${catLabel(k)}: ${v ?? "—"}`).join("; ")
                    : "The sustainability lead"}</p></div>
                <div><p className="text-xs text-slate-500">Scorecard shared with suppliers</p><p className="text-slate-900">{c.shareScorecard ? "Yes" : "No"}</p></div>
                {c.launchedAt && <div><p className="text-xs text-slate-500">Launched</p><p className="text-slate-900">{fmtDateTime(c.launchedAt)}</p></div>}
                {c.createdBy && <div><p className="text-xs text-slate-500">Created by</p><p className="text-slate-900">{c.createdBy}</p></div>}
              </CardContent>
            </Card>

            {c.status === "DRAFT" && c.targets && (
              <Section title={`Partners this campaign will reach (${c.targets.length})`}>
                <Table>
                  <TableHeader><TableRow><TableHead>Partner</TableHead><TableHead>Category</TableHead><TableHead className="text-right">Share</TableHead></TableRow></TableHeader>
                  <TableBody>
                    {c.targets.map((p) => (
                      <TableRow key={p.code}><TableCell>{p.name}</TableCell><TableCell>{catLabel(p.category)}</TableCell><TableCell className="text-right">{fmtPct(p.sharePct, 2)}</TableCell></TableRow>
                    ))}
                  </TableBody>
                </Table>
              </Section>
            )}

            {c.status !== "DRAFT" && <Board c={c} only={only} setOnly={setOnly} />}
          </>
        )}
      </DataState>
    </div>
  );
}

function Board({ c, only, setOnly }: { c: Detail; only: string | null; setOnly: (s: string | null) => void }) {
  const rows = useMemo(() => (only ? c.board.filter((r) => r.state === only) : c.board), [c.board, only]);
  const total = c.board.length;
  return (
    <>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5" data-testid="status-board">
        {STATES.map((s) => {
          const n = c.counts[s] ?? 0;
          return (
            <button key={s} type="button" onClick={() => setOnly(only === s ? null : s)} aria-pressed={only === s} data-testid={`board-${s}`}
              className={`rounded-md border px-3 py-2 text-left transition-colors ${only === s ? "border-primary-700 bg-primary-50" : "border-slate-200 bg-white hover:border-slate-400"}`}>
              <p className="text-xs text-slate-600">{STATE_LABEL[s]}</p>
              <p className="text-2xl font-semibold tabular-nums text-slate-900" data-count={n}>{n}</p>
              <Progress value={total ? (n / total) * 100 : 0} className="mt-1 h-1" />
            </button>
          );
        })}
      </div>
      <Section title={only ? `${STATE_LABEL[only]} (${rows.length})` : `All partners (${rows.length})`}>
        {rows.length === 0 ? <EmptyState title="No partner is in this state" /> : (
          <Table data-testid="board-table">
            <TableHeader><TableRow>
              <TableHead>Partner</TableHead><TableHead>State</TableHead><TableHead>Answered</TableHead><TableHead>Checks</TableHead>
              <TableHead>Last reminder</TableHead><TableHead>Contacts</TableHead>
            </TableRow></TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.questionnaireId} data-state={r.state}>
                  <TableCell>
                    <Link href={`/value-chain/${r.partnerId}`} className="font-medium text-river-700 hover:underline">{r.partnerName}</Link>
                    <div className="text-xs text-slate-500">{catLabel(r.category)} · {fmtPct(r.sharePct, 2)}</div>
                  </TableCell>
                  <TableCell>
                    <StateBadge state={r.state} />
                    {r.returnedFields > 0 && <div className="mt-1 text-xs text-amber-900">{r.returnedFields} returned</div>}
                    {r.escalatedAt && <div className="mt-1 flex items-center gap-1 text-xs text-rose-700"><TriangleAlert className="h-3 w-3" /> Escalated {fmtDate(r.escalatedAt)}</div>}
                  </TableCell>
                  <TableCell className="tabular-nums">{r.answered} / {r.asked}</TableCell>
                  <TableCell>
                    {r.state === "SUBMITTED" || r.state === "ACCEPTED" || r.state === "RETURNED" ? (
                      <Link href={`/value-chain/supplier-answers/${r.questionnaireId}`} className="text-sm text-river-700 hover:underline">
                        {r.flags ? `${r.flags} flag${r.flags === 1 ? "" : "s"}${r.blocking ? `, ${r.blocking} blocking` : ""}` : "Open answers"}
                      </Link>
                    ) : "—"}
                  </TableCell>
                  <TableCell className="text-sm">{r.lastReminderAt ? fmtDate(r.lastReminderAt) : "—"}</TableCell>
                  <TableCell className="text-sm">
                    {r.contacts.length === 0 ? <span className="text-amber-900">No contact</span> : r.contacts.map((x) => (
                      <div key={x.email}>{x.name}{x.remindersOff ? <span className="text-xs text-slate-500"> (reminders off)</span> : null}</div>
                    ))}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Section>
    </>
  );
}
