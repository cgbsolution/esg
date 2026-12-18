"use client";

// Bill reading for administrators (WS2A): how often what was read was kept
// without a change, per document type, issuer and field, whether the reader's
// confidence predicts corrections, and the meters bills are matched to.

import { useMemo, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectItem } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { RequirePerm, useEsgMe } from "@/components/esg/esg-provider";
import { DataState, Spinner } from "@/components/esg/ui";
import { ActionError, useAction } from "@/components/esg/core";
import { esgApi, useEsg } from "@/lib/esg/api";
import { groupIn } from "@/lib/esg/format";
import { defineMessages, useMessages } from "@/lib/esg/messages";
import { cn } from "@/lib/utils";

const M = defineMessages({
  en: {
    title: "Bill reading", desc: "How well bills are read, and the meters they are matched to.", accuracy: "Accuracy", meters: "Site meters",
    byType: "By document type and issuer", byTypeDesc: "A value counts as kept when the contributor confirmed it without changing it.",
    type: "Document type", issuer: "Issuer", docs: "Documents", fields: "Fields", kept: "Kept without change", conf: "Average confidence",
    byField: "By field", field: "Field", allTypes: "All document types", bands: "Does confidence predict corrections?",
    bandsDesc: "Fields grouped by the reader's confidence. Low bands should be corrected more often; if not, the low-confidence threshold needs tuning.",
    band: "Confidence", prompts: "Prompt versions in use", none: "No document has been confirmed yet.",
    site: "Site", kind: "Kind", account: "Account / consumer number", meterNo: "Meter number", label: "Label", add: "Add meter", remove: "Remove",
    meterDesc: "A bill whose account number is on this list is matched to its site, and a bill uploaded for another site is stopped.",
    noMeters: "No meters yet.", added: "Meter added.", ELECTRICITY: "Electricity", OPEN_ACCESS: "Open access", WATER: "Water", GAS: "Gas (PNG)",
  },
});
type T = ReturnType<typeof useMessages<keyof typeof M.en>>;

type Acc = {
  groups: { docType: string; docTypeLabel: string; issuer: string | null; documents: number; fields: number; kept: number; rate: number | null; confidence: number | null }[];
  fields: { docType: string; field: string; label: string; count: number; kept: number; rate: number | null; confidence: number | null }[];
  bands: { from: number; to: number; fields: number; kept: number }[];
  prompts: string[];
};
type Meter = { id: string; plantId: string; siteCode: string; siteName: string; kind: string; issuer: string | null; accountNo: string; meterNo: string | null; label: string | null };

const pct = (r: number | null) => (r === null ? "—" : `${(r * 100).toFixed(1)}%`);

/** A rate as a figure with a thin bar under it; the figure is the value, the bar only helps the eye. */
function Rate({ r, n }: { r: number | null; n?: number }) {
  return (
    <div className="min-w-[120px]">
      <span className="tabular-nums">{pct(r)}</span>{n !== undefined && <span className="ml-1 text-xs text-slate-500">({groupIn(n)})</span>}
      <div className="mt-1 h-1.5 w-full rounded-full bg-slate-200" aria-hidden>
        <div className={cn("h-full rounded-full", r !== null && r < 0.9 ? "bg-amber-500" : "bg-primary-600")} style={{ width: `${(r ?? 0) * 100}%` }} />
      </div>
    </div>
  );
}

export default function IntakeAdminPage() {
  return (
    <RequirePerm perm="ESG.ADMIN">
      <Admin />
    </RequirePerm>
  );
}

function Admin() {
  const t = useMessages(M);
  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <PageHeader title={t("title")} description={t("desc")} />
      <Tabs defaultValue="accuracy">
        <TabsList>
          <TabsTrigger value="accuracy" data-testid="tab-accuracy">{t("accuracy")}</TabsTrigger>
          <TabsTrigger value="meters" data-testid="tab-meters">{t("meters")}</TabsTrigger>
        </TabsList>
        <TabsContent value="accuracy" className="pt-5"><Accuracy t={t} /></TabsContent>
        <TabsContent value="meters" className="pt-5"><Meters t={t} /></TabsContent>
      </Tabs>
    </div>
  );
}

