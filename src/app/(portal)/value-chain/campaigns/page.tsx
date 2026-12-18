"use client";

// WS7 — supplier data campaigns: one request to many partners, with scheduled
// reminders and escalation, and the supplier contacts who can sign in.

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Megaphone, Plus, UserPlus, Users } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectItem } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { ActionError, useAction } from "@/components/esg/core";
import { RequirePerm, useEsgMe } from "@/components/esg/esg-provider";
import { DataState, EmptyState, Section, Spinner } from "@/components/esg/ui";
import { esgApi, useEsg } from "@/lib/esg/api";
import { fmtDate, fmtDateTime } from "@/lib/esg/format";
import { catLabel } from "../parts";
import { CampaignBadge, FILTER_LABEL, STATES, STATE_LABEL, SupplierTabs } from "../supplier-parts";

type Campaign = {
  id: string; name: string; fy: string; templateVersion: number; dueDate: string; filter: Record<string, any>; reminderDays: number[];
  overdueEveryDays: number; status: string; createdBy: string | null; launchedAt: string | null; closedAt: string | null; counts: Record<string, number>;
  attributesAsked?: number; attributesTotal?: number;
};
type Contact = {
  id: string; partnerCode: string; name: string; email: string; mobile: string | null; designation: string | null; locale: string;
  isActive: boolean; remindersOff: boolean; lastSignInAt: string | null;
};
type Partner = { code: string; name: string; category: string };

const LOCALE_NAME: Record<string, string> = { en: "English", hi: "हिन्दी", kn: "ಕನ್ನಡ", ta: "தமிழ்" };

export default function CampaignsPage() {
  return (
    <RequirePerm perm="ESG.VALUE_CHAIN">
      <Campaigns />
    </RequirePerm>
  );
}

