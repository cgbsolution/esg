"use client";

// Add or change an objective. The baseline is never typed: the API takes it from the calculated figure for the baseline
// year, and the status is worked out from the baseline, target, trajectory and latest figure (app/esg/progress.py).

import { useEffect, useState } from "react";
import { Plus, Save } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectItem } from "@/components/ui/select";
import { Spinner } from "@/components/esg/ui";
import { esgApi, EsgApiError } from "@/lib/esg/api";

export type MetricOption = { code: string; label: string; unit: string };
export type ObjectiveDraft = {
  id?: string; missionId?: string; name?: string; metricCode?: string | null; baselineYear?: string; targetYear?: string;
  targetValue?: number | null; ownerName?: string | null; unit?: string;
};

const FY = /^FY \d{4}-\d{2}$/;

function nextFys(from: string | undefined, n: number): string[] {
  const y = from && FY.test(from) ? Number(from.slice(3, 7)) : new Date().getFullYear();
  return Array.from({ length: n }, (_, i) => `FY ${y + i + 1}-${String((y + i + 2) % 100).padStart(2, "0")}`);
}

export function ObjectiveDialog({ open, onOpenChange, missions, metrics, completeFys, initial, onSaved }: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  missions?: { id: string; code: string; name: string }[];
  metrics?: MetricOption[];
  completeFys: string[];
  initial?: ObjectiveDraft;
  onSaved: () => void;
}) {
  const editing = !!initial?.id;
  const [missionId, setMissionId] = useState("");
  const [name, setName] = useState("");
  const [metric, setMetric] = useState("");
  const [baselineYear, setBaselineYear] = useState("");
  const [targetYear, setTargetYear] = useState("");
  const [mode, setMode] = useState<"pct" | "value">("pct");
  const [amount, setAmount] = useState("");
  const [owner, setOwner] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setMissionId(initial?.missionId ?? missions?.[0]?.id ?? "");
    setName(initial?.name ?? "");
    setMetric(initial?.metricCode ?? "");
    setBaselineYear(initial?.baselineYear ?? completeFys[completeFys.length - 1] ?? "");
    setTargetYear(initial?.targetYear ?? "FY 2029-30");
    setMode(editing ? "value" : "pct");
    setAmount(editing && initial?.targetValue != null ? String(initial.targetValue) : "");
    setOwner(initial?.ownerName ?? "");
    setErr(null);
  }, [open, initial, missions, completeFys, editing]);

  const unit = editing ? initial?.unit : metrics?.find((m) => m.code === metric)?.unit;
  const n = amount.trim() === "" ? null : Number(amount);
  const valid = !!name.trim() && name.trim().length >= 3 && !!baselineYear && !!targetYear && n !== null && Number.isFinite(n)
    && (editing || (!!missionId && !!metric));

  const save = async () => {
    setBusy(true);
    setErr(null);
    const aim = mode === "pct" ? { reductionPct: n } : { targetValue: n };
    try {
      if (editing) {
        await esgApi(`/missions/objectives/${initial!.id}`, { method: "PUT", json: { name: name.trim(), baselineYear, targetYear, ...aim, ownerName: owner } });
      } else {
        await esgApi("/missions/objectives", { method: "POST", json: { missionId, name: name.trim(), metricCode: metric, baselineYear, targetYear, ...aim, ownerName: owner || null } });
      }
      onSaved();
      onOpenChange(false);
    } catch (e) {
      setErr(e instanceof EsgApiError ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl" data-testid="objective-dialog">
        <DialogHeader>
          <DialogTitle>{editing ? "Change the objective" : "Add an objective"}</DialogTitle>
          <DialogDescription>
            The baseline is the calculated figure for the baseline year, so it cannot be typed in. The status is worked out every time
            from the baseline, the target, the straight-line trajectory between them and the latest calculated figure.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          {!editing && (
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="obj-mission">Mission</Label>
                <Select value={missionId} onValueChange={setMissionId} id="obj-mission" aria-label="Mission">
                  {(missions ?? []).map((m) => <SelectItem key={m.id} value={m.id}>{m.code} · {m.name}</SelectItem>)}
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="obj-metric">Calculated figure</Label>
                <Select value={metric} onValueChange={setMetric} id="obj-metric" aria-label="Calculated figure">
                  <SelectItem value="" disabled>Choose a figure</SelectItem>
                  {(metrics ?? []).map((m) => <SelectItem key={m.code} value={m.code}>{m.label} ({m.unit})</SelectItem>)}
                </Select>
              </div>
            </div>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="obj-name">Objective</Label>
            <Input id="obj-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Cut Scope 1 and 2 emissions per tonne" data-testid="objective-name" />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Baseline year (a complete year)</Label>
              <Select value={baselineYear} onValueChange={setBaselineYear} aria-label="Baseline year">
                {completeFys.map((f) => <SelectItem key={f} value={f}>{f}</SelectItem>)}
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Target year</Label>
              <Select value={targetYear} onValueChange={setTargetYear} aria-label="Target year">
                {Array.from(new Set([targetYear, ...nextFys(baselineYear, 12)].filter(Boolean))).map((f) => <SelectItem key={f} value={f}>{f}</SelectItem>)}
              </Select>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>Target</Label>
            <RadioGroup value={mode} onValueChange={(v) => setMode(v as "pct" | "value")} className="flex gap-6">
              <label className="flex items-center gap-2 text-sm"><RadioGroupItem value="pct" /> Change from the baseline (%)</label>
              <label className="flex items-center gap-2 text-sm"><RadioGroupItem value="value" /> A value{unit ? ` (${unit})` : ""}</label>
            </RadioGroup>
            <Input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} data-testid="objective-target"
                   placeholder={mode === "pct" ? "e.g. 30 for a 30% cut; -20 for a 20% rise" : "the figure to reach in the target year"} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="obj-owner">Owner (optional)</Label>
            <Input id="obj-owner" value={owner} onChange={(e) => setOwner(e.target.value)} />
          </div>
          {err && <Alert variant="destructive"><AlertDescription>{err}</AlertDescription></Alert>}
        </div>
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={save} disabled={busy || !valid} data-testid="objective-save">
            {busy ? <Spinner /> : editing ? <Save className="h-4 w-4" /> : <Plus className="h-4 w-4" />} {editing ? "Save" : "Add objective"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
