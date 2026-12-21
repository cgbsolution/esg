"use client";

// One connector (WS2B): run it or upload a file, its runs with what each read,
// filed and rejected, and, for administrators, its settings and credentials.

import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { CheckCircle2, Download, Pause, Play, Power, Upload } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { RequirePerm } from "@/components/esg/esg-provider";
import { DataState, LoadingState, Spinner } from "@/components/esg/ui";
import { ActionError, useAction } from "@/components/esg/core";
import { ConnBadge, RunCounts, RunView, say, useConnMessages, whenText, type CT, type ConnectorOut, type RunDetail } from "@/components/esg/connectors";
import { esgApi, esgDownload, esgUpload, useEsg, usePoll } from "@/lib/esg/api";
import { fmtDateTime } from "@/lib/esg/format";
import { cn } from "@/lib/utils";

const SECRET_PARTS = ["USERNAME", "PASSWORD", "PRIVATE_KEY", "HOST_KEY", "TOKEN", "HMAC"];
// What each part of the secret is called on screen; the server's own names stay off it.
const PART_LABEL: Record<string, string> = {
  USERNAME: "User name", PASSWORD: "Password", PRIVATE_KEY: "Private key", HOST_KEY: "Server host key", TOKEN: "Access token", HMAC: "Signing secret",
};
const PARTS_FOR: Record<string, string[]> = {
  sftp_csv: ["USERNAME", "HOST_KEY", "PASSWORD", "PRIVATE_KEY"], https_pull: ["TOKEN", "USERNAME", "PASSWORD"], odata: ["TOKEN", "USERNAME", "PASSWORD"],
  webhook_push: ["HMAC"], excel_template: [],
};

export default function ConnectorPage() {
  return (
    <RequirePerm perm="ESG.IMPORT">
      <Connector />
    </RequirePerm>
  );
}

