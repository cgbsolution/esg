"use client";

// WS7 — questionnaire versions, their Hindi / Kannada / Tamil wording, and the
// supplier portal settings. Published versions never change: a new version is
// a new draft. Machine-drafted wording is shown to suppliers only if the
// company allows it, and stays marked until a person checks it here.

import { useEffect, useMemo, useState } from "react";
import { Copy, Languages, Settings2, Sparkles } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectItem } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { ActionError, useAction } from "@/components/esg/core";
import { RequirePerm, useEsgMe } from "@/components/esg/esg-provider";
import { DataState, EmptyState, Section, Spinner } from "@/components/esg/ui";
import { esgApi, useEsg } from "@/lib/esg/api";
import { fmtDateTime, shortHash } from "@/lib/esg/format";
import { SupplierTabs } from "../supplier-parts";

type Version = {
  id: string; code: string; version: number; title: string; status: string; note: string | null; questions: number; sections: number;
  publishedAt: string | null; publishedBy: string | null; fingerprint: string;
};
type Tr = { key: string; english: string; id: string | null; text: string | null; status: string; aiCallId: string | null; reviewedBy: string | null; reviewedAt: string | null };
type TrList = { code: string; version: number; locale: string; items: Tr[]; summary: Record<string, number>; canEdit: boolean; locales: string[] };
type Settings = { otp: boolean; scorecard: boolean; machineTranslations: boolean; canEdit: boolean };

const LOCALE_NAME: Record<string, string> = { hi: "Hindi (हिन्दी)", kn: "Kannada (ಕನ್ನಡ)", ta: "Tamil (தமிழ்)" };
const TR_TONE: Record<string, string> = {
  REVIEWED: "border-emerald-300 bg-emerald-50 text-emerald-800", MACHINE_DRAFT: "border-violet-300 bg-violet-50 text-violet-800",
  STALE: "border-amber-300 bg-amber-50 text-amber-900", MISSING: "border-slate-300 bg-slate-100 text-slate-600",
};
const TR_LABEL: Record<string, string> = { REVIEWED: "Checked", MACHINE_DRAFT: "Machine draft", STALE: "English changed", MISSING: "Missing" };
const V_TONE: Record<string, string> = {
  PUBLISHED: "border-emerald-300 bg-emerald-50 text-emerald-800", DRAFT: "border-slate-300 bg-slate-100 text-slate-700", RETIRED: "border-slate-300 bg-white text-slate-500",
};

export default function QuestionnairesPage() {
  return (
    <RequirePerm perm="ESG.VALUE_CHAIN">
      <Questionnaires />
    </RequirePerm>
  );
}

