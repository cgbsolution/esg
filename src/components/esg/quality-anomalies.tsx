"use client";

// Data quality, entry side: every anomaly flag on a value (the review queue's
// single source), and the thresholds behind them. Thresholds are set per check,
// and optionally per measure and per site type; the most specific setting wins.
// People who manage close can change them; every change is audited and the
// waiting values are re-scored straight away.

import Link from "next/link";
import { useMemo, useState } from "react";
import { AlertOctagon, AlertTriangle, ChevronRight, Pencil, RotateCcw } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectItem } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ActionError, useAction } from "@/components/esg/core";
import { DataState, EmptyState, Spinner } from "@/components/esg/ui";
import { REVIEW_M, type ReviewKey, type Severity } from "@/components/esg/review";
import { esgApi, useEsg } from "@/lib/esg/api";
import { fmtDateTime, fmtNum } from "@/lib/esg/format";
import { defineMessages, useMessages } from "@/lib/esg/messages";
import { cn } from "@/lib/utils";

const M = defineMessages({
  en: {
    flagsTitle: "Flags on entries", flagsDesc: "What the anomaly checks found on values waiting for review. Approve or return them in the review queue.",
    anySeverity: "All severities", block: "Blocking", warn: "Warning", open: "Waiting for review", overridden: "Approved over the flag", every: "All",
    check: "Check", where: "Site · month", finding: "Finding", value: "Value", none: "No flags match these filters.",
    thresholdsTitle: "Thresholds", thresholdsDesc: "Each check, its severity and threshold. A setting for a measure or a site type overrides the company-wide one.",
    severity: "Severity", threshold: "Threshold", on: "On", edit: "Change", overrides: "Settings for a measure or site type", noOverrides: "None yet: every measure uses the company-wide settings.",
    measure: "Measure", siteType: "Site type", any: "Any", reset: "Remove", save: "Save and re-score", cancel: "Cancel",
    saved: "Saved. {n} waiting values were re-scored.", removed: "Removed. {n} waiting values were re-scored.", by: "{who}, {when}",
    editTitle: "Change a check", noThreshold: "This check has no threshold.", version: "Rules version {v}",
    MANUFACTURING: "Manufacturing", WAREHOUSE: "Warehouse", OFFICE: "Office",
  },
  hi: {
    flagsTitle: "प्रविष्टियों पर चेतावनियाँ", block: "रोकने वाली", warn: "चेतावनी", thresholdsTitle: "सीमाएँ", severity: "गंभीरता", threshold: "सीमा",
    measure: "माप", siteType: "साइट का प्रकार", any: "कोई भी", save: "सहेजें और फिर से जाँचें", cancel: "रद्द करें",
  },
});
type K = keyof typeof M.en;

type Anomaly = {
  id: string; rule: string; title: string; severity: Severity; status: string; explanation: string; siteCode: string; siteName: string;
  periodLabel: string; metricName: string; value: number; unit: string; taskId: string | null; reasonLabel: string | null; justification: string | null;
  resolvedBy: string | null; resolvedAt: string | null;
};
type RuleRow = { code: string; title: string; help: string; unit: string; enabled: boolean; severity: Severity; threshold: number | null; hasThreshold: boolean };
type Override = { id: string; ruleCode: string; metricCode: string; siteType: string; enabled: boolean; severity: Severity; threshold: number | null;
  metricName: string | null; version: number; updatedBy: string | null; updatedAt: string | null };
type Rules = { rulesVersion: string; canEdit: boolean; rules: RuleRow[]; overrides: Override[]; siteTypes: string[]; metrics: { code: string; name: string }[] };

function useT() {
  const t = useMessages(M);
  const r = useMessages(REVIEW_M);
  return { t, rule: (code: string, fallback: string) => (code in REVIEW_M.en ? r(code as ReviewKey) : fallback) };
}

const SevBadge = ({ s, t }: { s: Severity; t: (k: K) => string }) => s === "BLOCK"
  ? <Badge className="border-rose-200 bg-rose-50 text-rose-800"><AlertOctagon className="h-3 w-3" /> {t("block")}</Badge>
  : <Badge className="border-amber-200 bg-amber-50 text-amber-900"><AlertTriangle className="h-3 w-3" /> {t("warn")}</Badge>;

