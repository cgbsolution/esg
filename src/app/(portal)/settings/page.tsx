"use client";

// Settings (ESG admin): the company's name and branding, its sites, which
// features are on, cited parameters, AI assistance and its usage, and the
// background jobs and mail. Every change is written to the audit trail.

import { useEffect, useState } from "react";
import { Bot, CheckCircle2, Pencil, Save } from "lucide-react";
import { PageHeader } from "@/components/page-header";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { RequirePerm, useEsgMe, type EsgSite } from "@/components/esg/esg-provider";
import { DataState, Spinner } from "@/components/esg/ui";
import { ActionError, useAction } from "@/components/esg/core";
import { esgApi, useEsg } from "@/lib/esg/api";
import { fmtDateTime, groupIn } from "@/lib/esg/format";
import { LOCALES } from "@/lib/esg/i18n";
import { defineMessages, useMessages } from "@/lib/esg/messages";

type Display = { tile: number; intensity: number; ltifr: number; percent: number; count: number; currency: number };
type Settings = {
  companyName: string; shortName: string; cin: string | null; logoUrl: string | null; fyStartMonth: number; display: Display;
  xbrlEntryPoint: string | null; xbrlTaxonomyVersion: string | null; aiEnabled: boolean; aiProvider: string; defaultLocale: string;
};
type Flag = { code: string; label: string; enabled: boolean };
type Param = { code: string; label: string; unit: string | null; help: string; default: number | null; value: number | null; version: number; source: string | null; sourceYear: string | null; status: string; note: string | null };
type AiUsage = {
  totals: { purpose: string; model: string; calls: number; inputTokens: number; outputTokens: number; pages: number; avgLatencyMs: number; failed: number }[];
  calls: { id: string; at: string; purpose: string; provider: string; model: string; promptVersion: string; latencyMs: number | null; status: string; error: string | null; user: string | null }[];
};
type Jobs = { runner: string; schedules: { job: string; cron: string }[]; runs: { id: string; job: string; status: string; attempt: number; startedAt: string; finishedAt: string | null; error: string | null }[] };
type Outbox = { sending: boolean; messages: { id: string; to: string; template: string; locale: string; subject: string; status: string; createdAt: string }[] };

const M = defineMessages({
  en: {
    title: "Settings",
    desc: "Company-wide settings. Every change is written to the audit trail.",
    tabCompany: "Company", tabSites: "Sites", tabFeatures: "Features", tabParams: "Parameters", tabAi: "AI", tabJobs: "Jobs and mail",
    company: "Company", companyDesc: "How the company is named across the portal, its reports and its emails.",
    companyName: "Registered name", shortName: "Short name", cin: "CIN", logoUrl: "Logo address (https:// or /path)",
    locale: "Default language", localeHelp: "Language of the contributor, checker and supplier screens until a person chooses their own.",
    display: "Decimals shown", displayDesc: "Display only: stored figures, lineage and exports keep full precision.",
    dTile: "Figures on tiles", dIntensity: "Intensities", dLtifr: "LTIFR", dPercent: "Percentages", dCount: "Counts", dCurrency: "Rupee amounts",
    xbrl: "XBRL filing", xbrlEntry: "Taxonomy entry point", xbrlVersion: "Taxonomy version",
    save: "Save", saved: "Saved.",
    sitesDesc: "Names, towns and headcount of each site. Placeholder names stay until someone here replaces them.",
    code: "Code", name: "Name", town: "Town", state: "State", type: "Type", headcount: "Headcount", edit: "Edit", editSite: "Edit {code}",
    siteSaved: "Site saved.", cancel: "Cancel",
    featuresDesc: "Turn whole features on or off for this company. People without the feature see no trace of it.",
    paramsDesc: "Numbers the calculations borrow from outside sources. A value without a source is marked as needing a source check and is not shown as fact.",
    value: "Value", source: "Source", year: "Year", status: "Status", version: "Version", none: "Not set", saveParam: "Save parameter",
    statusVerified: "Cited", statusCheck: "Needs source check", statusDefault: "Not set",
    ai: "AI assistance", aiDesc: "AI reads documents and drafts text. It never computes a reported number, and anything it produces waits for a named person to approve it.",
    aiEnabled: "AI enabled", aiEnabledHelp: "When off, every AI button, panel and link is hidden for everyone.", provider: "Provider",
    usage: "Usage", usageDesc: "Every model call, with its purpose, prompt version, tokens and time. No document text or keys are kept here.",
    purpose: "Purpose", model: "Model", calls: "Calls", tokens: "Tokens in / out", pages: "Pages", latency: "Avg time", failed: "Failed",
    noCalls: "No AI calls yet.", when: "When", who: "Who",
    jobs: "Background jobs", runner: "Runner: {runner}", schedule: "Schedules (India time)", recent: "Recent runs", noRuns: "No runs yet.",
    job: "Job", started: "Started", attempt: "Try", mail: "Mail", mailOn: "Mail is sent through the configured server.",
    mailOff: "No mail server is configured, so messages are kept here and not sent.", to: "To", subject: "Subject", noMail: "No messages yet.",
  },
});
type K = keyof typeof M.en;

