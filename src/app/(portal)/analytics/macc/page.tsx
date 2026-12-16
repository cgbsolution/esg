"use client";

// WS8A — abatement cost curve. Each project's cost per unit is its net present
// cost at the company's discount rate over the abatement of its life; bars run
// from cheapest to dearest and are as wide as the yearly abatement. Savings count
// towards a mission only once validated in the benefit register.

import Link from "next/link";
import { useState } from "react";
import { Info, Pencil, Plus } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectItem } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { ActionError, useAction } from "@/components/esg/core";
import { DataState, EmptyState, Section } from "@/components/esg/ui";
import { esgApi, useEsg } from "@/lib/esg/api";
import { fmtInr, groupTrim } from "@/lib/esg/format";
import { type Curve, fmtCost, fmtQty, MaccChart, type Project, type Setup, STATUS_LABEL, ValidationBadge } from "../parts";

const ALL = "__all";

export default function MaccPage() {
  const setup = useEsg<Setup>("/analytics/setup");
  const [unit, setUnit] = useState("tCO2e");
  const [status, setStatus] = useState(ALL);
  const [site, setSite] = useState(ALL);
  const [selected, setSelected] = useState<string | null>(null);
  const [editing, setEditing] = useState<Project | "new" | null>(null);
  const qs = new URLSearchParams({ unit, ...(status !== ALL ? { status } : {}), ...(site !== ALL ? { plantId: site } : {}) }).toString();
  const curve = useEsg<Curve>(`/analytics/macc?${qs}`);
  const projects = useEsg<{ items: Project[] }>(`/analytics/projects${site !== ALL ? `?plantId=${site}` : ""}`);
  const reload = () => { curve.reload(); projects.reload(); };

  return (
    <div className="space-y-6">
      <PageHeader title="Abatement cost curve" breadcrumbs={[{ label: "Improve" }, { label: "Abatement cost curve" }]}
        description="What each project costs per unit it cuts, cheapest first. Below the line, a project saves more than it costs over its life."
        action={setup.data?.canEdit ? <Button onClick={() => setEditing("new")} data-testid="project-add"><Plus />Add project</Button> : undefined} />
      <DataState state={setup} rows={2}>
        {(s) => (
          <>
            <div className="flex flex-wrap items-end gap-3">
              <div className="w-40"><Label className="mb-1 block text-xs">Abatement in</Label>
                <Select value={unit} onValueChange={setUnit} aria-label="Abatement unit">{s.units.map((u) => <SelectItem key={u} value={u}>{u}</SelectItem>)}</Select></div>
              <div className="w-44"><Label className="mb-1 block text-xs">Status</Label>
                <Select value={status} onValueChange={setStatus} aria-label="Status">
                  <SelectItem value={ALL}>Every status</SelectItem>
                  {s.statuses.filter((x) => x !== "DROPPED").map((x) => <SelectItem key={x} value={x}>{STATUS_LABEL[x] ?? x}</SelectItem>)}
                </Select></div>
              <div className="w-64"><Label className="mb-1 block text-xs">Site</Label>
                <Select value={site} onValueChange={setSite} aria-label="Site">
                  <SelectItem value={ALL}>Every site and company-wide</SelectItem>
                  {s.sites.map((x) => <SelectItem key={x.id} value={x.id}>{x.code} · {x.name}</SelectItem>)}
                </Select></div>
              <p className="ml-auto text-xs text-slate-500" data-testid="macc-rate">
                Discount rate {groupTrim(s.discountRatePct, 1)} %{s.carbonPriceInr != null ? ` · internal carbon price ${fmtInr(s.carbonPriceInr)} per tCO2e` : ""} ·{" "}
                <Link className="text-river-700 underline" href="/settings">change in Settings</Link>
              </p>
            </div>
            <DataState state={curve} rows={6}>
              {(c) => c.bars.length === 0 ? (
                <EmptyState title="No project measured in this unit" description="Add a project, or pick another unit or filter." />
              ) : (
                <Card><CardContent className="space-y-4 pt-6">
                  <div className="grid gap-3 sm:grid-cols-3">
                    <Stat label="Projects on the curve" value={String(c.bars.length)} testid="macc-count" />
                    <Stat label={`Abatement a year (${c.unit})`} value={fmtQty(c.totalAnnual)} />
                    <Stat label={`Of it, saving money (${c.unit})`} value={fmtQty(c.payingForItself)} />
                  </div>
                  <MaccChart curve={c} selected={selected} onSelect={setSelected} />
                  <Alert><Info /><AlertDescription className="text-xs">{c.method}</AlertDescription></Alert>
                  {c.skipped.length > 0 && (
                    <p className="text-xs text-slate-500">Not on the curve: {c.skipped.map((x) => `${x.name} (${x.reason})`).join("; ")}.</p>
                  )}
                </CardContent></Card>
              )}
            </DataState>
            <Section title="Projects" description="Abatement and costs are each project's own estimate. Cost figures on the sample projects are assumptions marked for a source check.">
              <DataState state={projects} rows={5}>
                {(p) => <ProjectTable items={p.items.filter((x) => x.abatementUnit === unit)} canEdit={s.canEdit} selected={selected}
                  onSelect={setSelected} onEdit={setEditing} />}
              </DataState>
            </Section>
            {editing && <ProjectDialog setup={s} project={editing === "new" ? null : editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reload(); }} />}
          </>
        )}
      </DataState>
    </div>
  );
}