export function EntryFlags({ month, fy }: { month: string; fy: string | null }) {
  const { t, rule } = useT();
  const [severity, setSeverity] = useState("");
  const [state, setState] = useState("OPEN");
  const qs = useMemo(() => {
    const p = new URLSearchParams({ state });
    if (month) p.set("month", month);
    else if (fy) p.set("fy", fy);
    if (severity) p.set("severity", severity);
    return p.toString();
  }, [month, fy, severity, state]);
  const st = useEsg<{ items: Anomaly[] }>(`/quality/anomalies?${qs}`);
  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="pb-3"><CardTitle className="text-base">{t("flagsTitle")}</CardTitle><CardDescription>{t("flagsDesc")}</CardDescription></CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Select aria-label={t("severity")} value={severity} onValueChange={setSeverity} data-testid="an-filter-severity">
            <SelectItem value="">{t("anySeverity")}</SelectItem>
            <SelectItem value="BLOCK">{t("block")}</SelectItem>
            <SelectItem value="WARN">{t("warn")}</SelectItem>
          </Select>
          <Select aria-label={t("open")} value={state} onValueChange={setState} data-testid="an-filter-state">
            <SelectItem value="OPEN">{t("open")}</SelectItem>
            <SelectItem value="OVERRIDDEN">{t("overridden")}</SelectItem>
            <SelectItem value="ALL">{t("every")}</SelectItem>
          </Select>
        </CardContent>
      </Card>
      <DataState state={st} rows={6}>
        {(d) => d.items.length === 0 ? <EmptyState title={t("none")} /> : (
          <Card>
            <CardContent className="overflow-x-auto pt-6">
              <Table data-testid="anomaly-table">
                <TableHeader><TableRow>
                  <TableHead>{t("severity")}</TableHead><TableHead>{t("check")}</TableHead><TableHead>{t("where")}</TableHead>
                  <TableHead className="text-right">{t("value")}</TableHead><TableHead className="min-w-[320px]">{t("finding")}</TableHead><TableHead className="w-8" />
                </TableRow></TableHeader>
                <TableBody>
                  {d.items.map((a) => (
                    <TableRow key={a.id} data-testid={`an-row-${a.rule}`} data-site={a.siteCode}>
                      <TableCell><SevBadge s={a.severity} t={t} /></TableCell>
                      <TableCell className="text-sm font-medium">{rule(a.rule, a.title)}<div className="font-mono text-[11px] text-slate-500">{a.rule}</div></TableCell>
                      <TableCell className="whitespace-nowrap text-sm">{a.siteCode}<div className="text-xs text-slate-500">{a.metricName} · {a.periodLabel}</div></TableCell>
                      <TableCell className="whitespace-nowrap text-right tabular-nums">{fmtNum(a.value, a.unit)} {a.unit}</TableCell>
                      <TableCell className="text-sm text-slate-700">{a.explanation}
                        {a.status === "OVERRIDDEN" && <div className="mt-1 text-xs text-slate-500">{t("overridden")}{a.reasonLabel ? ` · ${a.reasonLabel}` : ""}{a.justification ? ` · “${a.justification}”` : ""}{a.resolvedBy ? ` · ${t("by", { who: a.resolvedBy, when: fmtDateTime(a.resolvedAt) })}` : ""}</div>}
                      </TableCell>
                      <TableCell>{a.taskId && <Link href={`/review/${a.taskId}`} aria-label={rule(a.rule, a.title)} className="text-slate-400 hover:text-primary-700"><ChevronRight className="h-4 w-4" /></Link>}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        )}
      </DataState>
    </div>
  );
}

type Draft = { ruleCode: string; metricCode: string; siteType: string; enabled: boolean; severity: Severity; threshold: string };

export function Thresholds() {
  const { t, rule } = useT();
  const st = useEsg<Rules>("/quality/rules");
  const act = useAction();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const spec = (code: string) => st.data?.rules.find((r) => r.code === code);
  const thr = (r: { threshold: number | null }, unit: string) => (r.threshold === null ? "—" : `${fmtNum(r.threshold, "")}${unit ? ` ${unit}` : ""}`);

  async function save() {
    if (!draft) return;
    const body = { ...draft, threshold: spec(draft.ruleCode)?.hasThreshold && draft.threshold !== "" ? Number(draft.threshold) : null };
    const r = await act.run("save", () => esgApi<any>("/quality/rules", { method: "PUT", json: body }));
    if (r) { setOk(t("saved", { n: r.rescored.entries })); setDraft(null); st.reload(); }
  }
  async function reset(id: string) {
    const r = await act.run(`reset-${id}`, () => esgApi<any>(`/quality/rules/${id}`, { method: "DELETE" }));
    if (r) { setOk(t("removed", { n: r.rescored.entries })); st.reload(); }
  }
  const open = (r: RuleRow, o?: Override) => setDraft({
    ruleCode: r.code, metricCode: o?.metricCode ?? "*", siteType: o?.siteType ?? "*", enabled: o?.enabled ?? r.enabled,
    severity: o?.severity ?? r.severity, threshold: String((o ?? r).threshold ?? ""),
  });

  return (
    <DataState state={st} rows={8}>
      {(d) => (
        <div className="space-y-4">
          {ok && <Alert variant="success"><AlertDescription>{ok}</AlertDescription></Alert>}
          <ActionError error={act.error} />
          <Card>
            <CardHeader className="pb-3"><CardTitle className="text-base">{t("thresholdsTitle")}</CardTitle>
              <CardDescription>{t("thresholdsDesc")} <span className="font-mono text-[11px]">{t("version", { v: d.rulesVersion })}</span></CardDescription></CardHeader>
            <CardContent className="overflow-x-auto">
              <Table data-testid="threshold-table">
                <TableHeader><TableRow>
                  <TableHead>{t("check")}</TableHead><TableHead>{t("severity")}</TableHead><TableHead className="text-right">{t("threshold")}</TableHead>
                  <TableHead>{t("on")}</TableHead>{d.canEdit && <TableHead className="w-24" />}
                </TableRow></TableHeader>
                <TableBody>
                  {d.rules.map((r) => (
                    <TableRow key={r.code} data-testid={`th-row-${r.code}`} className={cn(!r.enabled && "opacity-60")}>
                      <TableCell className="text-sm"><span className="font-medium">{rule(r.code, r.title)}</span><div className="max-w-xl text-xs text-slate-500">{r.help}</div></TableCell>
                      <TableCell><SevBadge s={r.severity} t={t} /></TableCell>
                      <TableCell className="whitespace-nowrap text-right tabular-nums">{r.hasThreshold ? thr(r, r.unit) : "—"}</TableCell>
                      <TableCell className="text-sm">{r.enabled ? "✓" : "—"}</TableCell>
                      {d.canEdit && <TableCell><Button size="sm" variant="outline" onClick={() => open(r)} data-testid={`th-edit-${r.code}`}><Pencil className="h-3.5 w-3.5" /> {t("edit")}</Button></TableCell>}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-3"><CardTitle className="text-base">{t("overrides")}</CardTitle></CardHeader>
            <CardContent className="overflow-x-auto">
              {d.overrides.length === 0 ? <p className="text-sm text-slate-500">{t("noOverrides")}</p> : (
                <Table data-testid="override-table">
                  <TableHeader><TableRow>
                    <TableHead>{t("check")}</TableHead><TableHead>{t("measure")}</TableHead><TableHead>{t("siteType")}</TableHead><TableHead>{t("severity")}</TableHead>
                    <TableHead className="text-right">{t("threshold")}</TableHead><TableHead>{t("on")}</TableHead><TableHead />
                  </TableRow></TableHeader>
                  <TableBody>
                    {d.overrides.map((o) => {
                      const r = spec(o.ruleCode);
                      return (
                        <TableRow key={o.id}>
                          <TableCell className="text-sm font-medium">{rule(o.ruleCode, r?.title ?? o.ruleCode)}<div className="text-xs text-slate-500">v{o.version} · {t("by", { who: o.updatedBy ?? "—", when: fmtDateTime(o.updatedAt) })}</div></TableCell>
                          <TableCell className="text-sm">{o.metricName ?? t("any")}</TableCell>
                          <TableCell className="text-sm">{o.siteType === "*" ? t("any") : t(o.siteType as K)}</TableCell>
                          <TableCell><SevBadge s={o.severity} t={t} /></TableCell>
                          <TableCell className="text-right tabular-nums">{r?.hasThreshold ? thr(o, r.unit) : "—"}</TableCell>
                          <TableCell>{o.enabled ? "✓" : "—"}</TableCell>
                          <TableCell className="whitespace-nowrap">
                            {d.canEdit && r && <Button size="sm" variant="ghost" onClick={() => open(r, o)}><Pencil className="h-3.5 w-3.5" /></Button>}
                            {d.canEdit && <Button size="sm" variant="ghost" onClick={() => reset(o.id)} disabled={!!act.busy} aria-label={t("reset")}>{act.busy === `reset-${o.id}` ? <Spinner /> : <RotateCcw className="h-3.5 w-3.5" />}</Button>}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>

          <Dialog open={!!draft} onOpenChange={(v) => !v && setDraft(null)}>
            <DialogContent data-testid="threshold-dialog">
              {draft && (
                <>
                  <DialogHeader>
                    <DialogTitle>{t("editTitle")}: {rule(draft.ruleCode, spec(draft.ruleCode)?.title ?? "")}</DialogTitle>
                    <DialogDescription>{spec(draft.ruleCode)?.help}</DialogDescription>
                  </DialogHeader>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="th-metric">{t("measure")}</Label>
                      <Select id="th-metric" value={draft.metricCode} onValueChange={(v) => setDraft({ ...draft, metricCode: v })}>
                        <SelectItem value="*">{t("any")}</SelectItem>
                        {d.metrics.map((m) => <SelectItem key={m.code} value={m.code}>{m.name}</SelectItem>)}
                      </Select>
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="th-site">{t("siteType")}</Label>
                      <Select id="th-site" value={draft.siteType} onValueChange={(v) => setDraft({ ...draft, siteType: v })}>
                        <SelectItem value="*">{t("any")}</SelectItem>
                        {d.siteTypes.map((s) => <SelectItem key={s} value={s}>{t(s as K)}</SelectItem>)}
                      </Select>
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="th-sev">{t("severity")}</Label>
                      <Select id="th-sev" value={draft.severity} onValueChange={(v) => setDraft({ ...draft, severity: v as Severity })} data-testid="th-severity">
                        <SelectItem value="BLOCK">{t("block")}</SelectItem>
                        <SelectItem value="WARN">{t("warn")}</SelectItem>
                      </Select>
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="th-value">{t("threshold")}{spec(draft.ruleCode)?.unit ? ` (${spec(draft.ruleCode)?.unit})` : ""}</Label>
                      {spec(draft.ruleCode)?.hasThreshold
                        ? <Input id="th-value" type="number" min={0} step="any" value={draft.threshold} onChange={(e) => setDraft({ ...draft, threshold: e.target.value })} data-testid="th-value" />
                        : <p className="pt-2 text-sm text-slate-500">{t("noThreshold")}</p>}
                    </div>
                    <label className="flex items-center gap-2 text-sm sm:col-span-2">
                      <Switch checked={draft.enabled} onCheckedChange={(v) => setDraft({ ...draft, enabled: v })} aria-label={t("on")} /> {t("on")}
                    </label>
                  </div>
                  <ActionError error={act.error} />
                  <DialogFooter className="gap-2">
                    <Button variant="outline" onClick={() => setDraft(null)}>{t("cancel")}</Button>
                    <Button onClick={save} disabled={!!act.busy} data-testid="th-save">{act.busy === "save" ? <Spinner /> : null} {t("save")}</Button>
                  </DialogFooter>
                </>
              )}
            </DialogContent>
          </Dialog>
        </div>
      )}
    </DataState>
  );
}
