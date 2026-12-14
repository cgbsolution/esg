"use client";

// "Send questionnaire" dialog. The backend returns the portal link exactly once
// (only a SHA-256 fingerprint is stored), so the dialog keeps it on screen with
// a copy button until the user closes it.

import { useState } from "react";
import { Check, Copy, Link2, Send } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Spinner } from "@/components/esg/ui";
import { esgApi, EsgApiError } from "@/lib/esg/api";
import { fmtDate } from "@/lib/esg/format";

export type SentQuestionnaire = {
  id: string; partnerId: string; partnerName: string; status: string; tokenPrefix: string; dueDate: string; expiresAt: string;
  token: string; portalPath: string; revokedQuestionnaireIds: string[]; notice: string;
};

function isoIn(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function SendQuestionnaireDialog({ partner, open, onOpenChange, onSent }: {
  partner: { id: string; name: string; questionnaireStatus?: string } | null;
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onSent?: (q: SentQuestionnaire) => void;
}) {
  const [due, setDue] = useState(isoIn(30));
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [sent, setSent] = useState<SentQuestionnaire | null>(null);
  const [copied, setCopied] = useState(false);

  const close = (o: boolean) => {
    if (!o) {
      setSent(null);
      setErr(null);
      setNote("");
      setCopied(false);
      setDue(isoIn(30));
    }
    onOpenChange(o);
  };

  const send = async () => {
    if (!partner) return;
    setBusy(true);
    setErr(null);
    try {
      const q = await esgApi<SentQuestionnaire>(`/value-chain/partners/${partner.id}/questionnaire`, {
        method: "POST", json: { dueDate: due || null, note: note || null },
      });
      setSent(q);
      onSent?.(q);
    } catch (e) {
      setErr(e instanceof EsgApiError ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const link = sent ? `${typeof window !== "undefined" ? window.location.origin : ""}${sent.portalPath}` : "";
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="max-w-xl" data-testid="send-questionnaire-dialog">
        <DialogHeader>
          <DialogTitle>Send ESG questionnaire</DialogTitle>
          <DialogDescription>
            {partner?.name} receives the BRSR Core-lite + apparel chemistry questionnaire through a private link. No account is needed.
          </DialogDescription>
        </DialogHeader>

        {!sent ? (
          <div className="space-y-4">
            {(partner?.questionnaireStatus === "SENT") && (
              <Alert variant="warning">
                <AlertDescription>An unanswered link is already out for this partner. Sending a new one revokes it.</AlertDescription>
              </Alert>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="vc-due">Response due by</Label>
              <Input id="vc-due" type="date" value={due} onChange={(e) => setDue(e.target.value)} data-testid="questionnaire-due" />
              <p className="text-xs text-slate-500">{due ? `Due ${fmtDate(due)}` : "Defaults to 30 days from today."}</p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="vc-note">Internal note (optional)</Label>
              <Textarea id="vc-note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Requested by the sourcing head for the FY review" />
            </div>
            {err && <Alert variant="destructive"><AlertDescription>{err}</AlertDescription></Alert>}
          </div>
        ) : (
          <div className="space-y-3" data-testid="questionnaire-sent">
            <Alert variant="success" size="lg">
              <Link2 />
              <div>
                <AlertTitle>Questionnaire link created — shown once</AlertTitle>
                <AlertDescription className="mt-1">{sent.notice} Due {fmtDate(sent.dueDate)}; the link expires {fmtDate(sent.expiresAt)}.</AlertDescription>
              </div>
            </Alert>
            <div className="flex gap-2">
              <Input readOnly value={link} aria-label="Supplier portal link" data-testid="questionnaire-link" className="font-mono text-xs" onFocus={(e) => e.currentTarget.select()} />
              <Button variant="outline" onClick={copy} aria-label="Copy link">{copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}</Button>
            </div>
            {sent.revokedQuestionnaireIds.length > 0 && <p className="text-xs text-amber-800">The previous unanswered link was revoked.</p>}
            <p className="text-xs text-slate-500">Reference prefix {sent.tokenPrefix}… is what appears in the audit log.</p>
          </div>
        )}

        <DialogFooter className="gap-2">
          {!sent ? (
            <>
              <Button variant="outline" onClick={() => close(false)}>Cancel</Button>
              <Button onClick={send} disabled={busy} data-testid="questionnaire-send">
                {busy ? <Spinner /> : <Send className="h-4 w-4" />} Create link
              </Button>
            </>
          ) : (
            <Button onClick={() => close(false)} data-testid="questionnaire-done">Done</Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