const PROVIDERS = [
  { v: "mock", l: "Offline (no network, fixed answers)" },
  { v: "anthropic", l: "Anthropic Claude" },
  { v: "azure_openai", l: "Azure OpenAI (India region)" },
];
const DISPLAY_KEYS: [keyof Display, K][] = [["tile", "dTile"], ["intensity", "dIntensity"], ["ltifr", "dLtifr"], ["percent", "dPercent"], ["count", "dCount"], ["currency", "dCurrency"]];

export default function SettingsPage() {
  return (
    <RequirePerm perm="ESG.ADMIN">
      <SettingsView />
    </RequirePerm>
  );
}

function SettingsView() {
  const { me } = useEsgMe();
  const t = useMessages(M, me.defaultLocale);
  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <PageHeader title={t("title")} description={t("desc")} breadcrumbs={[{ label: t("title") }]} />
      <Tabs defaultValue="company">
        <TabsList className="flex-wrap">
          <TabsTrigger value="company" data-testid="tab-company">{t("tabCompany")}</TabsTrigger>
          <TabsTrigger value="sites" data-testid="tab-sites">{t("tabSites")}</TabsTrigger>
          <TabsTrigger value="features" data-testid="tab-features">{t("tabFeatures")}</TabsTrigger>
          <TabsTrigger value="params" data-testid="tab-params">{t("tabParams")}</TabsTrigger>
          <TabsTrigger value="ai" data-testid="tab-ai">{t("tabAi")}</TabsTrigger>
          <TabsTrigger value="jobs" data-testid="tab-jobs">{t("tabJobs")}</TabsTrigger>
        </TabsList>
        <TabsContent value="company" className="space-y-5"><CompanyTab t={t} /></TabsContent>
        <TabsContent value="sites"><SitesTab t={t} /></TabsContent>
        <TabsContent value="features"><FeaturesTab t={t} /></TabsContent>
        <TabsContent value="params"><ParamsTab t={t} /></TabsContent>
        <TabsContent value="ai" className="space-y-5"><AiTab t={t} /></TabsContent>
        <TabsContent value="jobs" className="space-y-5"><JobsTab t={t} /></TabsContent>
      </Tabs>
    </div>
  );
}

type T = (k: K, v?: Record<string, string | number>) => string;

function useSettingsForm() {
  const { reload } = useEsgMe();
  const st = useEsg<Settings>("/settings");
  const [form, setForm] = useState<Settings | null>(null);
  const [saved, setSaved] = useState(false);
  const act = useAction();
  useEffect(() => { if (st.data) setForm(st.data); }, [st.data]);
  async function save(fields: (keyof Settings)[]) {
    if (!form) return;
    setSaved(false);
    const json = Object.fromEntries(fields.map((f) => [f, form[f]]));
    const r = await act.run("save", () => esgApi("/settings", { method: "PATCH", json }));
    if (r) { setSaved(true); st.reload(); reload(); }
  }
  return { st, form, setForm, saved, act, save };
}