function Connector() {
  const t = useConnMessages();
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const params = useSearchParams();
  const st = useEsg<ConnectorOut>(`/connectors/${id}`);
  const c = st.data;
  const running = !!c?.runs?.some((r) => r.status === "RUNNING");
  usePoll(st, running, 1500);
  const runId = params.get("run") ?? c?.runs?.[0]?.id ?? null;
  const pick = (rid: string) => router.replace(`/connectors/${id}?run=${rid}`, { scroll: false });
  const file = useRef<HTMLInputElement>(null);
  const act = useAction();

  async function after(p: Promise<{ id?: string; run?: { id: string } | null } | undefined>) {
    const out = await p;
    const rid = out?.id ?? out?.run?.id;
    st.reload();
    if (rid) pick(rid);
  }
  const runNow = () => after(act.run("run", () => esgApi(`/connectors/${id}/run`, { method: "POST" })));
  const settle = () => after(act.run("settle", () => esgApi(`/connectors/${id}/settle`, { method: "POST" })));
  const upload = (f: File) => after(act.run("upload", () => esgUpload(`/connectors/${id}/upload`, f)));
  const setStatus = async (status: string) => { if (await act.run("status", () => esgApi(`/connectors/${id}/status`, { method: "POST", json: { status } }))) st.reload(); };

  return (
    <div className="space-y-5">
      <DataState state={st}>
        {(c) => (
          <>
            <PageHeader title={c.name}
              description={<span>{c.kindLabel} · {c.template?.name ?? "—"} {c.template?.publishedVersion ? `v${c.template.publishedVersion}` : `(${t("notPublished").toLowerCase()})`} · {whenText(c, t)}{c.owner?.name ? ` · ${t("owner")}: ${c.owner.name}` : ""}</span>}
              breadcrumbs={[{ label: t("title"), href: "/connectors" }, { label: c.name }]}
              action={<>
                <ConnBadge code={c.status} t={t} />
                {c.kind !== "webhook_push" && c.kind !== "excel_template" && (
                  <Button onClick={runNow} disabled={!!act.busy || c.status === "PAUSED" || running} data-testid="run-now">{act.busy === "run" ? <Spinner /> : <Play className="h-4 w-4" />} {t("runNow")}</Button>
                )}
                <input ref={file} type="file" accept=".csv,.xlsx,.xls,.json" className="sr-only" data-testid="upload-input"
                  onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f); e.target.value = ""; }} />
                <Button variant={c.kind === "excel_template" ? "default" : "outline"} onClick={() => file.current?.click()} disabled={!!act.busy || c.status === "PAUSED"} data-testid="upload">
                  {act.busy === "upload" ? <Spinner /> : <Upload className="h-4 w-4" />} {t("upload")}
                </Button>
                {c.kind === "excel_template" && (
                  <Button variant="ghost" onClick={() => act.run("blank", () => esgDownload(`/connectors/${id}/blank.xlsx`, "connector.xlsx"))}><Download className="h-4 w-4" /> {t("blank")}</Button>
                )}
                {c.canManage && (c.status === "ACTIVE"
                  ? <Button variant="outline" onClick={() => setStatus("PAUSED")} disabled={!!act.busy} data-testid="pause"><Pause className="h-4 w-4" /> {t("pause")}</Button>
                  : <Button variant="outline" onClick={() => setStatus("ACTIVE")} disabled={!!act.busy} data-testid="switch-on"><Power className="h-4 w-4" /> {t("switchOn")}</Button>)}
              </>} />
            <ActionError error={act.error} />
            {c.lastRunStatus === "FAILED" && c.lastRun?.error && (
              <Alert variant="destructive"><div><AlertTitle>{t("failed")}</AlertTitle><AlertDescription>{c.lastRun.error}</AlertDescription></div></Alert>
            )}
            {!!c.heldRows && (
              <Alert data-testid="held-rows">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <AlertDescription>{t("held", { n: c.heldRows })}</AlertDescription>
                  <Button size="sm" variant="outline" onClick={settle} disabled={!!act.busy}>{act.busy === "settle" ? <Spinner /> : <CheckCircle2 className="h-4 w-4" />} {t("settle")}</Button>
                </div>
              </Alert>
            )}
            <div className="grid grid-cols-1 gap-5 xl:grid-cols-5">
              <Card className="min-w-0 xl:col-span-2">
                <CardHeader className="pb-2"><CardTitle className="text-base">{t("runs")}</CardTitle></CardHeader>
                <CardContent className="overflow-x-auto">
                  {!c.runs?.length ? <p className="text-sm text-slate-500">{t("noRuns")}</p> : (
                    <Table data-testid="run-list">
                      <TableHeader><TableRow><TableHead>{t("started")}</TableHead><TableHead>{t("status")}</TableHead></TableRow></TableHeader>
                      <TableBody>
                        {c.runs.map((r) => (
                          <TableRow key={r.id} data-testid={`run-${r.id}`} aria-selected={r.id === runId} onClick={() => pick(r.id)}
                            className={cn("cursor-pointer", r.id === runId && "bg-primary-50/60")}>
                            <TableCell>
                              <button type="button" className="text-left font-medium text-primary-700 hover:underline" onClick={(e) => { e.stopPropagation(); pick(r.id); }}>{fmtDateTime(r.startedAt)}</button>
                              <span className="block text-xs text-slate-500">{say(t, r.trigger)}{r.sourceName ? ` · ${r.sourceName}` : ""}</span>
                            </TableCell>
                            <TableCell><ConnBadge code={r.status} t={t} />{r.rowsRead !== null && <span className="mt-1 block"><RunCounts r={r} t={t} /></span>}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  )}
                </CardContent>
              </Card>
              <Card className="min-w-0 xl:col-span-3">
                <CardHeader className="pb-2"><CardTitle className="text-base">{t("run")}</CardTitle></CardHeader>
                <CardContent>{runId ? <Run cid={id} rid={runId} name={c.name} t={t} running={running} /> : <p className="text-sm text-slate-500">{t("noRuns")}</p>}</CardContent>
              </Card>
            </div>
            {c.kind === "webhook_push" && c.hookPath && <WebhookHelp c={c} t={t} />}
            {c.canManage && <Settings c={c} t={t} onSaved={st.reload} />}
          </>
        )}
      </DataState>
    </div>
  );
}

function Run({ cid, rid, name, t, running }: { cid: string; rid: string; name: string; t: CT; running: boolean }) {
  const st = useEsg<RunDetail>(`/connectors/${cid}/runs/${rid}`);
  usePoll(st, st.data?.status === "RUNNING" || running, 1500);
  if (!st.data || st.data.id !== rid) return st.error ? <DataState state={st}>{() => null}</DataState> : <LoadingState rows={5} />;
  return <RunView cid={cid} run={st.data} name={name} t={t} />;
}