function Questionnaires() {
  const { flag } = useEsgMe();
  const on = flag("ff_supplier_portal");
  const versions = useEsg<{ items: Version[]; canEdit: boolean }>(on ? "/suppliers/templates" : null);
  const { run, busy, error } = useAction();
  const [copyOf, setCopyOf] = useState<Version | null>(null);
  if (!on) return <EmptyState title="The supplier portal is not turned on" description="An ESG administrator can turn on ff_supplier_portal in Settings." />;
  return (
    <div className="space-y-5">
      <PageHeader title="Supplier questionnaires" description="The questions suppliers answer, by version, and their wording in Hindi, Kannada and Tamil." />
      <SupplierTabs />
      <PortalSettings />
      <Section title="Versions" description="Answers keep the version they were given against. To change a question, start a new version from an existing one.">
        <ActionError error={error} />
        <DataState state={versions}>
          {(d) => d.items.length === 0 ? <EmptyState title="No questionnaire versions yet" /> : (
            <Table data-testid="versions">
              <TableHeader><TableRow>
                <TableHead>Version</TableHead><TableHead>Title</TableHead><TableHead>Questions</TableHead><TableHead>Status</TableHead><TableHead>Published</TableHead><TableHead />
              </TableRow></TableHeader>
              <TableBody>
                {d.items.map((v) => (
                  <TableRow key={v.id}>
                    <TableCell className="font-medium">{v.version}<div className="text-xs text-slate-500" title={v.fingerprint}>{shortHash(v.fingerprint)}</div></TableCell>
                    <TableCell>{v.title}{v.note && <div className="text-xs text-slate-500">{v.note}</div>}</TableCell>
                    <TableCell className="tabular-nums">{v.questions} in {v.sections} sections</TableCell>
                    <TableCell><Badge className={V_TONE[v.status] ?? V_TONE.DRAFT}>{v.status.toLowerCase()}</Badge></TableCell>
                    <TableCell className="text-sm">{v.publishedAt ? `${fmtDateTime(v.publishedAt)}${v.publishedBy ? ` · ${v.publishedBy}` : ""}` : "—"}</TableCell>
                    <TableCell className="space-x-1 text-right">
                      {d.canEdit && v.status === "DRAFT" && (
                        <Button size="sm" disabled={!!busy} onClick={() => run(`pub-${v.id}`, async () => { await esgApi(`/suppliers/templates/${v.code}/${v.version}/publish`, { method: "POST" }); versions.reload(); })}>
                          {busy === `pub-${v.id}` && <Spinner />} Publish
                        </Button>
                      )}
                      {d.canEdit && v.status === "PUBLISHED" && (
                        <Button size="sm" variant="ghost" disabled={!!busy} onClick={() => run(`ret-${v.id}`, async () => { await esgApi(`/suppliers/templates/${v.code}/${v.version}/retire`, { method: "POST" }); versions.reload(); })}>
                          Retire
                        </Button>
                      )}
                      {d.canEdit && <Button size="sm" variant="outline" onClick={() => setCopyOf(v)}><Copy className="h-3.5 w-3.5" /> New version from this</Button>}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </DataState>
      </Section>
      <Translations versions={(versions.data?.items ?? []).filter((v) => v.status !== "RETIRED")} />
      {copyOf && <NewVersion from={copyOf} onClose={() => setCopyOf(null)} onDone={() => { setCopyOf(null); versions.reload(); }} />}
    </div>
  );
}

function PortalSettings() {
  const st = useEsg<Settings>("/suppliers/settings");
  const { run, busy, error } = useAction();
  const flip = (k: "otp" | "scorecard" | "machineTranslations", v: boolean) =>
    run(k, async () => { await esgApi("/suppliers/settings", { method: "PUT", json: { [k]: v } }); st.reload(); });
  const rows: [keyof Omit<Settings, "canEdit">, string, string][] = [
    ["otp", "Code by SMS as well as the email link", "Contacts with a mobile number also enter a six-digit code sent by SMS."],
    ["scorecard", "Show suppliers their scorecard", "Completeness, data quality score and open findings about their own data. A campaign can still turn it off."],
    ["machineTranslations", "Show machine-drafted wording to suppliers", "Off: suppliers see only checked wording, and English where there is none."],
  ];
  return (
    <Section title="Portal settings" action={<Settings2 className="h-4 w-4 text-slate-400" />}>
      <ActionError error={error} />
      <DataState state={st}>
        {(s) => (
          <div className="divide-y divide-slate-100">
            {rows.map(([k, title, help]) => (
              <div key={k} className="flex items-start justify-between gap-4 py-2.5">
                <div><p className="text-sm font-medium text-slate-900">{title}</p><p className="text-xs text-slate-600">{help}</p></div>
                <Switch checked={s[k]} disabled={!s.canEdit || !!busy} onCheckedChange={(v) => flip(k, v)} aria-label={title} data-testid={`setting-${k}`} />
              </div>
            ))}
            {!s.canEdit && <p className="pt-2 text-xs text-slate-500">Only an ESG administrator can change these.</p>}
          </div>
        )}
      </DataState>
    </Section>
  );
}

function Translations({ versions }: { versions: Version[] }) {
  const [locale, setLocale] = useState("kn");
  const [version, setVersion] = useState<number | null>(null);
  const [show, setShow] = useState<string>("");
  const published = versions.filter((v) => v.status === "PUBLISHED");
  useEffect(() => {
    if (version === null && versions.length) setVersion((published[0] ?? versions[0]).version);
  }, [versions, published, version]);
  const st = useEsg<TrList>(version !== null ? `/suppliers/translations?version=${version}&locale=${locale}` : null);
  const { run, busy, error } = useAction();
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [drafted, setDrafted] = useState<string | null>(null);
  const items = useMemo(() => (st.data?.items ?? []).filter((i) => !show || i.status === show), [st.data, show]);

  return (
    <Section title="Wording in other languages" description="Machine drafts are a starting point. A person who reads the language should check each one; checked wording is marked and kept."
      action={st.data?.canEdit && version !== null && (
        <Button variant="outline" disabled={!!busy} data-testid="tr-draft" onClick={() => run("draft", async () => {
          const r = await esgApi<Record<string, { drafted: number; leftInEnglish: number }>>("/suppliers/translations/draft", { method: "POST", json: { version, locales: [locale] } });
          const x = r[locale];
          setDrafted(x ? `${x.drafted} drafted${x.leftInEnglish ? `, ${x.leftInEnglish} left in English` : ""}.` : "Nothing to draft.");
          st.reload();
        })}>{busy === "draft" ? <Spinner /> : <Sparkles className="h-4 w-4" />} Draft missing wording</Button>
      )}>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Languages className="h-4 w-4 text-slate-500" />
        <Select value={locale} onValueChange={(v) => { setLocale(v); setEdits({}); }} aria-label="Language" className="w-48">
          {Object.entries(LOCALE_NAME).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}
        </Select>
        <Select value={version === null ? "" : String(version)} onValueChange={(v) => { setVersion(Number(v)); setEdits({}); }} aria-label="Version" className="w-40">
          {versions.map((v) => <SelectItem key={v.id} value={String(v.version)}>Version {v.version}</SelectItem>)}
        </Select>
        <Select value={show} onValueChange={setShow} aria-label="Show" className="w-44">
          <SelectItem value="">All wording</SelectItem>
          {Object.entries(TR_LABEL).map(([k, v]) => <SelectItem key={k} value={k}>{v}{st.data?.summary[k] ? ` (${st.data.summary[k]})` : ""}</SelectItem>)}
        </Select>
        {st.data && (
          <span className="text-xs text-slate-600" data-testid="tr-summary">
            {Object.entries(st.data.summary).map(([k, n]) => `${n} ${TR_LABEL[k]?.toLowerCase() ?? k}`).join(" · ")}
          </span>
        )}
      </div>
      {drafted && <Alert variant="info" className="mb-3"><AlertDescription>{drafted}</AlertDescription></Alert>}
      <ActionError error={error} />
      <DataState state={st}>
        {(d) => (
          <Table data-testid="translations">
            <TableHeader><TableRow><TableHead className="w-[38%]">English</TableHead><TableHead>{LOCALE_NAME[locale]}</TableHead><TableHead className="w-36">Status</TableHead></TableRow></TableHeader>
            <TableBody>
              {items.map((i) => {
                const val = edits[i.key] ?? i.text ?? "";
                const changed = edits[i.key] !== undefined && edits[i.key] !== (i.text ?? "");
                return (
                  <TableRow key={i.key} data-key={i.key} data-status={i.status}>
                    <TableCell className="align-top text-sm text-slate-800">{i.english}<div className="mt-0.5 font-mono text-[11px] text-slate-400">{i.key}</div></TableCell>
                    <TableCell className="align-top">
                      {d.canEdit ? (
                        <Textarea rows={i.english.length > 90 ? 3 : 2} value={val} lang={locale} onChange={(e) => setEdits((x) => ({ ...x, [i.key]: e.target.value }))} />
                      ) : <p lang={locale} className="text-sm">{i.text ?? "—"}</p>}
                    </TableCell>
                    <TableCell className="space-y-1.5 align-top">
                      <Badge className={TR_TONE[i.status] ?? TR_TONE.MISSING}>{TR_LABEL[i.status] ?? i.status}</Badge>
                      {i.reviewedBy && <div className="text-[11px] text-slate-500">{i.reviewedBy}</div>}
                      {d.canEdit && (changed || i.status === "MACHINE_DRAFT" || i.status === "STALE") && val.trim() && (
                        <Button size="sm" variant="outline" disabled={!!busy} data-testid="tr-save" onClick={() => run(i.key, async () => {
                          await esgApi("/suppliers/translations", { method: "PUT", json: { version: d.version, key: i.key, locale, text: val } });
                          setEdits((x) => { const n = { ...x }; delete n[i.key]; return n; });
                          st.reload();
                        })}>{busy === i.key && <Spinner />} {changed ? "Save as checked" : "Mark checked"}</Button>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </DataState>
    </Section>
  );
}

function NewVersion({ from, onClose, onDone }: { from: Version; onClose: () => void; onDone: () => void }) {
  const full = useEsg<Version & { definition: unknown }>(`/suppliers/templates/${from.code}/${from.version}`);
  const [text, setText] = useState("");
  const [note, setNote] = useState("");
  const { run, busy, error } = useAction();
  useEffect(() => {
    if (full.data && !text) setText(JSON.stringify(full.data.definition, null, 2));
  }, [full.data, text]);
  let parsed: unknown = null;
  let bad = "";
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch (e) {
    bad = (e as Error).message;
  }
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>New version from version {from.version}</DialogTitle>
          <DialogDescription>
            Edit the questions as JSON: sections, questions, kinds (number, percent, yesno, text, choice, file), evidence and explanation rules, and showIf conditions.
            Keep a question&apos;s code when its meaning stays the same, so last year&apos;s answers can be offered. The new version is a draft until published.
          </DialogDescription>
        </DialogHeader>
        <Textarea rows={18} className="font-mono text-xs" value={text} onChange={(e) => setText(e.target.value)} spellCheck={false} />
        {bad && <p className="text-xs text-rose-700">{bad}</p>}
        <div className="space-y-1.5"><Label htmlFor="nv-note">What changed</Label><Input id="nv-note" value={note} onChange={(e) => setNote(e.target.value)} /></div>
        <ActionError error={error} />
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button disabled={!!busy || !!bad || !parsed} onClick={() => run("save", async () => {
            await esgApi(`/suppliers/templates/${from.code}`, { method: "POST", json: { definition: parsed, note: note.trim() || null } });
            onDone();
          })}>{busy && <Spinner />} Save draft version</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
