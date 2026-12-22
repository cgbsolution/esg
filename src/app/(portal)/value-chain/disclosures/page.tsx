"use client";

// F10 — value-chain BRSR disclosures (BRSR Core: the partners of 2% or more of purchases / sales, or the largest partners up to
// 75% of them, as SEBI allows) and the green-credit section for the top ten partners.

import { useState } from "react";
import Link from "next/link";
import { AlertTriangle, Leaf } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { RequirePerm } from "@/components/esg/esg-provider";
import { DataState, EmptyState, LineageValue, Section } from "@/components/esg/ui";
import { useEsg } from "@/lib/esg/api";
import { YearsWithData } from "@/components/shell/period-control";
import { usePeriod } from "@/lib/esg/period";
import { count, fmtInrCompact } from "@/lib/esg/format";
import { CountCard, QuestionnaireBadge } from "../parts";

type Metric = { code: string; label: string; unit: string; value: number | null; basis?: string; computable: boolean; note?: string };
type Selection = "TWO_PCT" | "TOP_75";
type Block = {
  side: string; basis: string; partnersTotal: number; partnersTwoPct: number; respondents: number; totalValueInr: number; twoPctValueInr: number;
  twoPctSharePct: number | null; metrics: Metric[]; contradictions: number;
  selection: Selection; selectionLabel: string; partnersSelected: number; selectedValueInr: number; selectedSharePct: number | null;
  selections: Record<Selection, { label: string; partners: number; sharePct: number | null }>;
  partners: { id: string; code: string; name: string; rank: number; sharePct: number; responded: boolean; status: string; contradiction: boolean }[];
};
type Brsr = {
  fy: string | null; fys: string[]; disclosureCode: string; upstream: Block; downstream: Block; method: string;
  greenCredit: { partners: { id: string; code: string; name: string; rank: number; sharePct: number; greenCreditNote: string | null; reported: boolean }[]; reported: number; total: number; note: string };
};

export default function DisclosuresPage() {
  return (
    <RequirePerm perm="ESG.VALUE_CHAIN">
      <Disclosures />
    </RequirePerm>
  );
}

