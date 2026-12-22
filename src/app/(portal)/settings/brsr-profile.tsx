"use client";

// BRSR Section A details the ledger does not hold (app/esg/brsr_profile.py). The name, CIN, plants and offices, turnover and
// assurance are not typed here: the report takes them from the portal. Saved whole, validated by the server, audited.

import { useEffect, useState } from "react";
import { CheckCircle2, Plus, Save, Trash2 } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectItem } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Spinner } from "@/components/esg/ui";
import { ActionError, useAction } from "@/components/esg/core";
import { esgApi } from "@/lib/esg/api";

type Activity = { mainActivity: string; businessActivity: string; turnoverPct: number };
type Product = { name: string; nicCode: string; turnoverPct: number };
type Related = { name: string; relation: "HOLDING" | "SUBSIDIARY" | "ASSOCIATE" | "JOINT_VENTURE"; sharesHeldPct: number | null; joinsBrInitiatives: boolean };
export type BrsrProfile = {
  yearOfIncorporation: number | null; registeredAddress: string | null; corporateAddress: string | null; email: string | null;
  telephone: string | null; website: string | null; stockExchanges: string[]; paidUpCapitalInr: number | null; contactName: string | null;
  contactDesignation: string | null; contactEmail: string | null; contactTelephone: string | null;
  reportingBoundary: "STANDALONE" | "CONSOLIDATED" | null; assuranceProvider: string | null; assuranceType: "REASONABLE" | "LIMITED" | "ASSESSMENT" | "NONE" | null;
  activities: Activity[]; products: Product[]; plantsInternational: number; officesInternational: number; statesServed: number | null;
  countriesServed: number | null; exportSharePct: number | null; customerTypes: string | null; related: Related[];
  csrApplicable: boolean | null; netWorthInr: number | null;
};

const RELATION: Record<Related["relation"], string> = { HOLDING: "Holding company", SUBSIDIARY: "Subsidiary", ASSOCIATE: "Associate", JOINT_VENTURE: "Joint venture" };

const str = (v: string) => (v.trim() === "" ? null : v);
const numOrNull = (v: string) => (v.trim() === "" || !Number.isFinite(Number(v)) ? null : Number(v));

function F({ id, label, help, children, wide }: { id: string; label: string; help?: string; children: React.ReactNode; wide?: boolean }) {
  return (
    <div className={`space-y-1.5 ${wide ? "sm:col-span-2" : ""}`}>
      <Label htmlFor={id}>{label}</Label>
      {children}
      {help && <p className="text-xs text-slate-500">{help}</p>}
    </div>
  );
}