function Campaigns() {
  const { flag } = useEsgMe();
  const [tab, setTab] = useState("campaigns");
  const [creating, setCreating] = useState(false);
  const cams = useEsg<{ items: Campaign[]; fys: string[]; defaultVersion?: number; defaultAttributesAsked?: number }>(flag("ff_supplier_portal") ? "/suppliers/campaigns" : null);
  if (!flag("ff_supplier_portal")) {
    return <EmptyState title="The supplier portal is not turned on" description="An ESG administrator can turn on ff_supplier_portal in Settings." />;
  }
  return (
    <div className="space-y-5">
      <PageHeader title="Supplier campaigns" description="Ask many partners for the same data at once. Reminders go out on schedule and late answers are escalated to the category manager."
        action={tab === "campaigns" && <Button onClick={() => setCreating(true)} data-testid="new-campaign"><Plus className="h-4 w-4" /> New campaign</Button>} />
      <SupplierTabs />
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="campaigns"><Megaphone className="h-4 w-4" /> Campaigns</TabsTrigger>
          <TabsTrigger value="contacts" data-testid="tab-contacts"><Users className="h-4 w-4" /> Supplier contacts</TabsTrigger>
        </TabsList>
        <TabsContent value="campaigns" className="mt-4">
          <DataState state={cams}>
            {(d) => d.items.length === 0 ? (
              <EmptyState title="No campaigns yet" description="Start one for the partners flagged at 2% of purchases or in the top ten." icon={<Megaphone />} />
            ) : (
              <Table data-testid="campaign-table">
                <TableHeader>
                  <TableRow>
                    <TableHead>Campaign</TableHead><TableHead>Year</TableHead><TableHead>Partners</TableHead><TableHead>Due</TableHead>
                    {STATES.map((s) => <TableHead key={s} className="text-right">{STATE_LABEL[s]}</TableHead>)}
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {d.items.map((c) => (
                    <TableRow key={c.id}>
                      <TableCell><Link href={`/value-chain/campaigns/${c.id}`} className="font-medium text-river-700 hover:underline" data-testid="campaign-link">{c.name}</Link>
                        <div className="text-xs text-slate-500">Version {c.templateVersion}
                          {c.attributesAsked != null ? ` · ${c.attributesAsked} of ${c.attributesTotal ?? 9} BRSR Core attributes` : ""}{c.createdBy ? ` · ${c.createdBy}` : ""}</div></TableCell>
                      <TableCell>{c.fy}</TableCell>
                      <TableCell className="text-sm text-slate-600">{FILTER_LABEL[c.filter?.flag ?? "NONE"] ?? c.filter?.flag}{c.filter?.category ? ` · ${catLabel(c.filter.category)}` : ""}</TableCell>
                      <TableCell>{fmtDate(c.dueDate)}</TableCell>
                      {STATES.map((s) => <TableCell key={s} className="text-right tabular-nums">{c.counts[s] ?? 0}</TableCell>)}
                      <TableCell><CampaignBadge status={c.status} /></TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </DataState>
        </TabsContent>
        <TabsContent value="contacts" className="mt-4">
          <Contacts />
        </TabsContent>
      </Tabs>
      {creating && <NewCampaign fys={cams.data?.fys ?? []} version={cams.data?.defaultVersion} attributes={cams.data?.defaultAttributesAsked}
        onClose={() => setCreating(false)} />}
    </div>
  );
}

function NewCampaign({ fys, version, attributes, onClose }: { fys: string[]; version?: number; attributes?: number; onClose: () => void }) {
  const router = useRouter();
  const { run, busy, error } = useAction();
  const fy = fys[fys.length - 1] ?? "";
  const [f, setF] = useState({
    name: `${fy} value-chain data request`, fy, dueDate: "", flag: "FLAGGED", category: "", reminderDays: "14, 7, 2", overdueEveryDays: "7",
    message: "", shareScorecard: true,
  });
  const [managers, setManagers] = useState<Record<string, string>>({});
  const [preview, setPreview] = useState<{ partners: { code: string; name: string; category: string; sharePct: number; contacts: number }[]; withoutContact: number } | null>(null);
  const people = useEsg<{ items: { id: string; name: string }[] }>("/suppliers/people");
  const partners = useEsg<{ categories: string[] }>(f.fy ? `/value-chain/partners?fy=${encodeURIComponent(f.fy)}` : null);
  const body = () => ({
    name: f.name.trim(), fy: f.fy, dueDate: f.dueDate, filter: { flag: f.flag, category: f.category || null },
    reminderDays: f.reminderDays.split(/[,\s]+/).filter(Boolean).map(Number), overdueEveryDays: Number(f.overdueEveryDays) || 7,
    managers: Object.fromEntries(Object.entries(managers).filter(([, v]) => v)), message: f.message.trim() || null, shareScorecard: f.shareScorecard,
  });
  const categories = useMemo(() => Array.from(new Set(preview?.partners.map((p) => p.category) ?? partners.data?.categories ?? [])).sort(), [preview, partners.data]);
  const set = (p: Partial<typeof f>) => {
    setF((x) => ({ ...x, ...p }));
    setPreview(null);
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>New supplier campaign</DialogTitle>
          <DialogDescription>
            Saved as a draft. Nothing is sent until you launch it.
            {version ? ` It asks questionnaire version ${version}${attributes != null ? `, which covers ${attributes} of the 9 BRSR Core attributes` : ""}.` : ""}
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5 sm:col-span-2"><Label htmlFor="cam-name">Name</Label>
            <Input id="cam-name" value={f.name} onChange={(e) => set({ name: e.target.value })} data-testid="cam-name" /></div>
          <div className="space-y-1.5"><Label>Financial year</Label>
            <Select value={f.fy} onValueChange={(v) => set({ fy: v })} aria-label="Financial year">{fys.map((y) => <SelectItem key={y} value={y}>{y}</SelectItem>)}</Select></div>
          <div className="space-y-1.5"><Label htmlFor="cam-due">Due date</Label>
            <Input id="cam-due" type="date" value={f.dueDate} onChange={(e) => set({ dueDate: e.target.value })} data-testid="cam-due" /></div>
          <div className="space-y-1.5"><Label>Partners</Label>
            <Select value={f.flag} onValueChange={(v) => set({ flag: v })} aria-label="Partners">
              {["FLAGGED", "TWO_PCT", "TOP_TEN", "MSME", "ALL"].map((k) => <SelectItem key={k} value={k}>{FILTER_LABEL[k]}</SelectItem>)}
            </Select></div>
          <div className="space-y-1.5"><Label>Category</Label>
            <Select value={f.category} onValueChange={(v) => set({ category: v })} aria-label="Category">
              <SelectItem value="">Any category</SelectItem>
              {(partners.data?.categories ?? []).map((c) => <SelectItem key={c} value={c}>{catLabel(c)}</SelectItem>)}
            </Select></div>
          <div className="space-y-1.5"><Label htmlFor="cam-rem">Reminders, days before the due date</Label>
            <Input id="cam-rem" value={f.reminderDays} onChange={(e) => set({ reminderDays: e.target.value })} /></div>
          <div className="space-y-1.5"><Label htmlFor="cam-over">When late, remind every (days)</Label>
            <Input id="cam-over" inputMode="numeric" value={f.overdueEveryDays} onChange={(e) => set({ overdueEveryDays: e.target.value })} /></div>
          <div className="space-y-1.5 sm:col-span-2"><Label htmlFor="cam-msg">Message in the invitation (optional)</Label>
            <Textarea id="cam-msg" rows={2} value={f.message} onChange={(e) => set({ message: e.target.value })} /></div>
          <label className="flex items-center gap-2 text-sm sm:col-span-2">
            <Checkbox checked={f.shareScorecard} onCheckedChange={(v) => set({ shareScorecard: v === true })} /> Show each supplier their scorecard (completeness, data quality, open findings)
          </label>
        </div>

        {categories.length > 0 && (
          <div className="space-y-2">
            <p className="text-sm font-medium text-slate-900">Escalate late answers to</p>
            <p className="text-xs text-slate-600">Per category. Without one, late answers go to the sustainability lead.</p>
            <div className="grid gap-2 sm:grid-cols-2">
              {categories.map((c) => (
                <div key={c} className="flex items-center gap-2">
                  <span className="w-32 shrink-0 truncate text-sm text-slate-700">{catLabel(c)}</span>
                  <Select value={managers[c] ?? ""} onValueChange={(v) => setManagers((m) => ({ ...m, [c]: v }))} aria-label={`Manager for ${catLabel(c)}`}>
                    <SelectItem value="">Sustainability lead</SelectItem>
                    {(people.data?.items ?? []).map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
                  </Select>
                </div>
              ))}
            </div>
          </div>
        )}

        {preview && (
          <Alert variant={preview.withoutContact ? "warning" : "info"} data-testid="cam-preview">
            <AlertDescription>
              {preview.partners.length} partner{preview.partners.length === 1 ? "" : "s"}: {preview.partners.slice(0, 6).map((p) => p.name).join(", ")}
              {preview.partners.length > 6 ? ` and ${preview.partners.length - 6} more` : ""}.
              {preview.withoutContact > 0 && ` ${preview.withoutContact} have no supplier contact yet and will be skipped until one is added.`}
            </AlertDescription>
          </Alert>
        )}
        <ActionError error={error} />
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button variant="outline" disabled={!!busy || !f.dueDate} onClick={() => run("preview", async () => setPreview(await esgApi("/suppliers/campaigns/preview", { method: "POST", json: body() })))}
            data-testid="cam-preview-btn">
            {busy === "preview" && <Spinner />} Check partners
          </Button>
          <Button disabled={!!busy || !f.dueDate || f.name.trim().length < 3} data-testid="cam-create"
            onClick={() => run("create", async () => {
              const c = await esgApi<{ id: string }>("/suppliers/campaigns", { method: "POST", json: body() });
              router.push(`/value-chain/campaigns/${c.id}`);
            })}>
            {busy === "create" && <Spinner />} Save draft
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Contacts() {
  const st = useEsg<{ items: Contact[] }>("/suppliers/contacts");
  const partners = useEsg<{ items: Partner[] }>("/value-chain/partners");
  const { run, busy, error } = useAction();
  const [adding, setAdding] = useState(false);
  const names = useMemo(() => Object.fromEntries((partners.data?.items ?? []).map((p) => [p.code, p.name])), [partners.data]);
  return (
    <Section title="Supplier contacts" description="The people who can sign in to the supplier portal by email link. Each sees only their own company's requests."
      action={<Button variant="outline" onClick={() => setAdding(true)} data-testid="add-contact"><UserPlus className="h-4 w-4" /> Add contact</Button>}>
      <ActionError error={error} />
      <DataState state={st}>
        {(d) => d.items.length === 0 ? <EmptyState title="No supplier contacts yet" /> : (
          <Table>
            <TableHeader><TableRow>
              <TableHead>Partner</TableHead><TableHead>Contact</TableHead><TableHead>Language</TableHead><TableHead>Last sign-in</TableHead>
              <TableHead>Reminders</TableHead><TableHead>Can sign in</TableHead>
            </TableRow></TableHeader>
            <TableBody>
              {d.items.map((c) => (
                <TableRow key={c.id}>
                  <TableCell>{names[c.partnerCode] ?? c.partnerCode}<div className="text-xs text-slate-500">{c.partnerCode}</div></TableCell>
                  <TableCell>{c.name}<div className="text-xs text-slate-500">{c.email}{c.designation ? ` · ${c.designation}` : ""}</div></TableCell>
                  <TableCell>{LOCALE_NAME[c.locale] ?? c.locale}</TableCell>
                  <TableCell>{c.lastSignInAt ? fmtDateTime(c.lastSignInAt) : "—"}</TableCell>
                  <TableCell>{c.remindersOff ? "Turned off by the supplier" : "On"}</TableCell>
                  <TableCell>
                    <Switch checked={c.isActive} disabled={!!busy} aria-label={`${c.name} can sign in`}
                      onCheckedChange={(v) => run(c.id, async () => { await esgApi(`/suppliers/contacts/${c.id}`, { method: "PATCH", json: { isActive: v } }); st.reload(); })} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </DataState>
      {adding && <AddContact partners={partners.data?.items ?? []} onClose={() => setAdding(false)} onAdded={() => { setAdding(false); st.reload(); }} />}
    </Section>
  );
}

function AddContact({ partners, onClose, onAdded }: { partners: Partner[]; onClose: () => void; onAdded: () => void }) {
  const { run, busy, error } = useAction();
  const [f, setF] = useState({ partnerCode: "", name: "", email: "", mobile: "", designation: "", locale: "en" });
  const uniq = useMemo(() => Array.from(new Map(partners.map((p) => [p.code, p])).values()), [partners]);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>Add a supplier contact</DialogTitle>
          <DialogDescription>They sign in with a link sent to this address. A mobile number is needed only if your company asks for a code by SMS.</DialogDescription></DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5"><Label>Partner</Label>
            <Select value={f.partnerCode} onValueChange={(v) => setF({ ...f, partnerCode: v })} aria-label="Partner">
              <SelectItem value="" disabled>Choose a partner</SelectItem>
              {uniq.map((p) => <SelectItem key={p.code} value={p.code}>{p.name}</SelectItem>)}
            </Select></div>
          <div className="space-y-1.5"><Label htmlFor="ct-name">Name</Label><Input id="ct-name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
          <div className="space-y-1.5"><Label htmlFor="ct-email">Email</Label><Input id="ct-email" type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5"><Label htmlFor="ct-mob">Mobile (optional)</Label><Input id="ct-mob" placeholder="+91…" value={f.mobile} onChange={(e) => setF({ ...f, mobile: e.target.value })} /></div>
            <div className="space-y-1.5"><Label>Language</Label>
              <Select value={f.locale} onValueChange={(v) => setF({ ...f, locale: v })} aria-label="Language">
                {Object.entries(LOCALE_NAME).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}
              </Select></div>
          </div>
          <div className="space-y-1.5"><Label htmlFor="ct-des">Designation (optional)</Label><Input id="ct-des" value={f.designation} onChange={(e) => setF({ ...f, designation: e.target.value })} /></div>
        </div>
        <ActionError error={error} />
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button disabled={!!busy || !f.partnerCode || !f.name.trim() || !f.email.trim()} onClick={() => run("add", async () => {
            await esgApi("/suppliers/contacts", { method: "POST", json: { ...f, mobile: f.mobile.trim() || null, designation: f.designation.trim() || null } });
            onAdded();
          })}>{busy && <Spinner />} Add contact</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

