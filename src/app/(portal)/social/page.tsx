"use client";

// WS6 — the BRSR social and governance tables, one form each, for the financial
// year chosen in the header. HR, safety, legal, CSR and customer-service owners
// fill them in their own language; a reviewer approves or returns a whole form.

import Link from "next/link";
import { useMemo, useState } from "react";
import { ChevronRight, Info, Lock } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { RequirePerm, useEsgMe } from "@/components/esg/esg-provider";
import { LangSwitch, TDataState } from "@/components/esg/core";
import { FormStatus, sayCode, useSocialMessages, type FormItem, type FormsOut } from "@/components/esg/social";
import { useEsg } from "@/lib/esg/api";
import { fyToParam, usePeriod } from "@/lib/esg/period";
import { useEsgI18n } from "@/lib/esg/i18n";

export default function SocialFormsPage() {
  return (
    <RequirePerm perm="ESG.READ">
      <SocialForms />
    </RequirePerm>
  );
}

function SocialForms() {
  const { me } = useEsgMe();
  const i18n = useEsgI18n(me.defaultLocale);
  const t = useSocialMessages(me.defaultLocale);
  const { fy } = usePeriod();
  const st = useEsg<FormsOut>(fy ? `/social/forms?fy=${encodeURIComponent(fy)}&lang=${i18n.locale}` : null);
  const [tab, setTab] = useState("ALL");

  return (
    <div className="space-y-5">
      <PageHeader title={t("title")} description={t("desc")} breadcrumbs={[{ label: t("title") }]} action={<LangSwitch i18n={i18n} />} />
      <TDataState state={st} i18n={i18n} empty={(d) => d.forms.length === 0} emptyTitle={t("noForms")}>
        {(d) => <FormsBody d={d} tab={tab} setTab={setTab} />}
      </TDataState>
    </div>
  );
}

function FormsBody({ d, tab, setTab }: { d: FormsOut; tab: string; setTab: (v: string) => void }) {
  const { me } = useEsgMe();
  const i18n = useEsgI18n(me.defaultLocale);
  const t = useSocialMessages(me.defaultLocale);
  const locked = d.periodStatus === "LOCKED" || d.periodStatus === "RESTATED";
  const shown = useMemo(() => d.forms.filter((f) => tab === "ALL" || f.principle === tab), [d.forms, tab]);
  const tabLabel = (k: string) => (k === "A" ? t("sectionA") : t("principle", { n: k.slice(1) }));

  return (
    <div className="space-y-4">
      <Alert variant={locked ? "muted" : "info"} data-testid="forms-year">
        {locked ? <Lock /> : <Info />}
        <AlertDescription>
          {locked ? t("yearLocked", { fy: d.fy }) : t("yearOpen", { fy: d.fy, month: i18n.monthLabel(d.month) })}
        </AlertDescription>
      </Alert>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="h-auto flex-wrap justify-start">
          <TabsTrigger value="ALL" data-testid="forms-tab-ALL">{t("allForms")}</TabsTrigger>
          {d.principles.map((p) => (
            <TabsTrigger key={p.key} value={p.key} title={p.label} data-testid={`forms-tab-${p.key}`}>{tabLabel(p.key)}</TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      <Card>
        <CardContent className="pt-4">
          <div className="overflow-x-auto">
            <Table data-testid="forms-table">
              <TableHeader>
                <TableRow>
                  <TableHead className="min-w-[18rem]">{t("form")}</TableHead>
                  <TableHead>{t("owner")}</TableHead>
                  <TableHead>{t("status")}</TableHead>
                  <TableHead className="min-w-[10rem]">{t("progress")}</TableHead>
                  <TableHead className="w-10" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {shown.map((f) => <FormRow key={f.key} f={f} fy={d.fy} />)}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function FormRow({ f, fy }: { f: FormItem; fy: string }) {
  const { me } = useEsgMe();
  const t = useSocialMessages(me.defaultLocale);
  const href = `/social/${f.key}?fy=${fyToParam(fy)}`;  // the form opens on this list's year
  const cells = f.counts.cells ?? 0;
  const approved = f.counts.APPROVED ?? 0;
  return (
    <TableRow data-testid={`form-row-${f.key}`} data-status={f.status}>
      <TableCell>
        <Link href={href} className="font-medium text-primary-700 hover:underline" data-testid={`form-link-${f.key}`}>{f.title}</Link>
        <p className="mt-0.5 text-xs text-slate-500">
          BRSR {f.brsr}{f.gri.length ? ` · GRI ${f.gri.join(", ")}` : ""} · {f.indicator === "LEADERSHIP" ? "Leadership" : "Essential"}
        </p>
      </TableCell>
      <TableCell className="text-sm text-slate-600">{sayCode(t, f.owner)}</TableCell>
      <TableCell><FormStatus status={f.status === "FEED" && f.feed === "hr" ? "FEED_HR" : f.status} t={t} /></TableCell>
      <TableCell>
        {f.feed ? <span className="text-xs text-slate-500">{t(f.feed === "hr" ? "FEED_HR" : "FEED")}</span> : (
          <div className="space-y-1">
            <Progress value={cells ? (approved / cells) * 100 : 0} aria-label={t("approvedOf", { n: approved, m: cells })} />
            <p className="text-xs text-slate-500">{t("approvedOf", { n: approved, m: cells })}</p>
          </div>
        )}
      </TableCell>
      <TableCell>
        <Link href={href} aria-label={t("open")} className="text-slate-400 hover:text-primary-700"><ChevronRight className="h-4 w-4" /></Link>
      </TableCell>
    </TableRow>
  );
}