function Field({ id, label, children, help }: { id: string; label: string; children: React.ReactNode; help?: string }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {help && <p className="text-xs text-slate-500">{help}</p>}
    </div>
  );
}

function CompanyTab({ t }: { t: T }) {
  const { st, form, setForm, saved, act, save } = useSettingsForm();
  return (
    <DataState state={st} rows={4}>
      {() => form && (
        <>
          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-base">{t("company")}</CardTitle><CardDescription>{t("companyDesc")}</CardDescription></CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <Field id="company-name" label={t("companyName")}><Input id="company-name" value={form.companyName} onChange={(e) => setForm({ ...form, companyName: e.target.value })} data-testid="company-name" /></Field>
              <Field id="short-name" label={t("shortName")}><Input id="short-name" value={form.shortName} onChange={(e) => setForm({ ...form, shortName: e.target.value })} data-testid="short-name" /></Field>
              <Field id="cin" label={t("cin")}><Input id="cin" value={form.cin ?? ""} onChange={(e) => setForm({ ...form, cin: e.target.value })} /></Field>
              <Field id="logo" label={t("logoUrl")}><Input id="logo" value={form.logoUrl ?? ""} onChange={(e) => setForm({ ...form, logoUrl: e.target.value })} /></Field>
              <Field id="default-locale" label={t("locale")} help={t("localeHelp")}>
                <Select id="default-locale" aria-label={t("locale")} value={form.defaultLocale} onValueChange={(v) => setForm({ ...form, defaultLocale: v })} data-testid="default-locale">
                  {LOCALES.map((l) => <SelectItem key={l.code} value={l.code}>{l.label}</SelectItem>)}
                </Select>
              </Field>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-base">{t("display")}</CardTitle><CardDescription>{t("displayDesc")}</CardDescription></CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-3">
              {DISPLAY_KEYS.map(([k, label]) => (
                <Field key={k} id={`dp-${k}`} label={t(label)}>
                  <Input id={`dp-${k}`} type="number" min={0} max={6} value={form.display[k]} data-testid={`dp-${k}`}
                    onChange={(e) => setForm({ ...form, display: { ...form.display, [k]: Math.max(0, Math.min(6, Number(e.target.value) || 0)) } })} />
                </Field>
              ))}
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-base">{t("xbrl")}</CardTitle></CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <Field id="xbrl-entry" label={t("xbrlEntry")}><Input id="xbrl-entry" value={form.xbrlEntryPoint ?? ""} onChange={(e) => setForm({ ...form, xbrlEntryPoint: e.target.value })} data-testid="xbrl-entry" /></Field>
              <Field id="xbrl-version" label={t("xbrlVersion")}><Input id="xbrl-version" value={form.xbrlTaxonomyVersion ?? ""} onChange={(e) => setForm({ ...form, xbrlTaxonomyVersion: e.target.value })} /></Field>
            </CardContent>
          </Card>
          <ActionError error={act.error} />
          {saved && <Alert variant="success" data-testid="settings-saved"><CheckCircle2 /><AlertDescription>{t("saved")}</AlertDescription></Alert>}
          <Button onClick={() => save(["companyName", "shortName", "cin", "logoUrl", "defaultLocale", "display", "xbrlEntryPoint", "xbrlTaxonomyVersion"])} disabled={!!act.busy} data-testid="settings-save">
            {act.busy ? <Spinner /> : <Save className="h-4 w-4" />} {t("save")}
          </Button>
        </>
      )}
    </DataState>
  );
}