function WebhookHelp({ c, t }: { c: ConnectorOut; t: CT }) {
  const ref = (c.credentialsRef ?? "").toUpperCase() || "—";
  const body = `{"rows": [{"meter": "BM7731042", "start": "2026-06-01T00:00:00+05:30", "end": "2026-06-01T00:15:00+05:30", "value": "41.5", "unit": "kWh"}]}`;
  return (
    <Card data-testid="webhook-help">
      <CardHeader className="pb-2"><CardTitle className="text-base">{t("webhook")}</CardTitle><CardDescription>{t("webhookDesc")}</CardDescription></CardHeader>
      <CardContent className="space-y-3 text-sm">
        <div><p className="font-medium text-slate-800">{t("webhookUrl")}</p><code className="mt-1 block break-all rounded bg-slate-100 px-2 py-1.5 text-xs" data-testid="webhook-url">POST {c.hookPath}</code></div>
        <div><p className="font-medium text-slate-800">{t("webhookHeaders")}</p>
          <pre className="mt-1 overflow-x-auto rounded bg-slate-100 px-2 py-1.5 text-xs">{`Content-Type: application/json\nIdempotency-Key: <unique for each push>\nX-ESG-Timestamp: <Unix time in seconds, at most 5 minutes old>\nX-ESG-Signature: sha256=<hex HMAC-SHA256 of: timestamp, new line, idempotency key, new line, raw body>`}</pre></div>
        <div><p className="font-medium text-slate-800">{t("webhookBody")}</p><pre className="mt-1 overflow-x-auto rounded bg-slate-100 px-2 py-1.5 text-xs">{body}</pre></div>
        <p className="text-slate-600">{t("webhookSecret", { ref })}</p>
      </CardContent>
    </Card>
  );
}

function Settings({ c, t, onSaved }: { c: ConnectorOut; t: CT; onSaved: () => void }) {
  const [schedule, setSchedule] = useState(c.schedule ?? "");
  const [cred, setCred] = useState(c.credentialsRef ?? "");
  const [cfg, setCfg] = useState<Record<string, string>>(() => Object.fromEntries(Object.entries(c.config ?? {}).map(([k, v]) => [k, String(v)])));
  const meta = useEsg<{ kinds: { code: string; config: string[]; pull: boolean }[] }>("/connectors/meta");
  const kind = meta.data?.kinds.find((k) => k.code === c.kind);
  const act = useAction();
  const [ok, setOk] = useState(false);
  useEffect(() => setOk(false), [schedule, cred, cfg]);
  const parts = (PARTS_FOR[c.kind] ?? SECRET_PARTS);

  async function save() {
    const json: Record<string, unknown> = { credentialsRef: c.kind === "excel_template" ? null : cred || null };
    if (kind?.pull) json.schedule = schedule || null;
    if (kind?.config.length) json.config = cfg;
    if (await act.run("save", () => esgApi(`/connectors/${c.id}`, { method: "PATCH", json }))) { setOk(true); onSaved(); }
  }

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
      <Card>
        <CardHeader className="pb-2"><CardTitle className="text-base">{t("settings")}</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          {kind?.pull && (
            <div className="space-y-1.5"><Label htmlFor="s-cron">{t("schedule")}</Label>
              <Input id="s-cron" className="font-mono" value={schedule} onChange={(e) => setSchedule(e.target.value)} data-testid="settings-schedule" />
              <p className="text-xs text-slate-500">{c.scheduleText ? `${c.scheduleText}. ` : ""}{t("scheduleHint")}</p></div>
          )}
          {c.kind !== "excel_template" && (
            <div className="space-y-1.5"><Label htmlFor="s-cred">{t("credRef")}</Label>
              <Input id="s-cred" className="font-mono" value={cred} onChange={(e) => setCred(e.target.value.toUpperCase())} />
              <p className="text-xs text-slate-500">{t("credRefHint")}</p></div>
          )}
          {!!kind?.config.length && (
            <div className="grid gap-3 sm:grid-cols-2">
              {kind.config.map((k) => (
                <div key={k} className="space-y-1.5"><Label htmlFor={`s-${k}`}>{say(t, k)}</Label>
                  <Input id={`s-${k}`} value={cfg[k] ?? ""} onChange={(e) => setCfg({ ...cfg, [k]: e.target.value })} /></div>
              ))}
            </div>
          )}
          <ActionError error={act.error} />
          <div className="flex items-center justify-end gap-3">
            {ok && <span className="text-sm text-emerald-700" role="status">{t("saved")}</span>}
            <Button onClick={save} disabled={!!act.busy} data-testid="settings-save">{act.busy ? <Spinner /> : null} {t("save")}</Button>
          </div>
        </CardContent>
      </Card>
      {c.kind !== "excel_template" && (
        <Card data-testid="credentials">
          <CardHeader className="pb-2"><CardTitle className="text-base">{t("credentials")}</CardTitle><CardDescription>{t("credentialsDesc")}</CardDescription></CardHeader>
          <CardContent>
            {!c.credentialsRef ? <p className="text-sm text-slate-500">{t("credRefHint")}</p> : (
              <ul className="space-y-1.5">
                {parts.map((p) => (
                  <li key={p} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                    <span>{PART_LABEL[p] ?? p}</span>
                    <Badge className={c.credentialsSet?.[p] ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-slate-200 bg-slate-50 text-slate-600"} data-testid={`cred-${p}`}>
                      {c.credentialsSet?.[p] ? t("isSet") : t("notSet")}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
