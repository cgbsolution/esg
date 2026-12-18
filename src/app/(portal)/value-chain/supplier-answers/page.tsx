"use client";

// WS7 — supplier answers waiting for review. Answers count in BRSR and Scope 3
// only once accepted here; the checks run on every submission.

import Link from "next/link";
import { useState } from "react";
import { ClipboardCheck } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { RequirePerm, useEsgMe } from "@/components/esg/esg-provider";
import { DataState, EmptyState } from "@/components/esg/ui";
import { useEsg } from "@/lib/esg/api";
import { fmtDateTime, fmtShare } from "@/lib/esg/format";
import { catLabel } from "../parts";
import { FlagBadge, StateBadge, SupplierTabs } from "../supplier-parts";

type Item = {
  questionnaireId: string; partnerId: string; partnerCode: string; partnerName: string; category: string; fy: string; sharePct: number;
  state: string; round: number; submittedAt: string | null; attestName: string | null; attestDesignation: string | null;
  flags: number; blocking: number; worst: string | null;
};
type List = { items: Item[]; counts: Record<string, number> };

export default function SupplierAnswersPage() {
  return (
    <RequirePerm perm="ESG.VALUE_CHAIN">
      <SupplierAnswers />
    </RequirePerm>
  );
}

function SupplierAnswers() {
  const { flag } = useEsgMe();
  const [state, setState] = useState("SUBMITTED");
  const st = useEsg<List>(flag("ff_supplier_portal") ? `/suppliers/review?state=${state}` : null);
  if (!flag("ff_supplier_portal")) {
    return <EmptyState title="The supplier portal is not turned on" description="An ESG administrator can turn on ff_supplier_portal in Settings." />;
  }
  const n = (k: string) => (st.data?.counts?.[k] !== undefined ? ` (${st.data.counts[k]})` : "");
  return (
    <div className="space-y-5">
      <PageHeader title="Supplier answers" description="Answers suppliers have submitted through the portal, with the checks run on them. Accept them, or send single answers back with a comment the supplier sees." />
      <SupplierTabs />
      <Tabs value={state} onValueChange={setState}>
        <TabsList>
          <TabsTrigger value="SUBMITTED" data-testid="tab-submitted">To review{n("SUBMITTED")}</TabsTrigger>
          <TabsTrigger value="RETURNED">Returned{n("RETURNED")}</TabsTrigger>
          <TabsTrigger value="ACCEPTED">Accepted{n("ACCEPTED")}</TabsTrigger>
          <TabsTrigger value="ALL">All</TabsTrigger>
        </TabsList>
      </Tabs>
      <DataState state={st}>
        {(d) => d.items.length === 0 ? (
          <EmptyState title={state === "SUBMITTED" ? "Nothing waiting for review" : "Nothing here"} icon={<ClipboardCheck />} />
        ) : (
          <Table data-testid="supplier-answers">
            <TableHeader><TableRow>
              <TableHead>Partner</TableHead><TableHead>Year</TableHead><TableHead>State</TableHead><TableHead>Submitted</TableHead><TableHead>Checks</TableHead>
            </TableRow></TableHeader>
            <TableBody>
              {d.items.map((r) => (
                <TableRow key={r.questionnaireId} data-testid="supplier-answer-row" data-partner={r.partnerCode}>
                  <TableCell>
                    <Link href={`/value-chain/supplier-answers/${r.questionnaireId}`} className="font-medium text-river-700 hover:underline">{r.partnerName}</Link>
                    <div className="text-xs text-slate-500">{catLabel(r.category)} · {fmtShare(r.sharePct, 2)}</div>
                  </TableCell>
                  <TableCell>{r.fy}</TableCell>
                  <TableCell><StateBadge state={r.state} />{r.round > 1 && <div className="mt-1 text-xs text-slate-500">Round {r.round}</div>}</TableCell>
                  <TableCell className="text-sm">{r.submittedAt ? fmtDateTime(r.submittedAt) : "—"}
                    {r.attestName && <div className="text-xs text-slate-500">{r.attestName}{r.attestDesignation ? `, ${r.attestDesignation}` : ""}</div>}</TableCell>
                  <TableCell>
                    {r.flags === 0 ? <span className="text-sm text-slate-500">No flags</span> : (
                      <div className="flex flex-wrap items-center gap-1.5">
                        {r.blocking > 0 && <FlagBadge severity="BLOCK" label={`${r.blocking} blocking`} />}
                        {r.flags - r.blocking > 0 && <FlagBadge severity="WARN" label={`${r.flags - r.blocking} warning${r.flags - r.blocking === 1 ? "" : "s"}`} />}
                      </div>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </DataState>
    </div>
  );
}