function SitesTab({ t }: { t: T }) {
  const { me, reload } = useEsgMe();
  const [edit, setEdit] = useState<EsgSite | null>(null);
  const [ok, setOk] = useState(false);
  return (
    <Card>
      <CardHeader className="pb-2"><CardDescription>{t("sitesDesc")}</CardDescription></CardHeader>
      <CardContent className="space-y-3">
        {ok && <Alert variant="success"><CheckCircle2 /><AlertDescription>{t("siteSaved")}</AlertDescription></Alert>}
        <div className="overflow-x-auto">
          <Table data-testid="site-register">
            <TableHeader><TableRow><TableHead>{t("code")}</TableHead><TableHead>{t("name")}</TableHead><TableHead>{t("town")}</TableHead><TableHead>{t("type")}</TableHead><TableHead className="text-right">{t("headcount")}</TableHead><TableHead /></TableRow></TableHeader>
            <TableBody>
              {me.sites.map((s) => (
                <TableRow key={s.id}>
                  <TableCell className="font-mono text-xs">{s.code}</TableCell>
                  <TableCell className="font-medium">{s.name}</TableCell>
                  <TableCell>{s.town}, {s.state}</TableCell>
                  <TableCell className="text-sm text-slate-600">{s.siteType.toLowerCase()}</TableCell>
                  <TableCell className="text-right tabular-nums">{s.headcount === null ? "—" : groupIn(s.headcount)}</TableCell>
                  <TableCell className="text-right"><Button variant="ghost" size="sm" onClick={() => { setOk(false); setEdit(s); }} aria-label={t("editSite", { code: s.code })}><Pencil className="h-4 w-4" /> {t("edit")}</Button></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        {edit && <SiteDialog site={edit} t={t} onClose={(done) => { setEdit(null); if (done) { setOk(true); reload(); } }} />}
      </CardContent>
    </Card>
  );
}

function SiteDialog({ site, t, onClose }: { site: EsgSite; t: T; onClose: (saved: boolean) => void }) {
  const [f, setF] = useState({ name: site.name, town: site.town, state: site.state, siteType: site.siteType, headcount: site.headcount });
  const act = useAction();
  async function save() {
    const r = await act.run("site", () => esgApi(`/admin/sites/${site.id}`, { method: "PUT", json: f }));
    if (r) onClose(true);
  }
  return (
    <Dialog open onOpenChange={(o) => !o && onClose(false)}>
      <DialogContent>
        <DialogHeader><DialogTitle>{t("editSite", { code: site.code })}</DialogTitle><DialogDescription>{t("sitesDesc")}</DialogDescription></DialogHeader>
        <div className="grid gap-3">
          <Field id="site-name" label={t("name")}><Input id="site-name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} data-testid="site-name" /></Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field id="site-town" label={t("town")}><Input id="site-town" value={f.town} onChange={(e) => setF({ ...f, town: e.target.value })} /></Field>
            <Field id="site-state" label={t("state")}><Input id="site-state" value={f.state} onChange={(e) => setF({ ...f, state: e.target.value })} /></Field>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field id="site-type" label={t("type")}>
              <Select id="site-type" aria-label={t("type")} value={f.siteType} onValueChange={(v) => setF({ ...f, siteType: v })}>
                <SelectItem value="MANUFACTURING">Manufacturing</SelectItem>
                <SelectItem value="WAREHOUSE">Warehouse</SelectItem>
                <SelectItem value="OFFICE">Office</SelectItem>
              </Select>
            </Field>
            <Field id="site-headcount" label={t("headcount")}><Input id="site-headcount" type="number" min={0} value={f.headcount ?? ""} onChange={(e) => setF({ ...f, headcount: e.target.value === "" ? null : Number(e.target.value) })} /></Field>
          </div>
          <ActionError error={act.error} />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onClose(false)}>{t("cancel")}</Button>
          <Button onClick={save} disabled={!!act.busy} data-testid="site-save">{act.busy ? <Spinner /> : <Save className="h-4 w-4" />} {t("save")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function FeaturesTab({ t }: { t: T }) {
  const { reload } = useEsgMe();
  const st = useEsg<Flag[]>("/admin/flags");
  const act = useAction();
  async function toggle(f: Flag, on: boolean) {
    const r = await act.run(f.code, () => esgApi(`/admin/flags/${f.code}`, { method: "PUT", json: { enabled: on } }));
    if (r) { st.reload(); reload(); }
  }
  return (
    <Card>
      <CardHeader className="pb-2"><CardDescription>{t("featuresDesc")}</CardDescription></CardHeader>
      <CardContent className="space-y-1">
        <ActionError error={act.error} />
        <DataState state={st} rows={6}>
          {(flags) => (
            <ul className="divide-y divide-slate-200" data-testid="feature-flags">
              {flags.map((f) => (
                <li key={f.code} className="flex items-center justify-between gap-4 py-3">
                  <Label htmlFor={`flag-${f.code}`} className="text-sm font-medium">{f.label}</Label>
                  <Switch id={`flag-${f.code}`} checked={f.enabled} disabled={act.busy === f.code} onCheckedChange={(v) => void toggle(f, v)} data-testid={`flag-${f.code}`} />
                </li>
              ))}
            </ul>
          )}
        </DataState>
      </CardContent>
    </Card>
  );
}

function ParamsTab({ t }: { t: T }) {
  const st = useEsg<Param[]>("/admin/parameters");
  return (
    <Card>
      <CardHeader className="pb-2"><CardDescription>{t("paramsDesc")}</CardDescription></CardHeader>
      <CardContent>
        <DataState state={st} rows={5}>
          {(ps) => <div className="space-y-4" data-testid="parameters">{ps.map((p) => <ParamRow key={p.code} p={p} t={t} onSaved={st.reload} />)}</div>}
        </DataState>
      </CardContent>
    </Card>
  );
}

function ParamRow({ p, t, onSaved }: { p: Param; t: T; onSaved: () => void }) {
  const [f, setF] = useState({ value: p.value === null ? "" : String(p.value), source: p.source ?? "", sourceYear: p.sourceYear ?? "" });
  const act = useAction();
  const tone = p.status === "verified" ? "border-emerald-200 bg-emerald-50 text-emerald-800" : p.status === "needs_source_check" ? "border-amber-200 bg-amber-50 text-amber-900" : "border-slate-200 bg-slate-50 text-slate-600";
  const word = p.status === "verified" ? t("statusVerified") : p.status === "needs_source_check" ? t("statusCheck") : t("statusDefault");
  async function save() {
    const r = await act.run("p", () => esgApi(`/admin/parameters/${p.code}`, { method: "PUT", json: { value: f.value === "" ? null : Number(f.value), source: f.source || null, sourceYear: f.sourceYear || null } }));
    if (r) onSaved();
  }
  return (
    <div className="rounded-md border border-slate-200 p-4" data-testid={`param-${p.code}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-semibold text-slate-900">{p.label}{p.unit ? ` (${p.unit})` : ""}</p>
          <p className="text-sm text-slate-600">{p.help}</p>
        </div>
        <Badge className={tone}>{word}{p.version ? ` · v${p.version}` : ""}</Badge>
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-[140px_1fr_110px_auto] sm:items-end">
        <Field id={`pv-${p.code}`} label={t("value")}><Input id={`pv-${p.code}`} type="number" step="any" value={f.value} onChange={(e) => setF({ ...f, value: e.target.value })} /></Field>
        <Field id={`ps-${p.code}`} label={t("source")}><Input id={`ps-${p.code}`} value={f.source} onChange={(e) => setF({ ...f, source: e.target.value })} /></Field>
        <Field id={`py-${p.code}`} label={t("year")}><Input id={`py-${p.code}`} value={f.sourceYear} onChange={(e) => setF({ ...f, sourceYear: e.target.value })} /></Field>
        <Button onClick={save} disabled={!!act.busy} variant="outline">{act.busy ? <Spinner /> : <Save className="h-4 w-4" />} {t("saveParam")}</Button>
      </div>
      <ActionError error={act.error} />
    </div>
  );
}

function AiTab({ t }: { t: T }) {
  const { st, form, setForm, saved, act, save } = useSettingsForm();
  const usage = useEsg<AiUsage>("/admin/ai-calls");
  return (
    <>
      <DataState state={st} rows={3}>
        {() => form && (
          <Card>
            <CardHeader className="pb-2"><CardTitle className="flex items-center gap-2 text-base"><Bot className="h-4 w-4 text-violet-700" /> {t("ai")}</CardTitle><CardDescription>{t("aiDesc")}</CardDescription></CardHeader>
            <CardContent className="space-y-5">
              <div className="flex items-center justify-between gap-4">
                <div><Label htmlFor="ai-enabled" className="text-sm font-medium">{t("aiEnabled")}</Label><p className="text-xs text-slate-500">{t("aiEnabledHelp")}</p></div>
                <Switch id="ai-enabled" checked={form.aiEnabled} onCheckedChange={(v) => setForm({ ...form, aiEnabled: v })} data-testid="ai-enabled-switch" aria-label={t("aiEnabled")} />
              </div>
              <Field id="ai-provider" label={t("provider")}>
                <Select id="ai-provider" aria-label={t("provider")} value={form.aiProvider} onValueChange={(v) => setForm({ ...form, aiProvider: v })} disabled={!form.aiEnabled} data-testid="ai-provider">
                  {PROVIDERS.map((p) => <SelectItem key={p.v} value={p.v}>{p.l}</SelectItem>)}
                </Select>
              </Field>
              <ActionError error={act.error} />
              {saved && <Alert variant="success" data-testid="settings-saved"><CheckCircle2 /><AlertDescription>{t("saved")}</AlertDescription></Alert>}
              <Button onClick={() => save(["aiEnabled", "aiProvider"])} disabled={!!act.busy} data-testid="ai-save">{act.busy ? <Spinner /> : <Save className="h-4 w-4" />} {t("save")}</Button>
            </CardContent>
          </Card>
        )}
      </DataState>
      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-base">{t("usage")}</CardTitle><CardDescription>{t("usageDesc")}</CardDescription></CardHeader>
        <CardContent>
          <DataState state={usage} rows={4}>
            {(u) => u.calls.length === 0 ? <p className="text-sm text-slate-500">{t("noCalls")}</p> : (
              <div className="space-y-5 overflow-x-auto">
                <Table data-testid="ai-usage">
                  <TableHeader><TableRow><TableHead>{t("purpose")}</TableHead><TableHead>{t("model")}</TableHead><TableHead className="text-right">{t("calls")}</TableHead><TableHead className="text-right">{t("tokens")}</TableHead><TableHead className="text-right">{t("pages")}</TableHead><TableHead className="text-right">{t("latency")}</TableHead><TableHead className="text-right">{t("failed")}</TableHead></TableRow></TableHeader>
                  <TableBody>
                    {u.totals.map((r) => (
                      <TableRow key={`${r.purpose}-${r.model}`}>
                        <TableCell>{r.purpose}</TableCell><TableCell className="font-mono text-xs">{r.model}</TableCell>
                        <TableCell className="text-right tabular-nums">{groupIn(r.calls)}</TableCell>
                        <TableCell className="text-right tabular-nums">{groupIn(r.inputTokens)} / {groupIn(r.outputTokens)}</TableCell>
                        <TableCell className="text-right tabular-nums">{groupIn(r.pages)}</TableCell>
                        <TableCell className="text-right tabular-nums">{groupIn(r.avgLatencyMs)} ms</TableCell>
                        <TableCell className="text-right tabular-nums">{groupIn(r.failed)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
                <Table>
                  <TableHeader><TableRow><TableHead>{t("when")}</TableHead><TableHead>{t("purpose")}</TableHead><TableHead>{t("model")}</TableHead><TableHead>{t("who")}</TableHead><TableHead>{t("status")}</TableHead></TableRow></TableHeader>
                  <TableBody>
                    {u.calls.slice(0, 20).map((c) => (
                      <TableRow key={c.id}>
                        <TableCell className="whitespace-nowrap text-sm">{fmtDateTime(c.at)}</TableCell>
                        <TableCell className="text-sm">{c.purpose} <span className="text-slate-500">v{c.promptVersion}</span></TableCell>
                        <TableCell className="font-mono text-xs">{c.model}</TableCell>
                        <TableCell className="text-sm">{c.user ?? "—"}</TableCell>
                        <TableCell className="text-sm">{c.status === "OK" ? "OK" : <span className="text-rose-700" title={c.error ?? undefined}>{c.status}</span>}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </DataState>
        </CardContent>
      </Card>
    </>
  );
}

function JobsTab({ t }: { t: T }) {
  const jobs = useEsg<Jobs>("/admin/jobs");
  const mail = useEsg<Outbox>("/admin/outbox");
  return (
    <>
      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-base">{t("jobs")}</CardTitle>{jobs.data && <CardDescription>{t("runner", { runner: jobs.data.runner })}</CardDescription>}</CardHeader>
        <CardContent>
          <DataState state={jobs} rows={3}>
            {(j) => (
              <div className="space-y-4">
                <div>
                  <p className="mb-1 text-sm font-semibold text-slate-700">{t("schedule")}</p>
                  <ul className="flex flex-wrap gap-2" data-testid="job-schedules">{j.schedules.map((s) => <li key={s.job}><Badge className="border-slate-200 bg-slate-50 font-mono text-slate-700">{s.job} · {s.cron}</Badge></li>)}</ul>
                </div>
                <p className="text-sm font-semibold text-slate-700">{t("recent")}</p>
                {j.runs.length === 0 ? <p className="text-sm text-slate-500">{t("noRuns")}</p> : (
                  <Table>
                    <TableHeader><TableRow><TableHead>{t("job")}</TableHead><TableHead>{t("started")}</TableHead><TableHead>{t("status")}</TableHead><TableHead className="text-right">{t("attempt")}</TableHead></TableRow></TableHeader>
                    <TableBody>{j.runs.slice(0, 20).map((r) => (
                      <TableRow key={r.id}><TableCell className="font-mono text-xs">{r.job}</TableCell><TableCell className="text-sm">{fmtDateTime(r.startedAt)}</TableCell>
                        <TableCell className="text-sm">{r.status === "DONE" ? r.status : <span className="text-rose-700" title={r.error ?? undefined}>{r.status}</span>}</TableCell><TableCell className="text-right">{r.attempt}</TableCell></TableRow>
                    ))}</TableBody>
                  </Table>
                )}
              </div>
            )}
          </DataState>
        </CardContent>
      </Card>
      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-base">{t("mail")}</CardTitle>{mail.data && <CardDescription>{mail.data.sending ? t("mailOn") : t("mailOff")}</CardDescription>}</CardHeader>
        <CardContent>
          <DataState state={mail} rows={3}>
            {(o) => o.messages.length === 0 ? <p className="text-sm text-slate-500">{t("noMail")}</p> : (
              <Table data-testid="outbox">
                <TableHeader><TableRow><TableHead>{t("when")}</TableHead><TableHead>{t("to")}</TableHead><TableHead>{t("subject")}</TableHead><TableHead>{t("status")}</TableHead></TableRow></TableHeader>
                <TableBody>{o.messages.slice(0, 30).map((m) => (
                  <TableRow key={m.id}><TableCell className="whitespace-nowrap text-sm">{fmtDateTime(m.createdAt)}</TableCell><TableCell className="text-sm">{m.to}</TableCell><TableCell className="text-sm">{m.subject}</TableCell><TableCell className="text-sm">{m.status}</TableCell></TableRow>
                ))}</TableBody>
              </Table>
            )}
          </DataState>
        </CardContent>
      </Card>
    </>
  );
}