export function BrsrProfileCard({ initial, onSaved }: { initial: BrsrProfile; onSaved: () => void }) {
  const [p, setP] = useState<BrsrProfile>(initial);
  const [done, setDone] = useState(false);
  const act = useAction();
  useEffect(() => setP(initial), [initial]);
  const set = <K extends keyof BrsrProfile>(k: K, v: BrsrProfile[K]) => { setDone(false); setP({ ...p, [k]: v }); };

  async function save() {
    setDone(false);
    const r = await act.run("profile", () => esgApi("/settings/brsr-profile", { method: "PUT", json: p }));
    if (r) { setDone(true); onSaved(); }
  }

  const share = (rows: { turnoverPct: number }[]) => rows.reduce((a, r) => a + (Number(r.turnoverPct) || 0), 0);

  return (
    <Card data-testid="brsr-profile-card">
      <CardHeader className="pb-2">
        <CardTitle className="text-base">BRSR Section A: details of the listed entity</CardTitle>
        <CardDescription>
          Items 3 to 19, 23 and 24 that the portal does not already hold. The name and CIN come from the Company tab, plants and offices
          from the sites, the turnover from the calculation and the assurance from the assessor engagement. An item left empty is printed
          as &ldquo;not given&rdquo;, never guessed.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <F id="bp-year" label="3. Year of incorporation">
            <Input id="bp-year" inputMode="numeric" value={p.yearOfIncorporation ?? ""} onChange={(e) => set("yearOfIncorporation", numOrNull(e.target.value))} data-testid="bp-year" />
          </F>
          <F id="bp-capital" label="11. Paid-up capital (₹)">
            <Input id="bp-capital" inputMode="decimal" value={p.paidUpCapitalInr ?? ""} onChange={(e) => set("paidUpCapitalInr", numOrNull(e.target.value))} />
          </F>
          <F id="bp-reg" label="4. Registered office address" wide>
            <Input id="bp-reg" value={p.registeredAddress ?? ""} onChange={(e) => set("registeredAddress", str(e.target.value))} data-testid="bp-registered" />
          </F>
          <F id="bp-corp" label="5. Corporate address" wide>
            <Input id="bp-corp" value={p.corporateAddress ?? ""} onChange={(e) => set("corporateAddress", str(e.target.value))} />
          </F>
          <F id="bp-email" label="6. E-mail"><Input id="bp-email" type="email" value={p.email ?? ""} onChange={(e) => set("email", str(e.target.value))} /></F>
          <F id="bp-tel" label="7. Telephone"><Input id="bp-tel" value={p.telephone ?? ""} onChange={(e) => set("telephone", str(e.target.value))} /></F>
          <F id="bp-web" label="8. Website"><Input id="bp-web" value={p.website ?? ""} onChange={(e) => set("website", str(e.target.value))} placeholder="https://" /></F>
          <F id="bp-ex" label="10. Stock exchanges where listed" help="Separate them with commas.">
            <Input id="bp-ex" value={p.stockExchanges.join(", ")} onChange={(e) => set("stockExchanges", e.target.value.split(",").map((x) => x.trimStart()))} />
          </F>
          <F id="bp-cname" label="12. Contact person for the report"><Input id="bp-cname" value={p.contactName ?? ""} onChange={(e) => set("contactName", str(e.target.value))} /></F>
          <F id="bp-cdes" label="Designation"><Input id="bp-cdes" value={p.contactDesignation ?? ""} onChange={(e) => set("contactDesignation", str(e.target.value))} /></F>
          <F id="bp-cmail" label="Contact e-mail"><Input id="bp-cmail" type="email" value={p.contactEmail ?? ""} onChange={(e) => set("contactEmail", str(e.target.value))} /></F>
          <F id="bp-ctel" label="Contact telephone"><Input id="bp-ctel" value={p.contactTelephone ?? ""} onChange={(e) => set("contactTelephone", str(e.target.value))} /></F>
          <F id="bp-boundary" label="13. Reporting boundary">
            <Select id="bp-boundary" aria-label="Reporting boundary" value={p.reportingBoundary ?? ""} onValueChange={(v) => set("reportingBoundary", (v || null) as BrsrProfile["reportingBoundary"])}>
              <SelectItem value="" disabled>Choose</SelectItem>
              <SelectItem value="STANDALONE">Standalone</SelectItem>
              <SelectItem value="CONSOLIDATED">Consolidated</SelectItem>
            </Select>
          </F>
          <F id="bp-aprov" label="14–15. Assurance provider and type" help="Used only for a year no assessor engagement covers.">
            <div className="flex gap-2">
              <Input id="bp-aprov" value={p.assuranceProvider ?? ""} onChange={(e) => set("assuranceProvider", str(e.target.value))} />
              <Select aria-label="Type of assurance" value={p.assuranceType ?? ""} onValueChange={(v) => set("assuranceType", (v || null) as BrsrProfile["assuranceType"])}>
                <SelectItem value="" disabled>Type</SelectItem>
                <SelectItem value="REASONABLE">Reasonable</SelectItem>
                <SelectItem value="LIMITED">Limited</SelectItem>
                <SelectItem value="ASSESSMENT">Assessment</SelectItem>
                <SelectItem value="NONE">None obtained</SelectItem>
              </Select>
            </div>
          </F>
        </div>

        <RowsEditor
          title="16. Business activities (accounting for 90% of turnover)" total={share(p.activities)}
          rows={p.activities} onChange={(rows) => set("activities", rows)} blank={{ mainActivity: "", businessActivity: "", turnoverPct: 0 }}
          cols={[["mainActivity", "Main activity"], ["businessActivity", "Business activity"], ["turnoverPct", "% of turnover"]]} testId="bp-activities"
        />
        <RowsEditor
          title="17. Products and services (accounting for 90% of turnover)" total={share(p.products)}
          rows={p.products} onChange={(rows) => set("products", rows)} blank={{ name: "", nicCode: "", turnoverPct: 0 }}
          cols={[["name", "Product or service"], ["nicCode", "NIC code"], ["turnoverPct", "% of turnover"]]} testId="bp-products"
        />

        <div className="grid gap-4 sm:grid-cols-3">
          <F id="bp-pint" label="18. Plants abroad"><Input id="bp-pint" inputMode="numeric" value={p.plantsInternational} onChange={(e) => set("plantsInternational", Number(e.target.value) || 0)} /></F>
          <F id="bp-oint" label="Offices abroad"><Input id="bp-oint" inputMode="numeric" value={p.officesInternational} onChange={(e) => set("officesInternational", Number(e.target.value) || 0)} /></F>
          <div />
          <F id="bp-states" label="19. States served"><Input id="bp-states" inputMode="numeric" value={p.statesServed ?? ""} onChange={(e) => set("statesServed", numOrNull(e.target.value))} /></F>
          <F id="bp-countries" label="Countries served"><Input id="bp-countries" inputMode="numeric" value={p.countriesServed ?? ""} onChange={(e) => set("countriesServed", numOrNull(e.target.value))} /></F>
          <F id="bp-export" label="Exports, % of turnover"><Input id="bp-export" inputMode="decimal" value={p.exportSharePct ?? ""} onChange={(e) => set("exportSharePct", numOrNull(e.target.value))} /></F>
        </div>
        <F id="bp-cust" label="Types of customers">
          <Textarea id="bp-cust" rows={2} value={p.customerTypes ?? ""} onChange={(e) => set("customerTypes", str(e.target.value))} />
        </F>

        <div className="space-y-2" data-testid="bp-related">
          <p className="text-sm font-medium text-slate-800">23. Holding, subsidiary and associate companies (including joint ventures)</p>
          {p.related.map((r, i) => (
            <div key={i} className="grid items-center gap-2 sm:grid-cols-[2fr_1fr_6rem_auto_auto]">
              <Input aria-label="Company" value={r.name} onChange={(e) => set("related", p.related.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} />
              <Select aria-label="Relation" value={r.relation} onValueChange={(v) => set("related", p.related.map((x, j) => (j === i ? { ...x, relation: v as Related["relation"] } : x)))}>
                {Object.entries(RELATION).map(([k, l]) => <SelectItem key={k} value={k}>{l}</SelectItem>)}
              </Select>
              <Input aria-label="% of shares held" inputMode="decimal" value={r.sharesHeldPct ?? ""} onChange={(e) => set("related", p.related.map((x, j) => (j === i ? { ...x, sharesHeldPct: numOrNull(e.target.value) } : x)))} />
              <label className="flex items-center gap-1.5 text-xs text-slate-600">
                <Switch checked={r.joinsBrInitiatives} onCheckedChange={(v) => set("related", p.related.map((x, j) => (j === i ? { ...x, joinsBrInitiatives: v } : x)))} aria-label="Takes part in the business responsibility initiatives" />
                BR initiatives
              </label>
              <Button variant="ghost" size="sm" onClick={() => set("related", p.related.filter((_, j) => j !== i))} aria-label="Remove"><Trash2 className="h-4 w-4" /></Button>
            </div>
          ))}
          <Button variant="outline" size="sm" onClick={() => set("related", [...p.related, { name: "", relation: "SUBSIDIARY", sharesHeldPct: null, joinsBrInitiatives: false }])}>
            <Plus className="h-4 w-4" /> Add a company
          </Button>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <F id="bp-csr" label="24. CSR applicable under section 135">
            <Select id="bp-csr" aria-label="CSR applicable" value={p.csrApplicable === null ? "" : p.csrApplicable ? "yes" : "no"}
                    onValueChange={(v) => set("csrApplicable", v === "" ? null : v === "yes")}>
              <SelectItem value="" disabled>Choose</SelectItem>
              <SelectItem value="yes">Yes</SelectItem>
              <SelectItem value="no">No</SelectItem>
            </Select>
          </F>
          <F id="bp-nw" label="Net worth (₹)" help="The turnover is the year's calculated revenue.">
            <Input id="bp-nw" inputMode="decimal" value={p.netWorthInr ?? ""} onChange={(e) => set("netWorthInr", numOrNull(e.target.value))} />
          </F>
        </div>

        <ActionError error={act.error} />
        {done && <Alert variant="success" data-testid="brsr-profile-saved"><CheckCircle2 /><AlertDescription>Section A details saved.</AlertDescription></Alert>}
        <Button onClick={save} disabled={!!act.busy} data-testid="brsr-profile-save">{act.busy ? <Spinner /> : <Save className="h-4 w-4" />} Save Section A details</Button>
      </CardContent>
    </Card>
  );
}

function RowsEditor<R extends Record<string, string | number>>({ title, rows, onChange, blank, cols, total, testId }: {
  title: string; rows: R[]; onChange: (rows: R[]) => void; blank: R; cols: [keyof R & string, string][]; total: number; testId: string;
}) {
  return (
    <div className="space-y-2" data-testid={testId}>
      <p className="text-sm font-medium text-slate-800">{title}</p>
      {rows.map((r, i) => (
        <div key={i} className="grid items-center gap-2 sm:grid-cols-[2fr_2fr_7rem_auto]">
          {cols.map(([k, label]) => (
            <Input key={k} aria-label={label} placeholder={label} inputMode={typeof blank[k] === "number" ? "decimal" : undefined} value={r[k]}
                   onChange={(e) => onChange(rows.map((x, j) => (j === i ? { ...x, [k]: typeof blank[k] === "number" ? Number(e.target.value) || 0 : e.target.value } : x)))} />
          ))}
          <Button variant="ghost" size="sm" onClick={() => onChange(rows.filter((_, j) => j !== i))} aria-label="Remove"><Trash2 className="h-4 w-4" /></Button>
        </div>
      ))}
      <div className="flex items-center gap-3">
        <Button variant="outline" size="sm" onClick={() => onChange([...rows, { ...blank }])}><Plus className="h-4 w-4" /> Add a row</Button>
        <span className={`text-xs ${total > 100.5 ? "text-rose-700" : "text-slate-500"}`}>Shares add up to {Math.round(total * 10) / 10}%{total > 100.5 ? ": more than 100%" : ""}</span>
      </div>
    </div>
  );
}
