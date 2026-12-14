"use client";

// ESG settings (ESG Admin): AI assistance on/off, AI provider, default locale
// for the contributor and checker screens. aiEnabled=false hides every AI
// affordance across the suite.

import { useEffect, useState } from "react";
import { Bot, CheckCircle2, Save } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Select, SelectItem } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { RequirePerm, useEsgMe } from "@/components/esg/esg-provider";
import { DataState, Spinner } from "@/components/esg/ui";
import { ActionError, useAction } from "@/components/esg/core";
import { esgApi, useEsg } from "@/lib/esg/api";
import { LOCALES } from "@/lib/esg/i18n";

type Settings = { companyName: string; cin: string | null; aiEnabled: boolean; aiProvider: string; defaultLocale: string; xbrlTaxonomyVersion: string | null };

const PROVIDERS = [
  { v: "mock", l: "Mock (deterministic, no network)" },
  { v: "anthropic", l: "Anthropic" },
  { v: "azure_openai", l: "Azure OpenAI (India region)" },
];

export default function SettingsPage() {
  return (
    <RequirePerm perm="ESG.ADMIN">
      <SettingsView />
    </RequirePerm>
  );
}

function SettingsView() {
  const { reload } = useEsgMe();
  const st = useEsg<Settings>("/settings");
  const [form, setForm] = useState<Settings | null>(null);
  const [saved, setSaved] = useState(false);
  const act = useAction();
  useEffect(() => { if (st.data) setForm(st.data); }, [st.data]);

  async function save() {
    if (!form) return;
    setSaved(false);
    const r = await act.run("save", () => esgApi("/settings", { method: "PATCH", json: { aiEnabled: form.aiEnabled, aiProvider: form.aiProvider, defaultLocale: form.defaultLocale } }));
    if (r) { setSaved(true); st.reload(); reload(); }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <PageHeader title="Settings" description="Company-wide switches. Every change is written to the audit trail."
        breadcrumbs={[{ label: "ESG settings" }]} />
      <DataState state={st} rows={4}>
        {(s) => form && (
          <>
            <Card>
              <CardHeader className="pb-2"><CardTitle className="text-base">{s.companyName}</CardTitle><CardDescription>CIN {s.cin ?? "—"} · XBRL taxonomy {s.xbrlTaxonomyVersion ?? "—"}</CardDescription></CardHeader>
            </Card>
            <Card>
              <CardHeader className="pb-2"><CardTitle className="flex items-center gap-2 text-base"><Bot className="h-4 w-4 text-violet-700" /> AI assistance</CardTitle>
                <CardDescription>AI only reads bills and drafts narrative text. It never computes a reported number, and anything it touches needs a named human approver.</CardDescription></CardHeader>
              <CardContent className="space-y-5">
                <div className="flex items-center justify-between gap-4">
                  <div><Label htmlFor="ai-enabled" className="text-sm font-medium">AI enabled</Label>
                    <p className="text-xs text-slate-500">When off, every AI button, panel and link is hidden for everyone.</p></div>
                  <Switch id="ai-enabled" checked={form.aiEnabled} onCheckedChange={(v) => setForm({ ...form, aiEnabled: v })} data-testid="ai-enabled-switch" aria-label="AI enabled" />
                </div>
                <div className="space-y-1.5">
                  <Label>Provider</Label>
                  <Select aria-label="AI provider" value={form.aiProvider} onValueChange={(v) => setForm({ ...form, aiProvider: v })} disabled={!form.aiEnabled} data-testid="ai-provider">
                    {PROVIDERS.map((p) => <SelectItem key={p.v} value={p.v}>{p.l}</SelectItem>)}
                  </Select>
                  <p className="text-xs text-slate-500">The demo runs on the mock provider with no network access.</p>
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2"><CardTitle className="text-base">Language</CardTitle><CardDescription>Default language of the contributor and checker screens. Each person can still switch.</CardDescription></CardHeader>
              <CardContent>
                <Select aria-label="Default language" value={form.defaultLocale} onValueChange={(v) => setForm({ ...form, defaultLocale: v })} className="w-48" data-testid="default-locale">
                  {LOCALES.map((l) => <SelectItem key={l.code} value={l.code}>{l.label}</SelectItem>)}
                </Select>
              </CardContent>
            </Card>
            <ActionError error={act.error} />
            {saved && <Alert variant="success" data-testid="settings-saved"><CheckCircle2 /><AlertDescription>Settings saved.</AlertDescription></Alert>}
            <Button onClick={save} disabled={!!act.busy} data-testid="settings-save">{act.busy ? <Spinner /> : <Save className="h-4 w-4" />} Save settings</Button>
          </>
        )}
      </DataState>
    </div>
  );
}
