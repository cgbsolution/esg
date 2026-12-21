"use client";

// Bills (WS2A): drop or photograph bills, or email them in. Each is read into
// draft entries; the list shows reading as it happens and links to the page
// where the contributor checks what was read and confirms.

import Link from "next/link";
import { useCallback, useRef, useState, type DragEvent } from "react";
import { AlertTriangle, Camera, CheckCircle2, Copy, FileText, Loader2, Mail, Upload } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectItem } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { RequirePerm, useEsgMe } from "@/components/esg/esg-provider";
import { LoadingState } from "@/components/esg/ui";
import { LangSwitch, TError } from "@/components/esg/core";
import { docStatus, stateKey, useBillMessages } from "@/components/esg/bills";
import { EsgApiError, esgUpload, useEsg, usePoll } from "@/lib/esg/api";
import { groupIn } from "@/lib/esg/format";
import { useEsgI18n } from "@/lib/esg/i18n";
import { fmtSize, preparePhoto, type PreparedPhoto } from "@/lib/esg/photo";
import { cn } from "@/lib/utils";

type DocBrief = {
  id: string; name: string; status: string; busy: boolean; error: string | null; errorCode: string | null; channel: string; createdAt: string | null;
  uploadedBy: string | null; docType: string | null; docTypeLabel: string | null; issuer: string | null; site: { id: string; code: string; name: string } | null;
  pageCount: number | null; months: { metricCode: string; month: string; state: string }[];
};
type Config = {
  pageCap: number; pagesUsed: number; capReached: boolean; capMessage: string | null; inboundAddress: string; emailReady: boolean; maxMb: number;
  aiEnabled: boolean; sites: { id: string; code: string; name: string }[]; homeSite: string | null;
  /** "mock" is the Test reader (not for production): PDFs with a text layer only, so no photo is offered. */
  provider?: string | null;
};
type Upload = { key: string; name: string; state: "uploading" | "done" | "duplicate" | "error"; message?: string; href?: string | null; docId?: string };

export default function IntakePage() {
  return (
    <RequirePerm perm={["ESG.ENTER", "ESG.CHECK"]}>
      <Intake />
    </RequirePerm>
  );
}