function Stat({ label, value, testid }: { label: string; value: string; testid?: string }) {
  return (
    <div className="rounded-lg border border-slate-200 px-4 py-3">
      <p className="text-xs text-slate-500">{label}</p>
      <p className="text-lg font-semibold tabular-nums text-slate-900" data-testid={testid}>{value}</p>
    </div>
  );
}

function ProjectTable({ items, canEdit, selected, onSelect, onEdit }: {
  items: Project[]; canEdit: boolean; selected: string | null; onSelect: (id: string | null) => void; onEdit: (p: Project) => void;
}) {
  if (!items.length) return <EmptyState title="No projects in this unit yet" />;
  const sorted = [...items].sort((a, b) => (a.costPerUnit ?? Infinity) - (b.costPerUnit ?? Infinity));
  return (
    <div className="overflow-x-auto">
      <Table data-testid="project-table">
        <TableHeader><TableRow>
          <TableHead>Project</TableHead><TableHead>Site</TableHead><TableHead>Status</TableHead>
          <TableHead className="text-right">Capex</TableHead><TableHead className="text-right">Running cost a year</TableHead>
          <TableHead className="text-right">Cut a year</TableHead><TableHead className="text-right">Life</TableHead>
          <TableHead className="text-right">Cost per unit</TableHead><TableHead>Savings</TableHead><TableHead>Objective</TableHead>{canEdit && <TableHead />}
        </TableRow></TableHeader>
        <TableBody>
          {sorted.map((p) => (
            <TableRow key={p.id} data-testid="project-row" data-code={p.code} data-state={selected === p.id ? "selected" : undefined}
              className={selected === p.id ? "bg-primary-50" : undefined} onClick={() => onSelect(selected === p.id ? null : p.id)}>
              <TableCell><p className="font-medium text-slate-900">{p.code} {p.name}</p>
                <p className="text-xs text-slate-500">{p.leverLabel}{p.scope ? ` · ${p.scope}` : ""} · from FY {p.startYear}-{String(p.startYear + 1).slice(2)}
                  {p.needsSourceCheck && <span className="ml-1 text-amber-700">· needs source check</span>}</p></TableCell>
              <TableCell>{p.siteCode ?? "Company-wide"}</TableCell>
              <TableCell>{STATUS_LABEL[p.status] ?? p.status}</TableCell>
              <TableCell className="text-right tabular-nums">{fmtInr(p.capexInr)}</TableCell>
              <TableCell className="text-right tabular-nums">{fmtCost(p.opexDeltaInr)}</TableCell>
              <TableCell className="text-right tabular-nums">{fmtQty(p.annualAbatement)} {p.abatementUnit}</TableCell>
              <TableCell className="whitespace-nowrap text-right tabular-nums">{p.lifetimeYears} y</TableCell>
              <TableCell className={`text-right font-medium tabular-nums ${p.costPerUnit != null && p.costPerUnit < 0 ? "text-emerald-700" : "text-slate-900"}`}>
                {fmtCost(p.costPerUnit)}</TableCell>
              <TableCell><ValidationBadge v={p.validation} /></TableCell>
              <TableCell className="text-xs">{p.objective ? <Link className="text-river-700 underline" href={`/missions/${p.objective.id}`}>{p.objective.code}</Link> : "—"}</TableCell>
              {canEdit && <TableCell><Button variant="ghost" size="sm" aria-label={`Edit ${p.code}`} onClick={(e) => { e.stopPropagation(); onEdit(p); }}><Pencil /></Button></TableCell>}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

type Form = {
  name: string; lever: string; plantId: string; scope: string; capexInr: string; opexDeltaInr: string; annualAbatement: string; abatementUnit: string;
  lifetimeYears: string; startYear: string; status: string; objectiveId: string; benefitId: string; note: string;
};
const NONE = "__none";

function ProjectDialog({ setup, project, onClose, onSaved }: { setup: Setup; project: Project | null; onClose: () => void; onSaved: () => void }) {
  const { run, busy, error } = useAction();
  const [f, setF] = useState<Form>(() => ({
    name: project?.name ?? "", lever: project?.lever ?? "EFFICIENCY", plantId: project?.plantId ?? NONE, scope: project?.scope ?? "S2",
    capexInr: String(project?.capexInr ?? ""), opexDeltaInr: String(project?.opexDeltaInr ?? "0"), annualAbatement: String(project?.annualAbatement ?? ""),
    abatementUnit: project?.abatementUnit ?? "tCO2e", lifetimeYears: String(project?.lifetimeYears ?? "10"),
    startYear: String(project?.startYear ?? new Date().getFullYear()), status: project?.status ?? "IDEA", objectiveId: project?.objectiveId ?? NONE,
    benefitId: project?.benefitId ?? NONE, note: project?.note ?? "",
  }));
  const set = (p: Partial<Form>) => setF((x) => ({ ...x, ...p }));
  const save = () => run("save", async () => {
    const body = {
      name: f.name.trim(), lever: f.lever, plantId: f.plantId === NONE ? null : f.plantId, scope: f.abatementUnit === "tCO2e" ? f.scope : null,
      capexInr: Number(f.capexInr || 0), opexDeltaInr: Number(f.opexDeltaInr || 0), annualAbatement: Number(f.annualAbatement),
      abatementUnit: f.abatementUnit, lifetimeYears: Number(f.lifetimeYears), startYear: Number(f.startYear), status: f.status,
      objectiveId: f.objectiveId === NONE ? null : f.objectiveId, benefitId: f.benefitId === NONE ? null : f.benefitId, note: f.note || null,
    };
    await esgApi(project ? `/analytics/projects/${project.id}` : "/analytics/projects", { method: project ? "PUT" : "POST", json: body });
    onSaved();
  });
  const num = (k: keyof Form, label: string, hint?: string) => (
    <div><Label htmlFor={`p-${k}`}>{label}</Label><Input id={`p-${k}`} inputMode="decimal" value={f[k]} onChange={(e) => set({ [k]: e.target.value } as any)} data-testid={`p-${k}`} />
      {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}</div>
  );
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader><DialogTitle>{project ? `Edit ${project.code}` : "Add a project"}</DialogTitle>
          <DialogDescription>Cost per unit is worked out from these figures at the company's discount rate.</DialogDescription></DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2"><Label htmlFor="p-name">Name</Label><Input id="p-name" value={f.name} onChange={(e) => set({ name: e.target.value })} data-testid="p-name" /></div>
          <div><Label>Lever</Label><Select value={f.lever} onValueChange={(v) => set({ lever: v })} aria-label="Lever">{setup.levers.map((l) => <SelectItem key={l.code} value={l.code}>{l.label}</SelectItem>)}</Select></div>
          <div><Label>Site</Label><Select value={f.plantId} onValueChange={(v) => set({ plantId: v })} aria-label="Project site">
            <SelectItem value={NONE}>Company-wide</SelectItem>{setup.sites.map((s) => <SelectItem key={s.id} value={s.id}>{s.code} · {s.name}</SelectItem>)}</Select></div>
          <div><Label>Abatement in</Label><Select value={f.abatementUnit} onValueChange={(v) => set({ abatementUnit: v })} aria-label="Project unit">{setup.units.map((u) => <SelectItem key={u} value={u}>{u}</SelectItem>)}</Select></div>
          {f.abatementUnit === "tCO2e" && <div><Label>Scope it cuts</Label><Select value={f.scope} onValueChange={(v) => set({ scope: v })} aria-label="Scope">{setup.scopes.map((s) => <SelectItem key={s} value={s}>{s.replace("S", "Scope ")}</SelectItem>)}</Select></div>}
          {num("annualAbatement", `Cut a year (${f.abatementUnit})`)}
          {num("capexInr", "Capital cost (₹)")}
          {num("opexDeltaInr", "Change in running cost a year (₹)", "Negative when the project saves money each year.")}
          {num("lifetimeYears", "Life (years)")}
          {num("startYear", "First year", "The calendar year its first financial year starts in.")}
          <div><Label>Status</Label><Select value={f.status} onValueChange={(v) => set({ status: v })} aria-label="Project status">{setup.statuses.map((s) => <SelectItem key={s} value={s}>{STATUS_LABEL[s] ?? s}</SelectItem>)}</Select></div>
          <div><Label>Mission objective</Label><Select value={f.objectiveId} onValueChange={(v) => set({ objectiveId: v })} aria-label="Objective">
            <SelectItem value={NONE}>None</SelectItem>{setup.objectives.map((o) => <SelectItem key={o.id} value={o.id}>{o.code} {o.name}</SelectItem>)}</Select></div>
          <div className="sm:col-span-2"><Label>Savings claim in the benefit register</Label><Select value={f.benefitId} onValueChange={(v) => set({ benefitId: v })} aria-label="Benefit">
            <SelectItem value={NONE}>Not claimed yet</SelectItem>{setup.benefits.map((b) => <SelectItem key={b.id} value={b.id}>{b.projectNo} {b.title}</SelectItem>)}</Select>
            <p className="mt-1 text-xs text-slate-500">Savings count towards a mission only once someone other than the claimant validates them.</p></div>
          <div className="sm:col-span-2"><Label htmlFor="p-note">Note and sources</Label><Textarea id="p-note" rows={2} value={f.note} onChange={(e) => set({ note: e.target.value })} /></div>
        </div>
        <ActionError error={error} />
        <DialogFooter><Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={save} disabled={!!busy || f.name.trim().length < 3 || !f.annualAbatement} data-testid="p-save">{busy ? "Saving…" : "Save"}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
