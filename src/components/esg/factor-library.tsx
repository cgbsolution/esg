"use client";

// Factor library (WS3): every factor with source, version, validity and citation;
// custom factors drafted by a factor manager and approved by someone else, with
// the impact preview; CSV import; rows waiting for a source check.

import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { Download, Eye, FilePlus2, Search, Upload } from "lucide-react";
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
import { DataState, Spinner, StatusBadge } from "@/components/esg/ui";
import { ActionError, useAction } from "@/components/esg/core";
import { ImpactView, type Impact } from "@/components/esg/scope3";
import { esgApi, esgDownload, esgUpload, useEsg } from "@/lib/esg/api";
import { defineMessages, useMessages } from "@/lib/esg/messages";
import { fmtDate, groupIn, groupTrim } from "@/lib/esg/format";

export type LibFactor = {
  id: string; code: string; version: number; name: string; source: string; sourceLabel: string; sourceVersion: string | null; level: string; levelLabel: string;
  region: string; activityType: string; activityLabel: string | null; activityUnit: string; scope: string; scope3Category: number | null; scope3CategoryName: string | null;
  kind: string; co2ePerUnit: number | null; gases: Record<string, number>; facilityTco2e: number | null; sharePct: number | null; co2eAr5: number | null; co2eAr6: number | null;
  gwpNote: string | null; validFrom: string; validTo: string | null; publishedDate: string | null; citation: string; citationUrl: string | null; licenceNote: string | null;
  verified: boolean; status: string; partnerId: string | null; partnerName: string | null; partnerCode: string | null; plantId: string | null; siteName: string | null;
  maker: string | null; makerId: string | null; checker: string | null; submittedAt: string | null; decidedAt: string | null; decisionNote: string | null; recalcRunId?: string | null;
  impact: Impact | null; supersedesId: string | null; needsSourceCheck: boolean; usedByScope3: boolean;
};
export type LibMeta = {
  sources: { code: string; label: string }[]; levels: { code: string; label: string }[];
  activities: { code: string; label: string; unit: string; scope: string; categories: number[] }[];
  categories: { n: number; name: string; side: string }[]; units: string[]; gases: string[]; gwpSets: string[];
  suppliers: { id: string; code: string; name: string; fy: string; category: string }[]; sites: { id: string; code: string; name: string }[];
  statuses: string[]; csvColumns: string[]; canManage: boolean; canApprove: boolean;
};

export const FL = defineMessages({
  en: {
    library: "Library", sets: "Factor sets (Scope 1 and 2)", newFactor: "New factor", importCsv: "Import CSV", template: "CSV template",
    all: "All", status: "Status", source: "Source", scope: "Scope", search: "Search code, name or citation", code: "Code", name: "Name", activity: "Applies to",
    value: "Value", validity: "Valid", empty: "No factor matches.", open: "open", perUnit: "kg CO2e / {u}", alloc: "{share}% of {t} tCO2e",
    needsCheck: "{n} factors wait for a source check: they have no value and are never used until someone enters it from the source and a second person approves it.",
    imported: "{n} factors created as drafts, {c} of them waiting for a source check.", rejected: "Rows not taken", row: "Row", reason: "Reason",
    formTitle: "New factor", formEdit: "Edit {code} v{v}", formVersion: "New version of {code}", formDesc: "Saved as a draft. It is used only after you send it for approval and someone else approves it.",
    level: "Level", supplier: "Supplier", site: "Site", region: "Region", unit: "Unit", category: "Scope 3 category", anyCategory: "Any category using the activity",
    kind: "Kind", perUnitKind: "Per unit of activity", allocKind: "Share of a supplier facility's total", co2e: "kg CO2e per unit", gasesLbl: "Or kg of each gas per unit",
    facility: "Facility total (tCO2e)", share: "Company's share of output (%)", validFrom: "Valid from", validTo: "Valid to (exclusive, optional)",
    published: "Published by the source (optional)", citation: "Citation", citationHint: "The document, table and row. Start with “To confirm:” if the value still has to be checked.",
    citationUrl: "Link (optional)", licence: "Licence note (optional)", verified: "Checked by a third party (supplier data)", sourceVersion: "Source edition (optional)",
    preview: "Preview impact", save: "Save draft", cancel: "Cancel", everyActivity: "Every activity of this supplier",
  },
});
export function useFL() {
  return useMessages(FL);
}

