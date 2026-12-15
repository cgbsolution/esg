"use client";

// Mapping templates (WS2B): how each source's columns become measures, sites and months.

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Plus } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectItem } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { RequirePerm, useEsgMe } from "@/components/esg/esg-provider";
import { DataState, EmptyState, Spinner } from "@/components/esg/ui";
import { ActionError, useAction } from "@/components/esg/core";
import { ConnBadge, useConnMessages, type CT, type TemplateOut } from "@/components/esg/connectors";
import { esgApi, useEsg } from "@/lib/esg/api";

type Lib = { key: string; name: string; family: string; kind: string; description: string; columns: string[] };

export default function TemplatesPage() {
  return (
    <RequirePerm perm="ESG.IMPORT">
      <Templates />
    </RequirePerm>
  );
}

function Templates() {
  const t = useConnMessages();
  const { has } = useEsgMe();
  const st = useEsg<{ items: TemplateOut[] }>("/connectors/templates");
  const [open, setOpen] = useState(false);
  return (
    <div className="space-y-5">
      <PageHeader title={t("templates")} description={t("templatesDesc")}
        breadcrumbs={[{ label: t("title"), href: "/connectors" }, { label: t("templates") }]}
        action={has("ESG.ADMIN") && <Button onClick={() => setOpen(true)} data-testid="new-template"><Plus className="h-4 w-4" /> {t("newTemplate")}</Button>} />
      <DataState state={st}>
        {(d) => !d.items.length ? <EmptyState title={t("noTemplates")} /> : (
          <Card>
            <CardContent className="overflow-x-auto pt-5">
              <Table data-testid="template-list">
                <TableHeader><TableRow>
                  <TableHead>{t("name")}</TableHead><TableHead>{t("family")}</TableHead><TableHead>{t("published")}</TableHead><TableHead>{t("usedBy")}</TableHead>
                </TableRow></TableHeader>
                <TableBody>
                  {d.items.map((x) => {
                    const latest = x.versions[0];
                    return (
                      <TableRow key={x.id} data-testid={`template-${x.libraryKey ?? x.id}`}>
                        <TableCell>
                          <Link href={`/connectors/templates/${x.id}`} className="font-medium text-primary-700 hover:underline">{x.name}</Link>
                          {x.description && <span className="block max-w-xl text-xs text-slate-500">{x.description}</span>}
                        </TableCell>
                        <TableCell className="text-sm">{x.family}</TableCell>
                        <TableCell>
                          {x.publishedVersion ? <span className="text-sm">v{x.publishedVersion}</span> : <span className="text-sm text-slate-500">{t("notPublished")}</span>}
                          {latest && latest.status === "DRAFT" && <span className="ml-2"><ConnBadge code="DRAFT" t={t} /> <span className="text-xs text-slate-500">v{latest.version}</span></span>}
                        </TableCell>
                        <TableCell className="text-sm">{x.usedBy.length ? x.usedBy.join(", ") : "—"}</TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        )}
      </DataState>
      {open && <NewTemplate t={t} onClose={() => setOpen(false)} />}
    </div>
  );
}

function NewTemplate({ t, onClose }: { t: CT; onClose: () => void }) {
  const router = useRouter();
  const lib = useEsg<{ items: Lib[] }>("/connectors/library");
  const [key, setKey] = useState("");
  const [name, setName] = useState("");
  const [family, setFamily] = useState("CUSTOM");
  const [description, setDescription] = useState("");
  const act = useAction();
  const chosen = lib.data?.items.find((l) => l.key === key);

  async function create() {
    const out = await act.run("create", () => esgApi<TemplateOut>("/connectors/templates", {
      method: "POST", json: { name, libraryKey: key || null, family: chosen?.family ?? family, description: description || null },
    }));
    if (out) router.push(`/connectors/templates/${out.id}`);
  }

  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-lg" data-testid="new-template-dialog">
        <DialogHeader><DialogTitle>{t("newTemplate")}</DialogTitle><DialogDescription>{t("templatesDesc")}</DialogDescription></DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5"><Label htmlFor="nt-from">{t("from")}</Label>
            <Select id="nt-from" value={key} onValueChange={(v) => { setKey(v); const l = lib.data?.items.find((x) => x.key === v); if (l && !name) setName(l.name); }}>
              <SelectItem value="">{t("custom")}</SelectItem>
              {(lib.data?.items ?? []).map((l) => <SelectItem key={l.key} value={l.key}>{l.name}</SelectItem>)}
            </Select>
            {chosen && <p className="text-xs text-slate-600">{chosen.description} <span className="font-mono">{chosen.columns.join(", ")}</span></p>}
          </div>
          <div className="space-y-1.5"><Label htmlFor="nt-name">{t("name")}</Label><Input id="nt-name" value={name} onChange={(e) => setName(e.target.value)} /></div>
          {!key && (
            <>
              <div className="space-y-1.5"><Label htmlFor="nt-family">{t("family")}</Label>
                <Select id="nt-family" value={family} onValueChange={setFamily}>{["ERP", "HRMS", "METER", "CUSTOM"].map((f) => <SelectItem key={f} value={f}>{f}</SelectItem>)}</Select></div>
              <div className="space-y-1.5"><Label htmlFor="nt-desc">{t("description")}</Label><Textarea id="nt-desc" rows={2} value={description} onChange={(e) => setDescription(e.target.value)} /></div>
            </>
          )}
          <ActionError error={act.error} />
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>{t("cancel")}</Button>
          <Button onClick={create} disabled={name.trim().length < 3 || !!act.busy} data-testid="create-template">{act.busy ? <Spinner /> : <Plus className="h-4 w-4" />} {t("create")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