function Disclosures() {
  const { fy } = usePeriod();
  const [selection, setSelection] = useState<Selection>("TWO_PCT");
  const st = useEsg<Brsr>(fy ? `/value-chain/brsr?fy=${encodeURIComponent(fy)}&selection=${selection}` : null);
  return (
    <div className="space-y-6">
      <PageHeader
        title="Value-chain disclosures"
        description="BRSR Core value-chain disclosures, built from the partners' questionnaire responses: for the partners of 2% or more of purchases or sales, or for the largest partners up to 75% of them. The green-credit section covers the top ten partners."
        breadcrumbs={[{ label: "Value-chain partners", href: "/value-chain" }, { label: "Value-chain disclosures" }]}
      />
      <RadioGroup value={selection} onValueChange={(v) => setSelection(v as Selection)} className="flex flex-wrap gap-6 text-sm" aria-label="Partners to report" data-testid="vc-selection">
        <label className="flex items-center gap-2"><RadioGroupItem value="TWO_PCT" data-testid="vc-selection-two" /> Partners of 2% or more</label>
        <label className="flex items-center gap-2"><RadioGroupItem value="TOP_75" data-testid="vc-selection-75" /> Largest partners up to 75% of the value</label>
      </RadioGroup>
      {st.data && <YearsWithData years={st.data.fys} what="value-chain partners" />}
      <DataState state={st} rows={8}>
        {(d) => (
          <>
            <SideBlock title={selection === "TOP_75" ? "Upstream — the largest suppliers up to 75% of purchases" : "Upstream — suppliers ≥ 2% of purchases"} b={d.upstream} fy={d.fy} code={d.disclosureCode} />
            <SideBlock title={selection === "TOP_75" ? "Downstream — the largest customers up to 75% of sales" : "Downstream — customers ≥ 2% of sales"} b={d.downstream} fy={d.fy} code={d.disclosureCode} />
            <Section title="Green credits — top 10 value-chain partners" description={d.greenCredit.note}
              action={<Badge className="border-emerald-200 bg-emerald-50 text-emerald-800">{d.greenCredit.reported} of {d.greenCredit.total} reported</Badge>}>
              {d.greenCredit.partners.length === 0 ? <EmptyState title="No top-10 partners for this year" /> : (
                <Table data-testid="green-credit-table">
                  <TableHeader><TableRow><TableHead className="w-16">Rank</TableHead><TableHead>Partner</TableHead><TableHead>Share</TableHead><TableHead>Green credit activity</TableHead></TableRow></TableHeader>
                  <TableBody>
                    {d.greenCredit.partners.map((g) => (
                      <TableRow key={g.id} data-testid="green-credit-row">
                        <TableCell className="tabular-nums">#{g.rank}</TableCell>
                        <TableCell><Link href={`/value-chain/${g.id}`} className="font-medium text-primary-700 hover:underline">{g.name}</Link><div className="text-xs text-slate-500">{g.code}</div></TableCell>
                        <TableCell className="tabular-nums text-sm">{g.sharePct.toFixed(2)}%</TableCell>
                        <TableCell className="text-sm">
                          {g.reported ? <span className="flex items-start gap-1.5"><Leaf className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-700" />{g.greenCreditNote}</span>
                            : <span className="italic text-slate-500">Not reported</span>}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </Section>
            <p className="text-xs text-slate-500">Method: {d.method}</p>
          </>
        )}
      </DataState>
    </div>
  );
}

function SideBlock({ title, b, fy, code }: { title: string; b: Block; fy: string | null; code: string }) {
  if (b.partnersTotal === 0 || b.partnersSelected === 0) {
    return (
      <Section title={title} description={`BRSR ${code} · ${fy ?? ""}`}>
        <EmptyState title={b.partnersTotal === 0 ? `No ${b.side === "UPSTREAM" ? "suppliers" : "customers"} recorded for this year` : `No partner at 2% or more of ${b.basis}`}
          description="Nothing to disclose for this side of the value chain." />
      </Section>
    );
  }
  return (
    <Section title={title} description={`BRSR ${code} · ${fy ?? ""} · ${count(b.partnersSelected, "partner")} covering ${b.selectedSharePct ?? "—"}% of ${b.basis} (${fmtInrCompact(b.selectedValueInr)}). The other choice: ${b.selections[b.selection === "TOP_75" ? "TWO_PCT" : "TOP_75"].partners} partners, ${b.selections[b.selection === "TOP_75" ? "TWO_PCT" : "TOP_75"].sharePct ?? "—"}%.`}>
      <div className="space-y-5" data-testid={`vc-block-${b.side.toLowerCase()}`} data-selection={b.selection}>
        <div className="grid gap-4 sm:grid-cols-3">
          <CountCard label={b.selection === "TOP_75" ? `Largest partners up to 75% of ${b.basis}` : `Partners ≥ 2% of ${b.basis}`} value={b.partnersSelected} unit="partners" sub={`of ${count(b.partnersTotal, "partner")}`} />
          <CountCard label="Responded" value={b.respondents} unit={`of ${b.partnersSelected}`} />
          <CountCard label="Audit contradictions" value={b.contradictions} unit="answers" tone={b.contradictions ? "bad" : "good"} sub={b.contradictions ? "Excluded from conformance counts" : "None"} />
        </div>
        <Table data-testid="vc-metrics">
          <TableHeader><TableRow><TableHead>Disclosure (Core-lite)</TableHead><TableHead className="text-right">Value</TableHead><TableHead className="hidden md:table-cell">Basis</TableHead></TableRow></TableHeader>
          <TableBody>
            {b.metrics.map((m) => (
              <TableRow key={m.code} data-testid="vc-metric" data-code={m.code}>
                <TableCell className="text-sm" title={m.code}>{m.label}</TableCell>
                <TableCell className="text-right"><LineageValue value={m.value} unit={m.unit} computable={m.computable} note={m.note} /></TableCell>
                <TableCell className="hidden md:table-cell text-xs text-slate-500">{m.basis ?? "—"}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        <Table>
          <TableHeader><TableRow><TableHead className="w-16">Rank</TableHead><TableHead>Partner</TableHead><TableHead>Share</TableHead><TableHead>Questionnaire</TableHead></TableRow></TableHeader>
          <TableBody>
            {b.partners.map((p) => (
              <TableRow key={p.id} className={p.contradiction ? "bg-rose-50/50" : undefined}>
                <TableCell className="tabular-nums">#{p.rank}</TableCell>
                <TableCell>
                  <Link href={`/value-chain/${p.id}`} className="font-medium text-primary-700 hover:underline">{p.name}</Link>
                  {p.contradiction && <Badge className="ml-2 border-rose-300 bg-rose-50 text-rose-800"><AlertTriangle className="h-3 w-3" /> Contradicts audit</Badge>}
                </TableCell>
                <TableCell className="tabular-nums text-sm">{p.sharePct.toFixed(2)}%</TableCell>
                <TableCell><QuestionnaireBadge status={p.status} /></TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </Section>
  );
}