export function factorValue(f: Pick<LibFactor, "kind" | "co2ePerUnit" | "co2eAr5" | "activityUnit" | "facilityTco2e" | "sharePct" | "gases">, t: ReturnType<typeof useFL>): string {
  if (f.kind === "ALLOCATION") return f.facilityTco2e !== null && f.sharePct !== null ? t("alloc", { share: groupTrim(f.sharePct, 2), t: groupTrim(f.facilityTco2e, 1) }) : "—";
  const v = f.co2ePerUnit ?? f.co2eAr5;
  return v === null || v === undefined ? "—" : `${groupTrim(v, 6)} ${t("perUnit", { u: f.activityUnit })}`;
}

export function LibraryTab() {
  const t = useFL();
  const meta = useEsg<LibMeta>("/factors/library/meta");
  const [status, setStatus] = useState("");
  const [source, setSource] = useState("");
  const [scope, setScope] = useState("");
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const qs = new URLSearchParams({ ...(status && { status }), ...(source && { source }), ...(scope && { scope }), ...(query && { q: query }) }).toString();
  const list = useEsg<{ items: LibFactor[]; total: number; counts: Record<string, number> }>(`/factors/library${qs ? `?${qs}` : ""}`);
  const [form, setForm] = useState(false);
  const act = useAction();
  const fileRef = useRef<HTMLInputElement>(null);
  const [imp, setImp] = useState<{ created: { id: string; code: string; status: string }[]; rejected: { row: number; code: string | null; reason: string }[] } | null>(null);

  async function upload(file: File) {
    setImp(null);
    const r = await act.run("import", () => esgUpload<typeof imp>("/factors/library/import", file));
    if (r) { setImp(r); list.reload(); }
  }

  const counts = list.data?.counts ?? {};
  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:flex lg:flex-wrap">
          <Select aria-label={t("status")} value={status} onValueChange={setStatus} className="w-full lg:w-48" data-testid="lib-status">
            <SelectItem value="">{t("all")} ({groupIn(Object.values(counts).reduce((a, b) => a + b, 0))})</SelectItem>
            {(meta.data?.statuses ?? []).map((s) => <SelectItem key={s} value={s}>{s.replace(/_/g, " ").toLowerCase().replace(/^\w/, (x) => x.toUpperCase())} ({groupIn(counts[s] ?? 0)})</SelectItem>)}
          </Select>
          <Select aria-label={t("source")} value={source} onValueChange={setSource} className="w-full lg:w-52" data-testid="lib-source">
            <SelectItem value="">{t("source")}: {t("all")}</SelectItem>
            {(meta.data?.sources ?? []).map((s) => <SelectItem key={s.code} value={s.code}>{s.label}</SelectItem>)}
          </Select>
          <Select aria-label={t("scope")} value={scope} onValueChange={setScope} className="w-full lg:w-36" data-testid="lib-scope">
            <SelectItem value="">{t("scope")}: {t("all")}</SelectItem>
            {["S1", "S2", "S3"].map((s) => <SelectItem key={s} value={s}>Scope {s[1]}</SelectItem>)}
          </Select>
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); setQuery(q.trim()); }}>
            <Input aria-label={t("search")} placeholder={t("search")} value={q} onChange={(e) => setQ(e.target.value)} className="w-full lg:w-64" data-testid="lib-search" />
            <Button type="submit" variant="outline" size="icon" aria-label={t("search")}><Search className="h-4 w-4" /></Button>
          </form>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => act.run("tpl", () => esgDownload("/factors/library/template.csv", "factor-import-template.csv"))}><Download className="h-4 w-4" /> {t("template")}</Button>
          {meta.data?.canManage && (
            <>
              <input ref={fileRef} type="file" accept=".csv,.xlsx" className="hidden" data-testid="lib-import-file" onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f); e.target.value = ""; }} />
              <Button variant="outline" onClick={() => fileRef.current?.click()} disabled={!!act.busy} data-testid="lib-import">{act.busy === "import" ? <Spinner /> : <Upload className="h-4 w-4" />} {t("importCsv")}</Button>
              <Button onClick={() => setForm(true)} data-testid="lib-new"><FilePlus2 className="h-4 w-4" /> {t("newFactor")}</Button>
            </>
          )}
        </div>
      </div>
      <ActionError error={act.error} />
      {imp && (
        <Alert variant={imp.rejected.length ? "warning" : "success"} data-testid="lib-import-result">
          <AlertDescription className="space-y-2">
            <p>{t("imported", { n: imp.created.length, c: imp.created.filter((c) => c.status === "NEEDS_SOURCE_CHECK").length })}</p>
            {imp.rejected.length > 0 && (
              <Table>
                <TableHeader><TableRow><TableHead>{t("row")}</TableHead><TableHead>{t("code")}</TableHead><TableHead>{t("reason")}</TableHead></TableRow></TableHeader>
                <TableBody>{imp.rejected.map((r) => <TableRow key={r.row} data-testid="lib-import-rejected"><TableCell>{r.row}</TableCell><TableCell className="font-mono text-xs">{r.code ?? "—"}</TableCell><TableCell className="text-sm">{r.reason}</TableCell></TableRow>)}</TableBody>
              </Table>
            )}
          </AlertDescription>
        </Alert>
      )}
      {(counts.NEEDS_SOURCE_CHECK ?? 0) > 0 && !status && (
        <Alert variant="warning" data-testid="lib-needs-check"><AlertDescription>{t("needsCheck", { n: counts.NEEDS_SOURCE_CHECK })}</AlertDescription></Alert>
      )}
      <Card>
        <CardContent className="pt-4">
          <DataState state={list} rows={8}>
            {(d) => d.items.length === 0 ? <p className="py-6 text-center text-sm text-slate-500">{t("empty")}</p> : (
              <Table data-testid="lib-table">
                <TableHeader><TableRow><TableHead>{t("code")}</TableHead><TableHead className="min-w-[220px]">{t("name")}</TableHead><TableHead>{t("activity")}</TableHead><TableHead className="text-right">{t("value")}</TableHead><TableHead>{t("validity")}</TableHead><TableHead>{t("status")}</TableHead></TableRow></TableHeader>
                <TableBody>
                  {d.items.map((f) => (
                    <TableRow key={f.id} data-testid={`lib-row-${f.code}`} data-status={f.status}>
                      <TableCell className="whitespace-nowrap font-mono text-xs"><Link href={`/factors/library/${f.id}`} className="text-primary-700 hover:underline" data-testid="lib-open">{f.code}</Link> <span className="text-slate-500">v{f.version}</span></TableCell>
                      <TableCell className="text-sm">{f.name}<div className="text-xs text-slate-500">{f.sourceLabel}{f.sourceVersion ? ` · ${f.sourceVersion}` : ""}</div></TableCell>
                      <TableCell className="text-xs text-slate-700">{f.activityType === "*" ? t("everyActivity") : f.activityLabel ?? f.activityType}<div className="text-slate-500">Scope {f.scope[1]}{f.scope3Category ? ` · Cat ${f.scope3Category}` : ""} · {f.levelLabel}{f.partnerName ? ` · ${f.partnerName}` : ""}</div></TableCell>
                      <TableCell className="whitespace-nowrap text-right tabular-nums text-sm">{factorValue(f, t)}</TableCell>
                      <TableCell className="whitespace-nowrap text-xs">{fmtDate(f.validFrom)} → {f.validTo ? fmtDate(f.validTo) : t("open")}</TableCell>
                      <TableCell><StatusBadge status={f.status} /></TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </DataState>
        </CardContent>
      </Card>
      {form && meta.data && <FactorForm meta={meta.data} onClose={() => setForm(false)} onSaved={(f) => { setForm(false); window.location.assign(`/factors/library/${f.id}`); }} />}
    </div>
  );
}

type FormState = {
  name: string; code: string; source: string; sourceVersion: string; region: string; activityType: string; activityUnit: string; scope: string; scope3Category: string;
  level: string; partnerId: string; plantId: string; kind: string; co2ePerUnit: string; gases: Record<string, string>; facilityTco2e: string; sharePct: string;
  validFrom: string; validTo: string; publishedDate: string; citation: string; citationUrl: string; licenceNote: string; verified: boolean;
};

function initial(f?: LibFactor): FormState {
  return {
    name: f?.name ?? "", code: f?.code ?? "", source: f?.source ?? "CUSTOM", sourceVersion: f?.sourceVersion ?? "", region: f?.region ?? "IN",
    activityType: f?.activityType ?? "", activityUnit: f?.activityUnit ?? "", scope: f?.scope ?? "S3", scope3Category: f?.scope3Category ? String(f.scope3Category) : "",
    level: f?.level ?? "DEFAULT", partnerId: f?.partnerId ?? "", plantId: f?.plantId ?? "", kind: f?.kind ?? "PER_UNIT",
    co2ePerUnit: f?.co2ePerUnit !== null && f?.co2ePerUnit !== undefined ? String(f.co2ePerUnit) : "",
    gases: Object.fromEntries(Object.entries(f?.gases ?? {}).map(([k, v]) => [k, String(v)])), facilityTco2e: f?.facilityTco2e != null ? String(f.facilityTco2e) : "",
    sharePct: f?.sharePct != null ? String(f.sharePct) : "", validFrom: f?.validFrom ?? "", validTo: f?.validTo ?? "", publishedDate: f?.publishedDate ?? "",
    citation: f?.citation ?? "", citationUrl: f?.citationUrl ?? "", licenceNote: f?.licenceNote ?? "", verified: f?.verified ?? false,
  };
}

/** Create a factor, edit a draft, or start a new version of an approved one. */
export function FactorForm({ meta, factor, mode = "create", onClose, onSaved }: {
  meta: LibMeta; factor?: LibFactor; mode?: "create" | "edit" | "version"; onClose: () => void; onSaved: (f: LibFactor) => void;
}) {
  const t = useFL();
  const [s, setS] = useState<FormState>(() => initial(factor));
  const [impact, setImpact] = useState<Impact | null>(null);
  const act = useAction();
  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => { setS((x) => ({ ...x, [k]: v })); setImpact(null); };
  const act0 = meta.activities.find((a) => a.code === s.activityType);
  const acts = useMemo(() => meta.activities.filter((a) => a.scope === s.scope), [meta.activities, s.scope]);
  const cats = act0?.categories.length ? meta.categories.filter((c) => act0.categories.includes(c.n)) : meta.categories;

  function body() {
    const gases = Object.fromEntries(Object.entries(s.gases).filter(([, v]) => v.trim() !== "").map(([k, v]) => [k, Number(v)]));
    return {
      ...(mode === "create" && s.code.trim() ? { code: s.code.trim().toUpperCase() } : {}), ...(mode === "version" && factor ? { supersedesId: factor.id } : {}),
      name: s.name.trim(), source: s.source, sourceVersion: s.sourceVersion.trim() || null, region: s.region.trim().toUpperCase() || "IN",
      activityType: s.activityType, activityUnit: s.activityType === "*" ? "INR" : act0?.unit ?? s.activityUnit, scope: s.scope,
      scope3Category: s.scope === "S3" && s.scope3Category ? Number(s.scope3Category) : null, level: s.level,
      partnerId: s.level === "SUPPLIER" ? s.partnerId || null : null, plantId: s.level === "SITE" ? s.plantId || null : null, kind: s.kind,
      co2ePerUnit: s.kind === "PER_UNIT" && s.co2ePerUnit.trim() !== "" ? Number(s.co2ePerUnit) : null, gases: s.kind === "PER_UNIT" && Object.keys(gases).length ? gases : null,
      facilityTco2e: s.kind === "ALLOCATION" && s.facilityTco2e ? Number(s.facilityTco2e) : null, sharePct: s.kind === "ALLOCATION" && s.sharePct ? Number(s.sharePct) : null,
      validFrom: s.validFrom, validTo: s.validTo || null, publishedDate: s.publishedDate || null, citation: s.citation.trim(), citationUrl: s.citationUrl.trim() || null,
      licenceNote: s.licenceNote.trim() || null, verified: s.verified,
    };
  }
  async function preview() {
    const r = await act.run("preview", () => esgApi<Impact>("/factors/library/impact", { method: "POST", json: body() }));
    if (r) setImpact(r);
  }
  async function save() {
    const r = await act.run("save", () => mode === "edit" && factor
      ? esgApi<LibFactor>(`/factors/library/${factor.id}`, { method: "PUT", json: body() })
      : esgApi<LibFactor>("/factors/library", { method: "POST", json: body() }));
    if (r) onSaved(r);
  }
  const title = mode === "edit" && factor ? t("formEdit", { code: factor.code, v: factor.version }) : mode === "version" && factor ? t("formVersion", { code: factor.code }) : t("formTitle");
  const field = "space-y-1.5 min-w-0";

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto" data-testid="factor-form">
        <DialogHeader><DialogTitle>{title}</DialogTitle><DialogDescription>{t("formDesc")}</DialogDescription></DialogHeader>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className={`${field} sm:col-span-2`}><Label htmlFor="ff-name">{t("name")}</Label><Input id="ff-name" value={s.name} onChange={(e) => set("name", e.target.value)} data-testid="ff-name" /></div>
          {mode === "create" && <div className={field}><Label htmlFor="ff-code">{t("code")}</Label><Input id="ff-code" value={s.code} onChange={(e) => set("code", e.target.value)} placeholder="CUSTOM_…" data-testid="ff-code" /></div>}
          <div className={field}><Label>{t("source")}</Label>
            <Select aria-label={t("source")} value={s.source} onValueChange={(v) => set("source", v)} data-testid="ff-source">{meta.sources.map((x) => <SelectItem key={x.code} value={x.code}>{x.label}</SelectItem>)}</Select></div>
          <div className={field}><Label htmlFor="ff-sv">{t("sourceVersion")}</Label><Input id="ff-sv" value={s.sourceVersion} onChange={(e) => set("sourceVersion", e.target.value)} /></div>
          <div className={field}><Label>{t("scope")}</Label>
            <Select aria-label={t("scope")} value={s.scope} onValueChange={(v) => { set("scope", v); set("activityType", ""); }} data-testid="ff-scope">{["S1", "S2", "S3"].map((x) => <SelectItem key={x} value={x}>Scope {x[1]}</SelectItem>)}</Select></div>
          <div className={field}><Label>{t("level")}</Label>
            <Select aria-label={t("level")} value={s.level} onValueChange={(v) => set("level", v)} data-testid="ff-level">{meta.levels.map((x) => <SelectItem key={x.code} value={x.code}>{x.label}</SelectItem>)}</Select></div>
          {s.level === "SUPPLIER" && <div className={field}><Label>{t("supplier")}</Label>
            <Select aria-label={t("supplier")} value={s.partnerId} onValueChange={(v) => set("partnerId", v)} data-testid="ff-supplier"><SelectItem value="" disabled>—</SelectItem>{meta.suppliers.map((x) => <SelectItem key={x.id} value={x.id}>{x.name} · {x.code}</SelectItem>)}</Select></div>}
          {s.level === "SITE" && <div className={field}><Label>{t("site")}</Label>
            <Select aria-label={t("site")} value={s.plantId} onValueChange={(v) => set("plantId", v)} data-testid="ff-site"><SelectItem value="" disabled>—</SelectItem>{meta.sites.map((x) => <SelectItem key={x.id} value={x.id}>{x.code} · {x.name}</SelectItem>)}</Select></div>}
          <div className={field}><Label>{t("activity")}</Label>
            <Select aria-label={t("activity")} value={s.activityType} onValueChange={(v) => set("activityType", v)} data-testid="ff-activity">
              <SelectItem value="" disabled>—</SelectItem>
              {s.level === "SUPPLIER" && <SelectItem value="*">{t("everyActivity")}</SelectItem>}
              {acts.map((a) => <SelectItem key={a.code} value={a.code}>{a.label} ({a.unit})</SelectItem>)}
            </Select></div>
          {s.scope === "S3" && <div className={field}><Label>{t("category")}</Label>
            <Select aria-label={t("category")} value={s.scope3Category} onValueChange={(v) => set("scope3Category", v)} data-testid="ff-category">
              <SelectItem value="">{t("anyCategory")}</SelectItem>{cats.map((c) => <SelectItem key={c.n} value={String(c.n)}>Cat {c.n} · {c.name}</SelectItem>)}</Select></div>}
          <div className={field}><Label htmlFor="ff-region">{t("region")}</Label><Input id="ff-region" value={s.region} onChange={(e) => set("region", e.target.value)} placeholder="IN, IN-KA, GLOBAL" /></div>
          <div className={field}><Label>{t("kind")}</Label>
            <Select aria-label={t("kind")} value={s.kind} onValueChange={(v) => set("kind", v)} data-testid="ff-kind"><SelectItem value="PER_UNIT">{t("perUnitKind")}</SelectItem><SelectItem value="ALLOCATION">{t("allocKind")}</SelectItem></Select></div>
          {s.kind === "PER_UNIT" ? (
            <>
              <div className={field}><Label htmlFor="ff-co2e">{t("co2e")}{act0 ? ` (${act0.unit})` : ""}</Label><Input id="ff-co2e" type="number" step="any" min="0" value={s.co2ePerUnit} onChange={(e) => set("co2ePerUnit", e.target.value)} data-testid="ff-co2e" /></div>
              <fieldset className="min-w-0 space-y-1.5 sm:col-span-2"><legend className="text-sm font-medium text-slate-800">{t("gasesLbl")}</legend>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{["CO2", "CH4", "N2O", ...meta.gases.filter((g) => !["CO2", "CH4", "N2O", "CH4_FOSSIL"].includes(g))].map((g) => (
                  <Input key={g} type="number" step="any" min="0" aria-label={g} placeholder={g} value={s.gases[g] ?? ""} onChange={(e) => set("gases", { ...s.gases, [g]: e.target.value })} data-testid={`ff-gas-${g}`} />
                ))}</div></fieldset>
            </>
          ) : (
            <>
              <div className={field}><Label htmlFor="ff-fac">{t("facility")}</Label><Input id="ff-fac" type="number" step="any" min="0" value={s.facilityTco2e} onChange={(e) => set("facilityTco2e", e.target.value)} data-testid="ff-facility" /></div>
              <div className={field}><Label htmlFor="ff-share">{t("share")}</Label><Input id="ff-share" type="number" step="any" min="0" max="100" value={s.sharePct} onChange={(e) => set("sharePct", e.target.value)} data-testid="ff-share" /></div>
            </>
          )}
          <div className={field}><Label htmlFor="ff-from">{t("validFrom")}</Label><Input id="ff-from" type="date" value={s.validFrom} onChange={(e) => set("validFrom", e.target.value)} data-testid="ff-from" /></div>
          <div className={field}><Label htmlFor="ff-to">{t("validTo")}</Label><Input id="ff-to" type="date" value={s.validTo} onChange={(e) => set("validTo", e.target.value)} data-testid="ff-to" /></div>
          <div className={field}><Label htmlFor="ff-pub">{t("published")}</Label><Input id="ff-pub" type="date" value={s.publishedDate} onChange={(e) => set("publishedDate", e.target.value)} /></div>
          <div className={`${field} sm:col-span-2`}><Label htmlFor="ff-cite">{t("citation")}</Label><Textarea id="ff-cite" rows={2} value={s.citation} onChange={(e) => set("citation", e.target.value)} data-testid="ff-citation" /><p className="text-xs text-slate-500">{t("citationHint")}</p></div>
          <div className={field}><Label htmlFor="ff-url">{t("citationUrl")}</Label><Input id="ff-url" value={s.citationUrl} onChange={(e) => set("citationUrl", e.target.value)} placeholder="https://" /></div>
          <div className={field}><Label htmlFor="ff-lic">{t("licence")}</Label><Input id="ff-lic" value={s.licenceNote} onChange={(e) => set("licenceNote", e.target.value)} /></div>
          {s.level === "SUPPLIER" && <label className="flex items-center gap-2 text-sm sm:col-span-2"><Checkbox checked={s.verified} onCheckedChange={(v) => set("verified", v === true)} /> {t("verified")}</label>}
        </div>
        {impact && <Card><CardHeader className="pb-2"><CardTitle className="text-sm">{t("preview")}</CardTitle></CardHeader><CardContent><ImpactView impact={impact} testId="ff-impact" /></CardContent></Card>}
        <ActionError error={act.error} />
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={onClose}>{t("cancel")}</Button>
          <Button variant="outline" onClick={preview} disabled={!!act.busy || !s.activityType || !s.validFrom} data-testid="ff-preview">{act.busy === "preview" ? <Spinner /> : <Eye className="h-4 w-4" />} {t("preview")}</Button>
          <Button onClick={save} disabled={!!act.busy || !s.activityType || !s.validFrom} data-testid="ff-save">{act.busy === "save" ? <Spinner /> : <FilePlus2 className="h-4 w-4" />} {t("save")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function SourceCheckBadge() {
  return <Badge className="border-amber-300 bg-amber-50 text-amber-900">Needs source check</Badge>;
}