function Intake() {
  const { me, has } = useEsgMe();
  const i18n = useEsgI18n(me.defaultLocale);
  const t = useBillMessages(me.defaultLocale);
  const cfg = useEsg<Config>("/intake/config");
  const [scope, setScope] = useState<"mine" | "all">("mine");
  const list = useEsg<{ items: DocBrief[] }>(`/intake/documents?scope=${scope}`);
  const canUpload = has("ESG.ENTER");

  // reading happens after the upload returns: look again until nothing is being read
  const busy = list.data?.items.some((d) => d.busy) ?? false;
  usePoll(list, busy, 2000);

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <PageHeader title={t("title")} description={t("desc")} action={<LangSwitch i18n={i18n} />} />
      {cfg.error ? (
        <TError error={cfg.error} onRetry={cfg.reload} i18n={i18n} />
      ) : !cfg.data ? (
        <LoadingState rows={3} label={i18n.t("loading")} />
      ) : (
        <div className="grid gap-5 lg:grid-cols-3">
          {canUpload && <UploadCard cfg={cfg.data} t={t} docs={list.data?.items ?? []} onUploaded={() => { list.reload(); cfg.reload(); }} />}
          <div className={cn("space-y-5", canUpload ? "" : "lg:col-span-3")}>
            <UsageCard cfg={cfg.data} t={t} />
            {/* An address that nothing listens to yet is shown only to the person who can set it up. */}
            {(cfg.data.emailReady || has("ESG.ADMIN")) && <EmailCard cfg={cfg.data} t={t} />}
          </div>
        </div>
      )}
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 pb-3">
          <CardTitle className="text-base">{scope === "mine" ? t("mine") : t("allSites")}</CardTitle>
          {(has("ESG.CHECK") || has("ESG.ADMIN")) && (
            <div className="flex gap-1.5" role="group">
              <Button size="sm" variant={scope === "mine" ? "default" : "outline"} onClick={() => setScope("mine")} data-testid="scope-mine">{t("mine")}</Button>
              <Button size="sm" variant={scope === "all" ? "default" : "outline"} onClick={() => setScope("all")} data-testid="scope-all">{t("allSites")}</Button>
            </div>
          )}
        </CardHeader>
        <CardContent>
          {list.error ? (
            <TError error={list.error} onRetry={list.reload} i18n={i18n} />
          ) : !list.data ? (
            <LoadingState rows={4} label={i18n.t("loading")} />
          ) : list.data.items.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-500" data-testid="intake-empty">{t("none")}</p>
          ) : (
            <div className="overflow-x-auto">
              <Table data-testid="intake-list">
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("colDoc")}</TableHead>
                    <TableHead className="hidden md:table-cell">{t("colType")}</TableHead>
                    <TableHead className="hidden md:table-cell">{t("colSite")}</TableHead>
                    <TableHead>{t("colStatus")}</TableHead>
                    <TableHead className="hidden md:table-cell">{t("colMonths")}</TableHead>
                    <TableHead className="hidden md:table-cell">{t("colUploaded")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {list.data.items.map((d) => {
                    const st = docStatus(d);
                    return (
                      <TableRow key={d.id} data-testid={`intake-row-${d.id}`} data-status={d.status}>
                        <TableCell className="max-w-[260px]">
                          <Link href={`/intake/${d.id}`} className="flex items-center gap-2 font-medium text-river-700 underline-offset-4 hover:underline">
                            <FileText className="h-4 w-4 shrink-0" /> <span className="truncate">{d.name}</span>
                          </Link>
                          {d.channel === "EMAIL" && <span className="ml-6 text-xs text-slate-500">{t("byEmail")}</span>}
                          {/* On a phone the other columns fold in here. */}
                          <div className="ml-6 mt-1 space-y-1 md:hidden">
                            <p className="text-xs text-slate-600">{[d.docTypeLabel, d.site?.code, i18n.dateLabel(d.createdAt)].filter(Boolean).join(" · ")}</p>
                            <MonthChips d={d} t={t} monthLabel={i18n.monthLabel} />
                          </div>
                        </TableCell>
                        <TableCell className="hidden text-sm text-slate-700 md:table-cell">{d.docTypeLabel ?? "—"}{d.issuer ? <span className="block text-xs text-slate-500">{d.issuer}</span> : null}</TableCell>
                        <TableCell className="hidden text-sm md:table-cell">{d.site?.code ?? "—"}</TableCell>
                        <TableCell>
                          <Badge className={cn("gap-1", st.tone)} data-testid="intake-status">
                            <st.icon className={cn("h-3.5 w-3.5", d.busy && "animate-spin")} /> {t(st.key)}
                          </Badge>
                        </TableCell>
                        <TableCell className="hidden md:table-cell"><MonthChips d={d} t={t} monthLabel={i18n.monthLabel} /></TableCell>
                        <TableCell className="hidden whitespace-nowrap text-sm text-slate-600 md:table-cell">{i18n.dateLabel(d.createdAt)}</TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function MonthChips({ d, t, monthLabel }: { d: DocBrief; t: ReturnType<typeof useBillMessages>; monthLabel: (iso: string) => string }) {
  if (!d.months.length) return null;
  return (
    <div className="flex flex-wrap gap-1">
      {d.months.map((m) => (
        <span key={`${m.metricCode}${m.month}`} className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-xs text-slate-700">
          {monthLabel(m.month)} · {t(stateKey(m.state))}
        </span>
      ))}
    </div>
  );
}

function UploadCard({ cfg, t, docs, onUploaded }: { cfg: Config; t: ReturnType<typeof useBillMessages>; docs: DocBrief[]; onUploaded: () => void }) {
  const [site, setSite] = useState<string>(cfg.homeSite ?? "");
  const [uploads, setUploads] = useState<Upload[]>([]);
  const [over, setOver] = useState(false);
  const [photo, setPhoto] = useState<PreparedPhoto | null>(null);
  const [useWhole, setUseWhole] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const camRef = useRef<HTMLInputElement>(null);
  const blocked = cfg.capReached || !cfg.aiEnabled;
  const pdfOnly = (cfg.provider ?? "mock") === "mock";

  const send = useCallback(async (files: File[], channel: "WEB" | "CAMERA") => {
    for (const file of files) {
      const key = `${Date.now()}-${file.name}-${Math.random()}`;
      setUploads((u) => [{ key, name: file.name, state: "uploading" as const }, ...u].slice(0, 8));
      const set = (p: Partial<Upload>) => setUploads((u) => u.map((x) => (x.key === key ? { ...x, ...p } : x)));
      try {
        const r = await esgUpload<{ id: string }>("/intake/documents", file, { channel, ...(site ? { plantId: site } : {}) });
        set({ state: "done", docId: r.id, href: `/intake/${r.id}` });
      } catch (e) {
        const err = e as EsgApiError;
        const det = err.detail as { code?: string; existing?: { href?: string | null } } | undefined;
        if (err.status === 409 && det?.code === "DUPLICATE_FILE") set({ state: "duplicate", href: det.existing?.href ?? null });
        else set({ state: "error", message: err.message });
      }
      onUploaded();
    }
  }, [site, onUploaded]);

  function onDrop(e: DragEvent) {
    e.preventDefault();
    setOver(false);
    if (blocked) return;
    send(Array.from(e.dataTransfer.files), "WEB");
  }

  async function onPhoto(file: File | undefined) {
    if (camRef.current) camRef.current.value = "";
    if (!file) return;
    try {
      setUseWhole(false);
      setPhoto(await preparePhoto(file));
    } catch {
      send([file], "CAMERA"); // the browser could not prepare it: send it as taken
    }
  }

  function closePhoto() {
    if (photo) {
      URL.revokeObjectURL(photo.preview);
      URL.revokeObjectURL(photo.wholePreview);
    }
    setPhoto(null);
  }

  return (
    <Card className="lg:col-span-2">
      <CardContent className="space-y-4 pt-6">
        <div className="max-w-sm space-y-1.5">
          <Label htmlFor="intake-site">{t("site")}</Label>
          <Select id="intake-site" value={site} onValueChange={setSite} data-testid="intake-site">
            <SelectItem value="">{t("siteAuto")}</SelectItem>
            {cfg.sites.map((s) => (
              <SelectItem key={s.id} value={s.id}>{s.code} · {s.name}</SelectItem>
            ))}
          </Select>
        </div>
        <div onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={onDrop}
          className={cn("flex flex-col items-center gap-3 rounded-lg border-2 border-dashed px-4 py-8 text-center",
            over ? "border-primary-600 bg-primary-50" : "border-slate-300 bg-slate-50", blocked && "opacity-60")}
          data-testid="intake-drop">
          <Upload className="h-7 w-7 text-slate-500" aria-hidden />
          <div>
            <p className="font-semibold text-slate-800">{t("drop")}</p>
            <p className="text-sm text-slate-600">{t(pdfOnly ? "dropHintPdf" : "dropHint", { mb: cfg.maxMb })}</p>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button onClick={() => fileRef.current?.click()} disabled={blocked} data-testid="intake-choose"><Upload className="h-4 w-4" /> {t("choose")}</Button>
            {!pdfOnly && <Button variant="outline" onClick={() => camRef.current?.click()} disabled={blocked} data-testid="intake-camera"><Camera className="h-4 w-4" /> {t("camera")}</Button>}
          </div>
          <input ref={fileRef} type="file" multiple accept={pdfOnly ? "application/pdf" : "application/pdf,image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif"} className="hidden" data-testid="intake-file"
            aria-label={t("choose")} onChange={(e) => { const f = Array.from(e.target.files ?? []); e.target.value = ""; send(f, "WEB"); }} />
          <input ref={camRef} type="file" accept="image/*" capture="environment" className="hidden" aria-label={t("camera")} data-testid="intake-camera-input"
            onChange={(e) => onPhoto(e.target.files?.[0])} />
        </div>
        {!cfg.aiEnabled && <p className="text-sm text-amber-900">{t("aiOff")}</p>}
        {uploads.length > 0 && (
          <ul className="space-y-1.5" aria-live="polite" data-testid="intake-uploads">
            {uploads.map((u) => {
              // what the list below says about the same file, so the two never disagree
              const doc = u.state === "done" ? docs.find((d) => d.id === u.docId) : undefined;
              const read = !!doc && !doc.busy;
              return (
              <li key={u.key} data-state={u.state} data-read={read}
                className={cn("flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2 text-sm",
                  u.state === "error" ? "border-rose-200 bg-rose-50" : u.state === "duplicate" ? "border-amber-300 bg-amber-50" : "bg-white")}>
                <span className="flex min-w-0 items-center gap-2">
                  {u.state === "uploading" ? <Loader2 className="h-4 w-4 shrink-0 animate-spin" /> : u.state === "done" ? <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
                    : <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700" />}
                  <span className="min-w-0">
                    {u.state === "uploading" ? t("uploading", { name: u.name }) : u.state === "done" ? t(read && doc.status !== "FAILED" ? "uploadedRead" : "uploaded", { name: u.name })
                      : u.state === "duplicate" ? t("duplicate", { name: u.name }) : t("failedUpload", { name: u.name, reason: u.message ?? "" })}
                  </span>
                </span>
                {u.href && (u.state === "duplicate" || u.state === "done") && (
                  <Link href={u.href} className="font-medium text-river-700 underline underline-offset-4">{u.state === "duplicate" ? t("openEarlier") : t(read ? docStatus(doc).key : "stReading")}</Link>
                )}
              </li>
              );
            })}
          </ul>
        )}
      </CardContent>
      <Dialog open={!!photo} onOpenChange={(o) => !o && closePhoto()}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{t("photoReady")}</DialogTitle>
            {photo && (
              <DialogDescription>
                {photo.cropped && !useWhole ? t("photoCropped", { before: fmtSize(photo.before), after: fmtSize(photo.cropped.size) })
                  : t("photoSmaller", { before: fmtSize(photo.before), after: fmtSize(photo.whole.size) })}
              </DialogDescription>
            )}
          </DialogHeader>
          {photo && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={photo.cropped && !useWhole ? photo.preview : photo.wholePreview} alt="" className="max-h-[50vh] w-full rounded border object-contain" />
          )}
          <DialogFooter className="gap-2 sm:justify-between">
            {photo?.cropped ? (
              <Button variant="ghost" onClick={() => setUseWhole((w) => !w)}>{useWhole ? t("useCropped") : t("useWhole")}</Button>
            ) : <span />}
            <div className="flex gap-2">
              <Button variant="outline" onClick={closePhoto}>{t("cancel")}</Button>
              <Button data-testid="photo-upload" onClick={() => { const p = photo; closePhoto(); if (p) send([p.cropped && !useWhole ? p.cropped : p.whole], "CAMERA"); }}>
                <Upload className="h-4 w-4" /> {t("upload")}
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}

function UsageCard({ cfg, t }: { cfg: Config; t: ReturnType<typeof useBillMessages> }) {
  const pct = cfg.pageCap ? Math.min(100, (cfg.pagesUsed / cfg.pageCap) * 100) : 0;
  return cfg.capReached ? (
    <Alert variant="warning" data-testid="page-cap">
      <AlertTriangle />
      <div>
        <AlertTitle>{t("capTitle")}</AlertTitle>
        <AlertDescription>{cfg.capMessage}</AlertDescription>
      </div>
    </Alert>
  ) : (
    <Card>
      <CardContent className="space-y-2 pt-5">
        <p className="text-sm text-slate-700" data-testid="pages-used">{t("pagesUsed", { used: groupIn(cfg.pagesUsed), cap: groupIn(cfg.pageCap) })}</p>
        <div className="h-2 overflow-hidden rounded-full bg-slate-200" aria-hidden>
          <div className="h-full rounded-full bg-primary-600" style={{ width: `${pct}%` }} />
        </div>
      </CardContent>
    </Card>
  );
}

function EmailCard({ cfg, t }: { cfg: Config; t: ReturnType<typeof useBillMessages> }) {
  const [copied, setCopied] = useState(false);
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base"><Mail className="h-4 w-4" /> {t("email")}</CardTitle>
        <CardDescription>{t("emailDesc")}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-2">
        <div className="flex items-center gap-2">
          <code className="min-w-0 flex-1 truncate rounded border bg-slate-50 px-2 py-1.5 text-sm" data-testid="inbound-address">{cfg.inboundAddress}</code>
          <Button size="sm" variant="outline" onClick={() => navigator.clipboard?.writeText(cfg.inboundAddress).then(() => { setCopied(true); window.setTimeout(() => setCopied(false), 1500); })}>
            <Copy className="h-3.5 w-3.5" /> {copied ? t("copied") : t("copy")}
          </Button>
        </div>
        {!cfg.emailReady && <p className="text-xs text-slate-500">{t("emailOff")}</p>}
      </CardContent>
    </Card>
  );
}