function Accuracy({ t }: { t: T }) {
  const st = useEsg<Acc>("/intake/accuracy");
  const [type, setType] = useState("");
  return (
    <DataState state={st}>
      {(d) => {
        if (!d.groups.length) return <p className="py-8 text-center text-sm text-slate-500" data-testid="accuracy-empty">{t("none")}</p>;
        const types = Array.from(new Map(d.groups.map((g) => [g.docType, g.docTypeLabel])).entries());
        const fields = d.fields.filter((f) => !type || f.docType === type);
        return (
          <div className="space-y-5">
            <Card>
              <CardHeader className="pb-2"><CardTitle className="text-base">{t("byType")}</CardTitle><CardDescription>{t("byTypeDesc")}</CardDescription></CardHeader>
              <CardContent className="overflow-x-auto">
                <Table data-testid="accuracy-groups">
                  <TableHeader><TableRow>
                    <TableHead>{t("type")}</TableHead><TableHead>{t("issuer")}</TableHead><TableHead className="text-right">{t("docs")}</TableHead>
                    <TableHead className="text-right">{t("fields")}</TableHead><TableHead>{t("kept")}</TableHead><TableHead className="text-right">{t("conf")}</TableHead>
                  </TableRow></TableHeader>
                  <TableBody>
                    {d.groups.map((g) => (
                      <TableRow key={`${g.docType}${g.issuer}`}>
                        <TableCell>{g.docTypeLabel}</TableCell><TableCell>{g.issuer ?? "—"}</TableCell>
                        <TableCell className="text-right tabular-nums">{g.documents}</TableCell><TableCell className="text-right tabular-nums">{g.fields}</TableCell>
                        <TableCell><Rate r={g.rate} /></TableCell><TableCell className="text-right tabular-nums">{pct(g.confidence)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
            <div className="grid gap-5 lg:grid-cols-5">
              <Card className="lg:col-span-3">
                <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 pb-2">
                  <CardTitle className="text-base">{t("byField")}</CardTitle>
                  <Select aria-label={t("type")} value={type} onValueChange={setType} className="w-64">
                    <SelectItem value="">{t("allTypes")}</SelectItem>
                    {types.map(([c, l]) => <SelectItem key={c} value={c}>{l}</SelectItem>)}
                  </Select>
                </CardHeader>
                <CardContent className="overflow-x-auto">
                  <Table data-testid="accuracy-fields">
                    <TableHeader><TableRow>
                      <TableHead>{t("field")}</TableHead><TableHead>{t("kept")}</TableHead><TableHead className="text-right">{t("conf")}</TableHead>
                    </TableRow></TableHeader>
                    <TableBody>
                      {fields.map((f) => (
                        <TableRow key={`${f.docType}${f.field}`}>
                          <TableCell>{f.label}{!type && <span className="block text-xs text-slate-500">{types.find(([c]) => c === f.docType)?.[1]}</span>}</TableCell>
                          <TableCell><Rate r={f.rate} n={f.count} /></TableCell><TableCell className="text-right tabular-nums">{pct(f.confidence)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
              <Card className="lg:col-span-2">
                <CardHeader className="pb-2"><CardTitle className="text-base">{t("bands")}</CardTitle><CardDescription>{t("bandsDesc")}</CardDescription></CardHeader>
                <CardContent className="space-y-4">
                  <Table data-testid="accuracy-bands">
                    <TableHeader><TableRow><TableHead>{t("band")}</TableHead><TableHead>{t("kept")}</TableHead></TableRow></TableHeader>
                    <TableBody>
                      {d.bands.map((b) => (
                        <TableRow key={b.from}>
                          <TableCell className="tabular-nums">{Math.round(b.from * 100)}–{Math.round(b.to * 100)}%</TableCell>
                          <TableCell><Rate r={b.fields ? b.kept / b.fields : null} n={b.fields} /></TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                  <div>
                    <p className="text-sm font-medium text-slate-800">{t("prompts")}</p>
                    <ul className="mt-1 flex flex-wrap gap-1.5">{d.prompts.map((p) => <li key={p}><code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">{p}</code></li>)}</ul>
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        );
      }}
    </DataState>
  );
}

function Meters({ t }: { t: T }) {
  const { me } = useEsgMe();
  const st = useEsg<{ items: Meter[]; kinds: string[] }>("/intake/meters");
  const blank = { plantId: "", kind: "ELECTRICITY", accountNo: "", issuer: "", meterNo: "", label: "" };
  const [f, setF] = useState(blank);
  const act = useAction();
  const sites = useMemo(() => [...me.sites].sort((a, b) => a.code.localeCompare(b.code)), [me.sites]);
  const kindLabel = (k: string) => (k in M.en ? t(k as keyof typeof M.en) : k);

  async function add() {
    const r = await act.run("add", () => esgApi("/intake/meters", { method: "POST", json: { ...f, issuer: f.issuer || null, meterNo: f.meterNo || null, label: f.label || null } }));
    if (r) { setF(blank); st.reload(); }
  }
  async function remove(id: string) {
    const r = await act.run(`rm-${id}`, () => esgApi(`/intake/meters/${id}`, { method: "DELETE" }));
    if (r) st.reload();
  }

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-base">{t("add")}</CardTitle><CardDescription>{t("meterDesc")}</CardDescription></CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-3">
          <div className="space-y-1.5"><Label htmlFor="m-site">{t("site")}</Label>
            <Select id="m-site" value={f.plantId} onValueChange={(v) => setF({ ...f, plantId: v })} data-testid="meter-site">
              <SelectItem value="" disabled>—</SelectItem>
              {sites.map((s) => <SelectItem key={s.id} value={s.id}>{s.code} · {s.name}</SelectItem>)}
            </Select></div>
          <div className="space-y-1.5"><Label htmlFor="m-kind">{t("kind")}</Label>
            <Select id="m-kind" value={f.kind} onValueChange={(v) => setF({ ...f, kind: v })}>
              {(st.data?.kinds ?? ["ELECTRICITY"]).map((k) => <SelectItem key={k} value={k}>{kindLabel(k)}</SelectItem>)}
            </Select></div>
          <div className="space-y-1.5"><Label htmlFor="m-acc">{t("account")}</Label><Input id="m-acc" value={f.accountNo} onChange={(e) => setF({ ...f, accountNo: e.target.value })} data-testid="meter-account" /></div>
          <div className="space-y-1.5"><Label htmlFor="m-iss">{t("issuer")}</Label><Input id="m-iss" value={f.issuer} onChange={(e) => setF({ ...f, issuer: e.target.value })} /></div>
          <div className="space-y-1.5"><Label htmlFor="m-no">{t("meterNo")}</Label><Input id="m-no" value={f.meterNo} onChange={(e) => setF({ ...f, meterNo: e.target.value })} /></div>
          <div className="space-y-1.5"><Label htmlFor="m-label">{t("label")}</Label><Input id="m-label" value={f.label} onChange={(e) => setF({ ...f, label: e.target.value })} /></div>
          <div className="sm:col-span-3 flex justify-end">
            <Button onClick={add} disabled={!f.plantId || f.accountNo.trim().length < 3 || !!act.busy} data-testid="meter-add">{act.busy === "add" ? <Spinner /> : <Plus className="h-4 w-4" />} {t("add")}</Button>
          </div>
          <div className="sm:col-span-3"><ActionError error={act.error} /></div>
        </CardContent>
      </Card>
      <DataState state={st}>
        {(d) => !d.items.length ? <p className="py-8 text-center text-sm text-slate-500">{t("noMeters")}</p> : (
          <Card>
            <CardContent className="overflow-x-auto pt-5">
              <Table data-testid="meter-list">
                <TableHeader><TableRow>
                  <TableHead>{t("site")}</TableHead><TableHead>{t("kind")}</TableHead><TableHead>{t("account")}</TableHead><TableHead>{t("issuer")}</TableHead>
                  <TableHead>{t("meterNo")}</TableHead><TableHead>{t("label")}</TableHead><TableHead />
                </TableRow></TableHeader>
                <TableBody>
                  {d.items.map((m) => (
                    <TableRow key={m.id} data-testid={`meter-${m.accountNo}`}>
                      <TableCell>{m.siteCode}<span className="block text-xs text-slate-500">{m.siteName}</span></TableCell>
                      <TableCell>{kindLabel(m.kind)}</TableCell><TableCell className="font-mono text-sm">{m.accountNo}</TableCell>
                      <TableCell>{m.issuer ?? "—"}</TableCell><TableCell className="font-mono text-sm">{m.meterNo ?? "—"}</TableCell>
                      <TableCell className={cn("text-sm", /^(TODO|To confirm)/.test(m.label ?? "") && "text-amber-800")}>{m.label ?? "—"}</TableCell>
                      <TableCell className="text-right">
                        <Button size="sm" variant="ghost" onClick={() => remove(m.id)} disabled={!!act.busy} aria-label={`${t("remove")} ${m.accountNo}`}><Trash2 className="h-4 w-4" /></Button>
                      </TableCell>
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
