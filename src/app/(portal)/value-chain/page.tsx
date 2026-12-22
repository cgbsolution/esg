"use client";

// F10 — value chain: partners ranked by share of purchases / sales, the ≥ 2 %
// and top-10 flags, questionnaire status and the audit cross-check warning.

import Link from "next/link";
import { useMemo, useState } from "react";
import { FileText, Search, Send } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectItem } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { RequirePerm } from "@/components/esg/esg-provider";
import { DataState, EmptyState, Section } from "@/components/esg/ui";
import { useEsg } from "@/lib/esg/api";
import { YearsWithData } from "@/components/shell/period-control";
import { usePeriod } from "@/lib/esg/period";
import { count, fmtDate, fmtInrCompact } from "@/lib/esg/format";
import { ContradictionBadge, CountCard, PartnerFlags, QuestionnaireBadge, ShareBar, catLabel } from "./parts";
import { SendQuestionnaireDialog } from "./send-dialog";

type PartnerRow = {
  id: string; code: string; name: string; side: string; category: string; state: string | null; isMsme: boolean;
  spendInr: number; salesInr: number; sharePct: number; rank: number; shareBasis: string; isTwoPct: boolean; isTopTen: boolean;
  questionnaireStatus: string; questionnaireId: string | null; dueDate: string | null; respondedAt: string | null;
  hasContradiction: boolean; auditRef: string | null; auditNcCount: number; supplierScope3Tco2e: number | null; hasGreenCredit: boolean;
};
type PartnerList = {
  fy: string | null; fys: string[]; side: Side; sides: Record<"UPSTREAM" | "DOWNSTREAM", number>; categories: string[]; items: PartnerRow[];
  summary: { total: number; twoPct: number; topTen: number; flagged: number; responded: number; flaggedResponded: number; sent: number;
    contradictions: number; msme: number; totalSpendInr: number; totalSalesInr: number };
};

type Side = "UPSTREAM" | "DOWNSTREAM";
const BASIS: Record<Side, string> = { UPSTREAM: "purchases", DOWNSTREAM: "sales" };
const flags = (side: Side) => [
  ["", side === "UPSTREAM" ? "All suppliers" : "All customers"], ["FLAGGED", "≥ 2% or top 10"], ["TWO_PCT", `≥ 2% of ${BASIS[side]}`], ["TOP_TEN", "Top 10"],
  ["MSME", "MSME"], ["CONTRADICTION", "Audit contradiction"], ["RESPONDED", "Responded"], ["NOT_SENT", "Not sent"],
];

export default function ValueChainPage() {
  return (
    <RequirePerm perm="ESG.VALUE_CHAIN">
      <ValueChain />
    </RequirePerm>
  );
}

