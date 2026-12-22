"use client";

// Connectors (WS2B): every source that sends data on its own, with its last run.

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Gauge, Plus, Workflow } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectItem } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { RequirePerm } from "@/components/esg/esg-provider";
import { DataState, EmptyState, Spinner } from "@/components/esg/ui";
import { ActionError, useAction } from "@/components/esg/core";
import { ConnBadge, RunCounts, say, useConnMessages, whenText, type CT, type ConnectorOut, type MetaOut, type TemplateOut } from "@/components/esg/connectors";
import { esgApi, useEsg } from "@/lib/esg/api";
import { fmtDateTime } from "@/lib/esg/format";

export default function ConnectorsPage() {
  return (
    <RequirePerm perm="ESG.IMPORT">
      <Connectors />
    </RequirePerm>
  );
}

function Connectors() {
  const t = useConnMessages();
  const st = useEsg<{ items: ConnectorOut[]; canManage: boolean }>("/connectors");
  const [open, setOpen] = useState(false);
  return (
    <div className="space-y-5">
      <PageHeader title={t("title")} description={t("desc")}
        action={<>
          <Button asChild variant="outline"><Link href="/connectors/health" data-testid="link-health"><Gauge className="h-4 w-4" /> {t("health")}</Link></Button>
          <Button asChild variant="outline"><Link href="/connectors/templates" data-testid="link-templates"><Workflow className="h-4 w-4" /> {t("templates")}</Link></Button>
          {st.data?.canManage && <Button onClick={() => setOpen(true)} data-testid="new-connector"><Plus className="h-4 w-4" /> {t("newConnector")}</Button>}
        </>} />
      <DataState state={st}>
        {(d) => !d.items.length ? <EmptyState title={t("none")} /> : (
          <Card>
            <CardContent className="overflow-x-auto pt-5">
              <Table data-testid="connector-list">
                <TableHeader><TableRow>
                  <TableHead>{t("name")}</TableHead><TableHead>{t("template")}</TableHead><TableHead>{t("status")}</TableHead>
                  <TableHead>{t("schedule")}</TableHead><TableHead>{t("lastRun")}</TableHead><TableHead>{t("owner")}</TableHead>
                </TableRow></TableHeader>
                <TableBody>
                  {d.items.map((c) => (
                    <TableRow key={c.id} data-testid={`connector-${c.id}`} data-name={c.name}>
                      <TableCell>
                        <Link href={`/connectors/${c.id}`} className="font-medium text-primary-700 hover:underline">{c.name}</Link>
                        <span className="block text-xs text-slate-500">{c.kindLabel}</span>
                      </TableCell>
                      <TableCell>{c.template?.name ?? "—"}<span className="block text-xs text-slate-500">{c.template?.publishedVersion ? `v${c.template.publishedVersion}` : t("notPublished")}</span></TableCell>
                      <TableCell><ConnBadge code={c.status} t={t} /></TableCell>
                      <TableCell className="text-sm">{whenText(c, t)}{c.nextRunAt && <span className="block text-xs text-slate-500">{t("nextRun", { at: fmtDateTime(c.nextRunAt) })}</span>}</TableCell>
                      <TableCell>
                        {c.lastRun ? (
                          <div className="space-y-0.5">
                            <div className="flex flex-wrap items-center gap-2"><ConnBadge code={c.lastRun.status} t={t} /><span className="text-xs text-slate-500">{fmtDateTime(c.lastRun.startedAt)} · {say(t, c.lastRun.trigger)}</span></div>
                            {c.lastRun.rowsRead !== null && <RunCounts r={c.lastRun} t={t} />}
                          </div>
                        ) : <span className="text-sm text-slate-500">{t("never")}</span>}
                      </TableCell>
                      <TableCell className="text-sm">{c.owner?.name ?? "—"}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        )}
      </DataState>
      {open && <NewConnector t={t} onClose={() => setOpen(false)} />}
    </div>
  );
}

function NewConnector({ t, onClose }: { t: CT; onClose: () => void }) {
  const router = useRouter();
  const meta = useEsg<MetaOut>("/connectors/meta");
  const tpls = useEsg<{ items: TemplateOut[] }>("/connectors/templates");
  const [f, setF] = useState({ name: "", kind: "sftp_csv", templateId: "", schedule: "30 6 * * *", credentialsRef: "" });
  const [cfg, setCfg] = useState<Record<string, string>>({});
  const act = useAction();
  const kind = meta.data?.kinds.find((k) => k.code === f.kind);
  const needsCreds = f.kind !== "excel_template";

  async function create() {
    const out = await act.run("create", () => esgApi<ConnectorOut>("/connectors", {
      method: "POST",
      json: { ...f, schedule: kind?.pull ? f.schedule : null, credentialsRef: needsCreds ? f.credentialsRef || null : null, config: kind?.config.length ? cfg : null },
    }));
    if (out) router.push(`/connectors/${out.id}`);
  }

  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-lg" data-testid="new-connector-dialog">
        <DialogHeader><DialogTitle>{t("newConnector")}</DialogTitle><DialogDescription>{t("desc")}</DialogDescription></DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5"><Label htmlFor="nc-name">{t("name")}</Label><Input id="nc-name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5"><Label htmlFor="nc-kind">{t("kind")}</Label>
              <Select id="nc-kind" value={f.kind} onValueChange={(v) => setF({ ...f, kind: v })}>
                {(meta.data?.kinds ?? []).map((k) => <SelectItem key={k.code} value={k.code}>{k.label}</SelectItem>)}
              </Select></div>
            <div className="space-y-1.5"><Label htmlFor="nc-tpl">{t("template")}</Label>
              <Select id="nc-tpl" value={f.templateId} onValueChange={(v) => setF({ ...f, templateId: v })}>
                <SelectItem value="" disabled>—</SelectItem>
                {(tpls.data?.items ?? []).map((x) => <SelectItem key={x.id} value={x.id}>{x.name}{x.publishedVersion ? ` (v${x.publishedVersion})` : ` (${t("notPublished").toLowerCase()})`}</SelectItem>)}
              </Select></div>
          </div>
          {kind?.pull && (
            <div className="space-y-1.5"><Label htmlFor="nc-cron">{t("schedule")}</Label>
              <Input id="nc-cron" className="font-mono" value={f.schedule} onChange={(e) => setF({ ...f, schedule: e.target.value })} />
              <p className="text-xs text-slate-500">{t("scheduleHint")}</p></div>
          )}
          {needsCreds && (
            <div className="space-y-1.5"><Label htmlFor="nc-cred">{t("credRef")}</Label>
              <Input id="nc-cred" className="font-mono" value={f.credentialsRef} onChange={(e) => setF({ ...f, credentialsRef: e.target.value.toUpperCase() })} placeholder="ERP_SFTP" />
              <p className="text-xs text-slate-500">{t("credRefHint")}</p></div>
          )}
          {!!kind?.config.length && (
            <div className="grid gap-3 sm:grid-cols-2">
              {kind.config.map((k) => (
                <div key={k} className="space-y-1.5"><Label htmlFor={`nc-${k}`}>{say(t, k)}</Label>
                  <Input id={`nc-${k}`} value={cfg[k] ?? ""} onChange={(e) => setCfg({ ...cfg, [k]: e.target.value })} /></div>
              ))}
            </div>
          )}
          <ActionError error={act.error} />
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>{t("cancel")}</Button>
          <Button onClick={create} disabled={f.name.trim().length < 3 || !f.templateId || !!act.busy} data-testid="create-connector">{act.busy ? <Spinner /> : <Plus className="h-4 w-4" />} {t("create")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
