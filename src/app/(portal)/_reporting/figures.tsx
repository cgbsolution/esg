"use client";

// Shared figure + narrative blocks for the reporting screens (BRSR workspace,
// framework views). Every metric value is a LineageValue (one click to lineage).

import Link from "next/link";
import { useState } from "react";
import { Bot, CheckCircle2, Pencil, RotateCcw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useToast } from "@/components/ui/toast";
import { AiBadge, CoverageBadge, LineageValue, SourceBadge, Spinner, StatusBadge } from "@/components/esg/ui";
import { useEsgMe } from "@/components/esg/esg-provider";
import { esgApi } from "@/lib/esg/api";
import { fmtDateTime } from "@/lib/esg/format";

export type FyCell = { resultId: string; value: number | null; unit: string; computable: boolean; note: string | null; sources: string[] } | null;
export type NarrCell = { text: string | null; status: string; aiAssisted: boolean; narrativeId: string | null };
export type Figure =
  | { resultCode: string; label: string; kind: "METRIC"; coverage: string; byFy: Record<string, FyCell> }
  | { resultCode: string; kind: "NARRATIVE"; coverage: string; byFy: Record<string, NarrCell> };
export type DisclosureRow = {
  id: string; code: string; title: string; section: string | null; principle: string | null; indicatorClass: string | null;
  isCore: boolean; coreAttribute: number | null; valueKind: string; xbrlElement: string | null; coverage: string; figures: Figure[];
  /** A BRSR social table (WS6): its cells are figures of this row, laid out as the BRSR lays them out. */
  table?: import("@/components/esg/social").Layout;
};
export type FrameworkView = {
  framework: string; label: string; fys: string[]; runId: string | null; runIds?: Record<string, string>;
  coverage: Record<string, number>; rows: DisclosureRow[]; flags: Record<string, { reason: string; before: number | null; after: number | null; at: string }[]>;
};
export type NarrativeMeta = { slotKey: string; id: string | null; text: string; status: string; aiAssisted: boolean; author: string | null; approvedBy: string | null; approvedAt: string | null };

const SLOT_LABEL: Record<string, string> = {
  "NARR.A.PRODUCTS": "Products, services and markets",
  "NARR.B.POLICY": "Policy and management processes",
  "NARR.B.GOVERNANCE": "Governance and oversight",
  "NARR.VALUE_CHAIN": "Value-chain disclosures",
  "NARR.CHEMISTRY": "Chemicals management",
  "NARR.CLIMATE": "Climate-related risks and opportunities",
  "NARR.TARGETS": "Climate targets",
};
export function slotLabel(key: string): string {
  if (SLOT_LABEL[key]) return SLOT_LABEL[key];
  const m = /^NARR\.(P\d)(?:\.(\w+))?$/.exec(key);
  if (m) return `Principle ${m[1].slice(1)}${m[2] ? ` — ${m[2].replace(/_/g, " ").toLowerCase()}` : " narrative"}`;
  return key.replace(/^NARR\./, "");
}

export function ClassBadge({ cls }: { cls: string | null }) {
  if (!cls) return null;
  return (
    <Badge className={cls === "LEADERSHIP" ? "border-indigo-200 bg-indigo-50 text-indigo-800" : "border-sky-200 bg-sky-50 text-sky-800"}>
      {cls === "LEADERSHIP" ? "Leadership" : "Essential"}
    </Badge>
  );
}

export function CoreBadge({ n }: { n: number | null }) {
  if (!n) return null;
  return <Badge className="border-emerald-300 bg-emerald-100 text-emerald-900" data-testid="core-badge">Core attribute {n}</Badge>;
}

export function RecalcBadge({ flags }: { flags: { reason: string; before: number | null; after: number | null }[] }) {
  if (!flags?.length) return null;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Badge className="cursor-help border-orange-300 bg-orange-50 text-orange-800" data-testid="recalculated-badge">
          <RotateCcw className="h-3 w-3" /> Recalculated
        </Badge>
      </TooltipTrigger>
      <TooltipContent className="max-w-xs">{flags[0].reason}</TooltipContent>
    </Tooltip>
  );
}