function ValueChain() {
  const { fy } = usePeriod();
  const [side, setSide] = useState<Side>("UPSTREAM");
  const [category, setCategory] = useState("");
  const [flag, setFlag] = useState("");
  const [q, setQ] = useState("");
  const [target, setTarget] = useState<PartnerRow | null>(null);
  const qs = new URLSearchParams();
  if (fy) qs.set("fy", fy);
  qs.set("side", side);
  if (category) qs.set("category", category);
  if (flag) qs.set("flag", flag);
  const st = useEsg<PartnerList>(`/value-chain/partners${qs.toString() ? `?${qs}` : ""}`);
  const d = st.data;
  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (d?.items ?? []).filter((p) => !needle || p.name.toLowerCase().includes(needle) || p.code.toLowerCase().includes(needle));
  }, [d, q]);
  const maxShare = Math.max(0, ...(d?.items ?? []).map((p) => p.sharePct));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Value-chain partners"
        description="Suppliers ranked by their share of purchases and customers by their share of sales, each side on its own. Partners at 2% or more are flagged for BRSR Core value-chain disclosure and receive the questionnaire; answers are cross-checked against audit findings."
        breadcrumbs={[{ label: "Value-chain partners" }]}
        action={
          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button asChild variant="outline">
              <Link href="/value-chain/disclosures" data-testid="disclosures-link"><FileText className="h-4 w-4" /> Value-chain disclosures</Link>
            </Button>
          </div>
        }
      />
      {d && <YearsWithData years={d.fys} what="value-chain partners" />}

      {d && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5" data-testid="vc-summary">
          <CountCard label={`${side === "UPSTREAM" ? "Suppliers" : "Customers"} · ${d.fy}`} value={d.summary.total} unit="partners"
            sub={side === "UPSTREAM" ? `${fmtInrCompact(d.summary.totalSpendInr)} purchases` : `${fmtInrCompact(d.summary.totalSalesInr)} sales`} />
          <CountCard label={`≥ 2% of ${BASIS[side]}`} value={d.summary.twoPct} unit="partners" sub="Auto-flagged for BRSR Core value-chain disclosure" />
          <CountCard label="Top 10 partners" value={d.summary.topTen} unit="partners" sub="Green-credit disclosure scope" />
          <CountCard label="Flagged partners responded" value={d.summary.flaggedResponded} unit={`of ${d.summary.flagged}`} testId="kpi-flagged-responded" sub={`${count(d.summary.responded, "response")} in total`} />
          <CountCard label="Audit contradictions" value={d.summary.contradictions} unit="partners" tone={d.summary.contradictions ? "bad" : "good"}
            sub={d.summary.contradictions ? "Answers that contradict an audit finding" : "No contradictions"} />
        </div>
      )}

      <Section title={side === "UPSTREAM" ? "Ranked suppliers" : "Ranked customers"}
        description={side === "UPSTREAM" ? "Share of total purchases for the financial year." : "Share of total sales for the financial year."}>
        <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center">
          <Select value={side} onValueChange={(v) => { setSide(v as Side); setFlag(""); setCategory(""); }} className="sm:w-56" aria-label="Suppliers or customers" id="vc-side">
            <SelectItem value="UPSTREAM">{`Suppliers (purchases)${d ? ` · ${d.sides.UPSTREAM}` : ""}`}</SelectItem>
            <SelectItem value="DOWNSTREAM">{`Customers (sales)${d ? ` · ${d.sides.DOWNSTREAM}` : ""}`}</SelectItem>
          </Select>
          <div className="relative sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search partner or code" className="pl-9" aria-label="Search partners" />
          </div>
          <Select value={category} onValueChange={setCategory} className="sm:w-52" aria-label="Category">
            <SelectItem value="">All categories</SelectItem>
            {(d?.categories ?? []).map((c) => <SelectItem key={c} value={c}>{catLabel(c)}</SelectItem>)}
          </Select>
          <Select value={flag} onValueChange={setFlag} className="sm:w-56" aria-label="Flag filter" id="vc-flag">
            {flags(side).map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}
          </Select>
        </div>
        <DataState state={st} rows={8}>
          {() => rows.length === 0 ? (
            <EmptyState title="No partners match these filters" description="Clear the search or choose another flag." />
          ) : (
            <Table data-testid="partners-table">
              <TableHeader>
                <TableRow>
                  <TableHead className="w-14">Rank</TableHead>
                  <TableHead>Partner</TableHead>
                  <TableHead className="hidden md:table-cell">Category</TableHead>
                  <TableHead>Share</TableHead>
                  <TableHead className="hidden lg:table-cell text-right">Value (INR)</TableHead>
                  <TableHead>Flags</TableHead>
                  <TableHead>Questionnaire</TableHead>
                  <TableHead className="hidden lg:table-cell">Supplier audit</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((p) => (
                  <TableRow key={p.id} data-testid="partner-row" data-partner-id={p.id} data-rank={p.rank} data-two-pct={p.isTwoPct ? "1" : "0"}
                    className={p.hasContradiction ? "bg-rose-50/40" : undefined}>
                    <TableCell className="tabular-nums font-medium text-slate-700">#{p.rank}</TableCell>
                    <TableCell>
                      <Link href={`/value-chain/${p.id}`} className="font-medium text-primary-700 hover:underline" data-testid="partner-link">{p.name}</Link>
                      <div className="text-xs text-slate-500">{p.code}{p.state ? ` · ${p.state}` : ""}</div>
                      {p.hasContradiction && <div className="mt-1"><ContradictionBadge /></div>}
                    </TableCell>
                    <TableCell className="hidden md:table-cell text-sm">{catLabel(p.category)}</TableCell>
                    <TableCell><ShareBar pct={p.sharePct} max={maxShare} /></TableCell>
                    <TableCell className="hidden lg:table-cell whitespace-nowrap text-right tabular-nums text-sm">{fmtInrCompact(p.side === "UPSTREAM" ? p.spendInr : p.salesInr)}</TableCell>
                    <TableCell><PartnerFlags p={p} /></TableCell>
                    <TableCell>
                      <QuestionnaireBadge status={p.questionnaireStatus} />
                      {p.respondedAt ? <div className="mt-1 text-xs text-slate-500">Responded {fmtDate(p.respondedAt)}</div>
                        : p.dueDate ? <div className="mt-1 text-xs text-slate-500">Due {fmtDate(p.dueDate)}</div> : null}
                    </TableCell>
                    <TableCell className="hidden lg:table-cell text-xs">
                      {p.auditRef ? (
                        <span className={p.auditNcCount ? "font-medium text-rose-700" : "text-slate-600"}>
                          {p.auditRef}{p.auditNcCount ? ` · ${p.auditNcCount} NC` : " · conforms"}
                        </span>
                      ) : <span className="text-slate-400">No audit</span>}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button size="sm" variant={p.questionnaireStatus === "NOT_SENT" ? "default" : "outline"} onClick={() => setTarget(p)} data-testid="send-questionnaire">
                        <Send className="h-3.5 w-3.5" /> {p.questionnaireStatus === "NOT_SENT" ? "Send" : "Re-send"}
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </DataState>
      </Section>

      <SendQuestionnaireDialog partner={target} open={!!target} onOpenChange={(o) => !o && setTarget(null)} onSent={() => st.reload()} />
    </div>
  );
}