/** Metric figures of one disclosure: one row per figure, one column per FY. */
export function FiguresTable({ figures, fys, flags }: { figures: Figure[]; fys: string[]; flags?: FrameworkView["flags"] }) {
  const metrics = figures.filter((f): f is Extract<Figure, { kind: "METRIC" }> => f.kind === "METRIC");
  if (!metrics.length) return null;
  const latest = fys[fys.length - 1];
  return (
    <div className="overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="min-w-[220px]">Figure</TableHead>
            {fys.map((fy) => (
              <TableHead key={fy} className="whitespace-nowrap text-right">{fy}{fy === latest ? " (reporting)" : ""}</TableHead>
            ))}
            <TableHead>Source</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {metrics.map((f) => {
            const cur = f.byFy[latest];
            return (
              <TableRow key={f.resultCode} data-testid={`figure-${f.resultCode}`}>
                <TableCell className="text-sm">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span>{f.label}</span>
                    {f.coverage === "PARTIAL" && <Badge className="border-amber-200 bg-amber-50 text-amber-900">Partial</Badge>}
                    {flags && <RecalcBadge flags={flags[f.resultCode] ?? []} />}
                  </div>
                </TableCell>
                {fys.map((fy) => {
                  const c = f.byFy[fy];
                  return (
                    <TableCell key={fy} className="whitespace-nowrap text-right" data-testid={`fig-${f.resultCode}-${fy.replace(/\s/g, "")}`}>
                      {c ? (
                        <LineageValue resultId={c.resultId} value={c.value} unit={c.unit} computable={c.computable} note={c.note} />
                      ) : (
                        <span className="text-xs italic text-slate-400" data-testid="cannot-be-computed">Cannot be computed</span>
                      )}
                    </TableCell>
                  );
                })}
                <TableCell>
                  <div className="flex flex-wrap gap-1">
                    {(cur?.sources ?? []).filter((s) => s !== "?").map((s) => <SourceBadge key={s} source={s} />)}
                    {!cur?.sources?.length && <span className="text-xs text-slate-400">—</span>}
                  </div>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}

/** A narrative slot: text + status + author / approver; editable in the BRSR workspace. */
export function NarrativeBlock({ slotKey, fy, cell, meta, editable, onChanged }: {
  slotKey: string; fy: string; cell: NarrCell | undefined; meta?: NarrativeMeta; editable: boolean; onChanged?: () => void;
}) {
  const { me, has } = useEsgMe();
  const { toast } = useToast();
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState<"save" | "approve" | null>(null);
  const status = meta?.status ?? cell?.status ?? "EMPTY";
  const body = meta?.text || cell?.text || "";
  const aiAssisted = meta?.aiAssisted ?? cell?.aiAssisted ?? false;
  const id = meta?.id ?? cell?.narrativeId ?? null;
  const isAuthor = !!meta?.author && meta.author === me.user.name;
  const testKey = slotKey.replace(/\./g, "-");

  async function save() {
    if (!text.trim()) return;
    setBusy("save");
    try {
      await esgApi("/narratives", { method: "PUT", json: { fy, slotKey, text } });
      toast({ title: "Narrative saved", description: "Saved as a draft — it needs a named approver other than you.", variant: "success" });
      setEditing(false);
      onChanged?.();
    } catch (e: any) {
      toast({ title: "Could not save", description: e.message, variant: "error" });
    } finally {
      setBusy(null);
    }
  }
  async function approve() {
    if (!id) return;
    setBusy("approve");
    try {
      await esgApi(`/narratives/${id}/approve`, { method: "POST" });
      toast({ title: "Narrative approved", variant: "success" });
      onChanged?.();
    } catch (e: any) {
      toast({ title: "Approval refused", description: e.message, variant: "error" });
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="rounded-md border border-slate-200 bg-slate-50/60 p-3" data-testid={`narrative-${testKey}`}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold text-slate-500">Narrative · {slotLabel(slotKey)}</span>
        <StatusBadge status={status} />
        {aiAssisted && <AiBadge />}
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {editable && me.aiEnabled && has("ESG.COPILOT") && (
            <Link href={`/copilot?slot=${encodeURIComponent(slotKey)}&fy=${encodeURIComponent(fy)}`} data-testid={`copilot-link-${testKey}`}
              className="inline-flex items-center gap-1 text-xs font-medium text-violet-700 hover:underline">
              <Bot className="h-3.5 w-3.5" /> Draft with Copilot
            </Link>
          )}
          {editable && has("ESG.REPORT") && !editing && (
            <Button size="sm" variant="outline" onClick={() => { setText(body); setEditing(true); }} data-testid={`edit-${testKey}`}>
              <Pencil className="h-3.5 w-3.5" /> {body ? "Edit" : "Write"}
            </Button>
          )}
          {editable && has("ESG.REPORT_APPROVE") && status === "DRAFT" && id && (
            <Tooltip>
              <TooltipTrigger asChild>
                <span>
                  <Button size="sm" variant="success" onClick={approve} disabled={busy !== null || isAuthor} data-testid={`approve-${testKey}`}>
                    {busy === "approve" ? <Spinner /> : <CheckCircle2 className="h-3.5 w-3.5" />} Approve
                  </Button>
                </span>
              </TooltipTrigger>
              {isAuthor && <TooltipContent>You wrote this draft — a different approver must approve it.</TooltipContent>}
            </Tooltip>
          )}
        </div>
      </div>
      {editing ? (
        <div className="mt-2 space-y-2">
          <Textarea value={text} onChange={(e) => setText(e.target.value)} rows={5} aria-label={`Narrative for ${slotLabel(slotKey)}`} data-testid={`textarea-${testKey}`} />
          <div className="flex gap-2">
            <Button size="sm" onClick={save} disabled={busy !== null || !text.trim()} data-testid={`save-${testKey}`}>
              {busy === "save" && <Spinner />} Save draft
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setEditing(false)}>Cancel</Button>
          </div>
        </div>
      ) : body ? (
        <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-slate-800" data-testid={`narrative-text-${testKey}`}>{body}</p>
      ) : (
        <p className="mt-2 text-sm italic text-slate-400">Not written yet for {fy}.</p>
      )}
      {(meta?.author || meta?.approvedBy) && (
        <p className="mt-2 text-xs text-slate-500">
          {meta?.author && <>Author: <span className="font-medium text-slate-700">{meta.author}</span></>}
          {meta?.approvedBy && <> · Approved by <span className="font-medium text-slate-700">{meta.approvedBy}</span> on {fmtDateTime(meta.approvedAt)}</>}
          {status === "DRAFT" && <> · awaiting approval by someone other than the author</>}
        </p>
      )}
    </div>
  );
}

export function DisclosureHeader({ row, flags }: { row: DisclosureRow; flags?: FrameworkView["flags"] }) {
  const recalc = row.figures.flatMap((f) => (flags?.[f.resultCode] ?? []));
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Badge className="border-slate-300 bg-white font-mono text-slate-700">{row.code}</Badge>
      <span className="text-sm font-semibold text-slate-900">{row.title}</span>
      <ClassBadge cls={row.indicatorClass} />
      <CoreBadge n={row.coreAttribute} />
      <CoverageBadge coverage={row.coverage} />
      <RecalcBadge flags={recalc} />
    </div>
  );
}
