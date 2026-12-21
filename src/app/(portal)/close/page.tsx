"use client";

// F3 — close-readiness board: per-site completeness and open data-quality
// issues for one month, "Move to review" and "Lock period". The list of what must be done
// first is the one the server locks on; the Sustainability Lead may lock with something open, giving the reason.

import Link from "next/link";
import { useState } from "react";
import { ArrowRightCircle, CheckCircle2, CircleAlert, Lock, PlayCircle, ShieldAlert } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { RequirePerm, useEsgMe } from "@/components/esg/esg-provider";
import { DataState, Spinner, StatusBadge } from "@/components/esg/ui";
import { defineCompleteMessages, defineMessages, useMessages } from "@/lib/esg/messages";

type GateKey = "NO_ENTRIES" | "DATA_QUALITY" | "FLAGGED" | "EVIDENCE" | "NOT_SENT" | "NOT_APPROVED" | "FEED";
const GATE_M = defineCompleteMessages({
  en: { title: "Before {month} can be locked", ready: "Nothing is open. This month can be locked.", todo: "{n} of {m} checks still have something open.", open: "Open", which: "Show which",
        more: "and {n} more", elsewhere: "{n} at sites you do not cover", refused: "Lock refused",
        g_NO_ENTRIES: "The month has entries to collect", g_DATA_QUALITY: "Blocking data-quality issues", g_FLAGGED: "Flagged values, waiting or returned", g_EVIDENCE: "Values without the bill they need",
        g_NOT_SENT: "Entries not sent, or returned", g_NOT_APPROVED: "Entries sent but not approved", g_FEED: "Figures expected from another system that have not come",
        override: "Lock with something open", overrideAsk: "Lock {month} with something still open?", overrideDesc: "The month closes as it is. Entries that are not approved are not counted, and later changes need a restatement. Your name, the reason and what was open go into the audit trail and are printed on the BRSR.",
        reason: "Why the month is locked now", reasonHint: "At least 20 characters.", cancel: "Cancel", overrideGo: "Lock the month",
        overrideTitle: "This month was locked with something still open", overrideNote: "Open at the time: {said}. Allowed by {by} on {at}. Reason: {reason}" },
  hi: { title: "{month} को लॉक करने से पहले", ready: "कुछ भी बाकी नहीं है। यह महीना लॉक किया जा सकता है।", todo: "{m} में से {n} जाँच में अभी कुछ बाकी है।", open: "खोलें", which: "कौन से, दिखाएँ",
        more: "और {n}", elsewhere: "{n} ऐसी साइटों पर जो आपके दायरे में नहीं हैं", refused: "लॉक नहीं हुआ",
        g_NO_ENTRIES: "महीने में भरने योग्य प्रविष्टियाँ हैं", g_DATA_QUALITY: "लॉक रोकने वाली डेटा गुणवत्ता समस्याएँ", g_FLAGGED: "चेतावनी वाले मान, प्रतीक्षा में या लौटाए गए", g_EVIDENCE: "ज़रूरी बिल के बिना मान",
        g_NOT_SENT: "नहीं भेजी गई या लौटाई गई प्रविष्टियाँ", g_NOT_APPROVED: "भेजी गई पर मंज़ूर नहीं हुई प्रविष्टियाँ", g_FEED: "दूसरे सिस्टम से अपेक्षित आँकड़े जो नहीं आए",
        override: "कुछ बाकी रहते लॉक करें", overrideAsk: "कुछ बाकी रहते {month} को लॉक करें?", overrideDesc: "महीना जैसा है वैसा बंद होगा। जो प्रविष्टियाँ मंज़ूर नहीं हैं वे गिनी नहीं जाएँगी, और बाद के बदलाव के लिए पुनर्कथन चाहिए। आपका नाम, कारण और जो बाकी था, ऑडिट ट्रेल में दर्ज होगा और BRSR पर छपेगा।",
        reason: "महीना अभी क्यों लॉक किया जा रहा है", reasonHint: "कम से कम 20 अक्षर।", cancel: "रद्द करें", overrideGo: "महीना लॉक करें",
        overrideTitle: "यह महीना कुछ बाकी रहते लॉक किया गया", overrideNote: "उस समय बाकी: {said}। {by} ने {at} को अनुमति दी। कारण: {reason}" },
  kn: { title: "{month} ಲಾಕ್ ಮಾಡುವ ಮೊದಲು", ready: "ಯಾವುದೂ ಬಾಕಿ ಇಲ್ಲ. ಈ ತಿಂಗಳನ್ನು ಲಾಕ್ ಮಾಡಬಹುದು.", todo: "{m} ಪರಿಶೀಲನೆಗಳಲ್ಲಿ {n} ರಲ್ಲಿ ಇನ್ನೂ ಬಾಕಿ ಇದೆ.", open: "ತೆರೆಯಿರಿ", which: "ಯಾವುವು ಎಂದು ತೋರಿಸಿ",
        more: "ಮತ್ತು ಇನ್ನೂ {n}", elsewhere: "ನಿಮ್ಮ ವ್ಯಾಪ್ತಿಯಲ್ಲಿಲ್ಲದ ಘಟಕಗಳಲ್ಲಿ {n}", refused: "ಲಾಕ್ ಆಗಲಿಲ್ಲ",
        g_NO_ENTRIES: "ತಿಂಗಳಲ್ಲಿ ಸಂಗ್ರಹಿಸಬೇಕಾದ ನಮೂದುಗಳಿವೆ", g_DATA_QUALITY: "ಲಾಕ್ ತಡೆಯುವ ದತ್ತಾಂಶ ಗುಣಮಟ್ಟದ ಸಮಸ್ಯೆಗಳು", g_FLAGGED: "ಎಚ್ಚರಿಕೆ ಇರುವ ಮೌಲ್ಯಗಳು, ಕಾಯುತ್ತಿರುವ ಅಥವಾ ಹಿಂತಿರುಗಿಸಿದ", g_EVIDENCE: "ಅಗತ್ಯ ಬಿಲ್ ಇಲ್ಲದ ಮೌಲ್ಯಗಳು",
        g_NOT_SENT: "ಕಳುಹಿಸದ ಅಥವಾ ಹಿಂತಿರುಗಿಸಿದ ನಮೂದುಗಳು", g_NOT_APPROVED: "ಕಳುಹಿಸಿದರೂ ಅನುಮೋದನೆಯಾಗದ ನಮೂದುಗಳು", g_FEED: "ಬೇರೆ ವ್ಯವಸ್ಥೆಯಿಂದ ಬರಬೇಕಾದ, ಇನ್ನೂ ಬಾರದ ಅಂಕಿಗಳು",
        override: "ಬಾಕಿ ಇದ್ದರೂ ಲಾಕ್ ಮಾಡಿ", overrideAsk: "ಬಾಕಿ ಇರುವಾಗಲೇ {month} ಲಾಕ್ ಮಾಡಬೇಕೆ?", overrideDesc: "ತಿಂಗಳು ಇರುವಂತೆಯೇ ಮುಚ್ಚುತ್ತದೆ. ಅನುಮೋದನೆಯಾಗದ ನಮೂದುಗಳನ್ನು ಎಣಿಸುವುದಿಲ್ಲ, ನಂತರದ ಬದಲಾವಣೆಗೆ ಮರುಹೇಳಿಕೆ ಬೇಕು. ನಿಮ್ಮ ಹೆಸರು, ಕಾರಣ ಮತ್ತು ಬಾಕಿ ಇದ್ದದ್ದು ಬದಲಾವಣೆಗಳ ದಾಖಲೆಯಲ್ಲಿ ಸೇರುತ್ತದೆ ಮತ್ತು BRSR ನಲ್ಲಿ ಮುದ್ರಿಸಲಾಗುತ್ತದೆ.",
        reason: "ತಿಂಗಳನ್ನು ಈಗ ಏಕೆ ಲಾಕ್ ಮಾಡಲಾಗುತ್ತಿದೆ", reasonHint: "ಕನಿಷ್ಠ 20 ಅಕ್ಷರಗಳು.", cancel: "ರದ್ದುಮಾಡಿ", overrideGo: "ತಿಂಗಳನ್ನು ಲಾಕ್ ಮಾಡಿ",
        overrideTitle: "ಈ ತಿಂಗಳನ್ನು ಬಾಕಿ ಇರುವಾಗಲೇ ಲಾಕ್ ಮಾಡಲಾಗಿದೆ", overrideNote: "ಆಗ ಬಾಕಿ ಇದ್ದದ್ದು: {said}. {by} ಅವರು {at} ರಂದು ಅನುಮತಿಸಿದರು. ಕಾರಣ: {reason}" },
  ta: { title: "{month} பூட்டுவதற்கு முன்", ready: "எதுவும் நிலுவையில் இல்லை. இந்த மாதத்தைப் பூட்டலாம்.", todo: "{m} சரிபார்ப்புகளில் {n} இல் இன்னும் நிலுவை உள்ளது.", open: "திற", which: "எவை எனக் காட்டு",
        more: "மேலும் {n}", elsewhere: "உங்கள் பொறுப்பில் இல்லாத தளங்களில் {n}", refused: "பூட்ட முடியவில்லை",
        g_NO_ENTRIES: "இந்த மாதத்தில் சேகரிக்க வேண்டிய பதிவுகள் உள்ளன", g_DATA_QUALITY: "பூட்டுவதைத் தடுக்கும் தரவுத் தரச் சிக்கல்கள்", g_FLAGGED: "எச்சரிக்கை உள்ள மதிப்புகள், காத்திருப்பவை அல்லது திருப்பப்பட்டவை", g_EVIDENCE: "தேவையான பில் இல்லாத மதிப்புகள்",
        g_NOT_SENT: "அனுப்பப்படாத அல்லது திருப்பப்பட்ட பதிவுகள்", g_NOT_APPROVED: "அனுப்பப்பட்டும் ஒப்புதல் பெறாத பதிவுகள்", g_FEED: "வேறு அமைப்பிலிருந்து வர வேண்டிய, இன்னும் வராத எண்கள்",
        override: "நிலுவையுடன் பூட்டு", overrideAsk: "நிலுவை உள்ள நிலையில் {month} பூட்டவா?", overrideDesc: "மாதம் இருக்கும் நிலையிலேயே மூடப்படும். ஒப்புதல் பெறாத பதிவுகள் கணக்கில் சேராது, பின்னர் மாற்ற மறுவெளியீடு தேவை. உங்கள் பெயர், காரணம், நிலுவையில் இருந்தவை மாற்றங்களின் பதிவில் சேர்ந்து BRSR-இல் அச்சிடப்படும்.",
        reason: "மாதம் இப்போது ஏன் பூட்டப்படுகிறது", reasonHint: "குறைந்தது 20 எழுத்துகள்.", cancel: "ரத்து செய்", overrideGo: "மாதத்தைப் பூட்டு",
        overrideTitle: "இந்த மாதம் நிலுவை உள்ள நிலையில் பூட்டப்பட்டது", overrideNote: "அப்போது நிலுவை: {said}. {by} {at} அன்று அனுமதித்தார். காரணம்: {reason}" },
});
const CLOSE_M = defineMessages({
  en: { dqBlockers: "{n} in data quality", flagged: "{n} flagged values (waiting or returned)", flaggedOne: "1 flagged value (waiting or returned)",
        siteFlagged: "{n} flagged", clean: "Clean",
        noBill: "{n} values without their bill", noBillOne: "1 value without its bill", siteNoBill: "{n} bills missing", siteNoBillOne: "1 bill missing",
        waiting: "Waiting for {n}", missingFeed: "{what} not received",
        warnNote: "Warnings do not block the lock. Missing bills, returned values and flagged values do." },
  hi: { dqBlockers: "डेटा गुणवत्ता में {n}", flagged: "{n} चेतावनी वाले मान (प्रतीक्षा में या लौटाए गए)", flaggedOne: "1 चेतावनी वाला मान (प्रतीक्षा में या लौटाया गया)",
        siteFlagged: "{n} चेतावनी", clean: "ठीक",
        noBill: "{n} मान बिना बिल के", noBillOne: "1 मान बिना बिल के", siteNoBill: "{n} बिल नहीं", siteNoBillOne: "1 बिल नहीं", waiting: "{n} बाकी", missingFeed: "{what} नहीं मिला",
        warnNote: "चेतावनियाँ लॉक नहीं रोकतीं। बिना बिल के, लौटाए गए और चेतावनी वाले मान रोकते हैं।" },
});
import { useAction } from "@/components/esg/core";
import { EsgApiError, esgApi, useEsg } from "@/lib/esg/api";
import { usePeriod } from "@/lib/esg/period";
import { count, fmtDateTime } from "@/lib/esg/format";
import { cn } from "@/lib/utils";

type Gate = { key: GateKey; count: number; href: string; elsewhere: number; items: { id: string; kind: string; siteCode: string | null; what: string; href: string }[] };
type Period = { id: string; month: string; label: string; fy: string; status: string; version: number; lockedAt: string | null; lockedBy: string | null; openBlockers: number };
type SiteRow = { plantId: string; siteCode: string; siteName: string; siteType: string; tasks: number; approved: number; submitted: number; returned: number; open: number; completenessPct: number; blockers: number; anomalyBlocks?: number; evidenceMissing?: number; missingFeeds?: string[]; warnings: number; info: number; state?: string };
type Readiness = { month: string; label: string; fy: string; periodStatus: string; completenessPct: number; openBlockers: number; anomalyBlocks?: number; evidenceMissing?: number; openWarnings: number; canLock: boolean; sites: SiteRow[]; gates: Gate[]; override: { reason: string; by: string; at: string; said: string } | null };

export default function ClosePage() {
  return (
    <RequirePerm perm="ESG.READ">
      <CloseBoard />
    </RequirePerm>
  );
}

function CloseBoard() {
  const { has, reload: reloadMe } = useEsgMe();
  const cm = useMessages(CLOSE_M);
  const periods = useEsg<Period[]>("/periods");
  const { month } = usePeriod();
  const st = useEsg<Readiness>(month ? `/close-readiness?month=${month.slice(0, 7)}` : "/close-readiness");
  const act = useAction();
  const [lockBlock, setLockBlock] = useState<{ message: string; restatementRequired?: boolean } | null>(null);
  const [force, setForce] = useState(false);
  const [reason, setReason] = useState("");
  const gm = useMessages(GATE_M);
  const [okMsg, setOkMsg] = useState<string | null>(null);
  const d = st.data;
  const locked = d && (d.periodStatus === "LOCKED" || d.periodStatus === "RESTATED");

  async function moveToReview() {
    if (!d) return;
    setOkMsg(null);
    const r = await act.run("review", () => esgApi(`/periods/${d.month.slice(0, 7)}/status`, { method: "POST", json: { status: "IN_REVIEW" } }));
    if (r) { setOkMsg(`${d.label} moved to review — data-quality checks re-run.`); st.reload(); periods.reload(); reloadMe(); }
  }
  async function runChecks() {
    if (!d) return;
    setOkMsg(null);
    const r = await act.run("dq", () => esgApi<any>("/dq/run", { method: "POST", json: { months: [d.month.slice(0, 7)] } }));
    if (r) { setOkMsg(`Checks re-run for ${d.label}: ${count(r.evaluated, "finding")}, ${r.created} new, ${r.autoCleared} cleared.`); st.reload(); }
  }
  async function lock(why?: string) {
    if (!d) return;
    setLockBlock(null);
    setOkMsg(null);
    setForce(false);
    try {
      act.setError(null);
      const r = await act.run("lock", async () => {
        try {
          return await esgApi<any>(`/periods/${d.month.slice(0, 7)}/lock`, { method: "POST", ...(why ? { json: { override: true, reason: why } } : {}) });
        } catch (e) {
          if (e instanceof EsgApiError && e.status === 409) {
            const det = e.detail as any;
            setLockBlock({ message: e.message, restatementRequired: !!det?.restatementRequired });
            st.reload();  // the checks ran again: the list shows what they found
            return null;
          }
          throw e;
        }
      });
      if (r) { setOkMsg(`${d.label} is locked. Calculation run ${String(r.runId).slice(0, 8)} · outputs hash ${String(r.outputsHash).slice(0, 12)}…`); st.reload(); periods.reload(); reloadMe(); }
    } finally {
      /* state handled above */
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader title="Close readiness" description="Approved data items per site and the data-quality issues that stand between this month and its lock."
        breadcrumbs={[{ label: "Close readiness" }]} />
      <DataState state={st} rows={6}>
        {(r) => (
          <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Card>
                <CardHeader className="pb-2"><CardDescription className="text-xs font-medium">Completeness · {r.label}</CardDescription>
                  <CardTitle className="text-2xl tabular-nums" data-testid="close-completeness">{r.completenessPct}%</CardTitle></CardHeader>
                <CardContent className="pt-0"><Progress value={r.completenessPct} /></CardContent>
              </Card>
              <Card>
                <CardHeader className="pb-2"><CardDescription className="text-xs font-medium">Open blockers</CardDescription>
                  <CardTitle className={cn("text-2xl tabular-nums", r.openBlockers ? "text-rose-700" : "text-emerald-700")} data-testid="close-blockers">{r.openBlockers}</CardTitle></CardHeader>
                <CardContent className="space-y-0.5 pt-0 text-xs text-slate-500">
                  <Link className="block text-primary-700 hover:underline" href={`/quality?month=${r.month.slice(0, 7)}&severity=BLOCKER&state=OPEN`}>{cm("dqBlockers", { n: r.openBlockers - (r.anomalyBlocks ?? 0) - (r.evidenceMissing ?? 0) })}</Link>
                  {(r.anomalyBlocks ?? 0) > 0 && <Link className="block text-primary-700 hover:underline" href="/review?chip=blocked" data-testid="close-flagged">{r.anomalyBlocks === 1 ? cm("flaggedOne") : cm("flagged", { n: r.anomalyBlocks ?? 0 })}</Link>}
                  {(r.evidenceMissing ?? 0) > 0 && <span className="block text-rose-700" data-testid="close-no-bill">{r.evidenceMissing === 1 ? cm("noBillOne") : cm("noBill", { n: r.evidenceMissing ?? 0 })}</span>}
                </CardContent>
              </Card>
              <Card>
                <CardHeader className="pb-2"><CardDescription className="text-xs font-medium">Open warnings</CardDescription>
                  <CardTitle className="text-2xl tabular-nums text-amber-700" data-testid="close-warnings">{r.openWarnings}</CardTitle></CardHeader>
                <CardContent className="pt-0 text-xs text-slate-500">{cm("warnNote")}</CardContent>
              </Card>
              <Card>
                <CardHeader className="pb-2"><CardDescription className="text-xs font-medium">Period status · {r.fy}</CardDescription>
                  <CardTitle className="text-2xl"><span data-testid="close-period-status"><StatusBadge status={r.periodStatus} /></span></CardTitle></CardHeader>
                <CardContent className="pt-0 text-xs text-slate-500">{(periods.data ?? []).find((p) => p.month === r.month)?.lockedAt ? `Locked ${fmtDateTime((periods.data ?? []).find((p) => p.month === r.month)?.lockedAt)} by ${(periods.data ?? []).find((p) => p.month === r.month)?.lockedBy}` : "Not locked"}</CardContent>
              </Card>
            </div>

            {r.override && (
              <Alert variant="warning" size="lg" data-testid="lock-override-note">
                <ShieldAlert />
                <div><AlertTitle>{gm("overrideTitle")}</AlertTitle><AlertDescription className="mt-1">{gm("overrideNote", { said: r.override.said, by: r.override.by, at: fmtDateTime(r.override.at), reason: r.override.reason })}</AlertDescription></div>
              </Alert>
            )}
            {!locked && (
              <Card data-testid="gates">
                <CardHeader className="pb-2">
                  <CardTitle className="text-base">{gm("title", { month: r.label })}</CardTitle>
                  <CardDescription>{r.canLock ? gm("ready") : gm("todo", { n: r.gates.filter((g) => g.count).length, m: r.gates.length })}</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <ul className="divide-y divide-slate-100">{r.gates.map((g) => <GateRow key={g.key} g={g} t={gm} />)}</ul>
                  <div className="flex flex-wrap gap-2">
                    {has("ESG.CLOSE") && (
                      <Button variant="outline" onClick={runChecks} disabled={!!act.busy} data-testid="run-checks">
                        {act.busy === "dq" ? <Spinner /> : <PlayCircle className="h-4 w-4" />} Run checks
                      </Button>
                    )}
                    {has("ESG.CLOSE") && r.periodStatus === "OPEN" && (
                      <Button variant="outline" onClick={moveToReview} disabled={!!act.busy} data-testid="move-to-review">
                        {act.busy === "review" ? <Spinner /> : <ArrowRightCircle className="h-4 w-4" />} Move to review
                      </Button>
                    )}
                    {has("ESG.LOCK") && (
                      <Button onClick={() => lock()} disabled={!!act.busy || !r.canLock} data-testid="lock-period">
                        {act.busy === "lock" ? <Spinner /> : <Lock className="h-4 w-4" />} {act.busy === "lock" ? "Locking and calculating…" : "Lock period"}
                      </Button>
                    )}
                    {has("ESG.LOCK_OVERRIDE") && !r.canLock && (
                      <Button variant="outline" onClick={() => { setReason(""); setForce(true); }} disabled={!!act.busy} data-testid="lock-override"><ShieldAlert className="h-4 w-4" /> {gm("override")}</Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            )}
            {lockBlock && (
              <Alert variant="destructive" size="lg" data-testid="lock-refused">
                <ShieldAlert />
                <div>
                  <AlertTitle>{gm("refused")}</AlertTitle>
                  <AlertDescription className="mt-1 space-y-2">
                    <p>{lockBlock.message}</p>
                    {lockBlock.restatementRequired && <Link href="/calculations" className="inline-block font-medium underline" data-testid="go-restate">Go to calculations to run the restatement</Link>}
                  </AlertDescription>
                </div>
              </Alert>
            )}
            {act.error && (
              <Alert variant="destructive" data-testid="action-error"><ShieldAlert /><div><AlertTitle>That did not work</AlertTitle><AlertDescription>{act.error.message}</AlertDescription></div></Alert>
            )}
            {okMsg && <Alert variant="success" data-testid="close-ok"><AlertDescription>{okMsg}</AlertDescription></Alert>}

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base">Sites · {r.label}</CardTitle>
                <CardDescription>Completeness counts approved items only. Open a site's issues to drill into each finding.</CardDescription>
              </CardHeader>
              <CardContent>
                {r.sites.length === 0 ? <p className="py-6 text-center text-sm text-slate-500">No sites in your scope.</p> : (
                  <div className="overflow-x-auto">
                    <Table data-testid="close-sites">
                      <TableHeader>
                        <TableRow>
                          <TableHead>Site</TableHead>
                          <TableHead className="min-w-[160px]">Completeness</TableHead>
                          <TableHead className="text-right">Approved</TableHead>
                          <TableHead className="text-right">Submitted</TableHead>
                          <TableHead className="text-right">Returned</TableHead>
                          <TableHead className="text-right">Open</TableHead>
                          <TableHead>Issues</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {r.sites.map((s) => (
                          <TableRow key={s.plantId} data-testid={`close-site-${s.siteCode}`} className={cn(s.blockers > 0 && "bg-rose-50/50")}>
                            <TableCell><div className="font-medium text-slate-900">{s.siteCode}</div><div className="text-xs text-slate-500">{s.siteName}</div></TableCell>
                            <TableCell>
                              <div className="flex items-center gap-2"><Progress value={s.completenessPct} className="w-24" /><span className="text-xs tabular-nums">{s.completenessPct}%</span></div>
                            </TableCell>
                            <TableCell className="text-right tabular-nums">{s.approved}/{s.tasks}</TableCell>
                            <TableCell className="text-right tabular-nums">{s.submitted}</TableCell>
                            <TableCell className="text-right tabular-nums">{s.returned}</TableCell>
                            <TableCell className="text-right tabular-nums">{s.open}</TableCell>
                            <TableCell>
                              {(s.anomalyBlocks ?? 0) > 0 && (
                                <Link href="/review?chip=blocked" className="mb-1 inline-flex" data-testid="close-site-flagged">
                                  <Badge className="border-rose-200 bg-rose-50 text-rose-800">{cm("siteFlagged", { n: s.anomalyBlocks ?? 0 })}</Badge>
                                </Link>
                              )}
                              <Link href={`/quality?month=${r.month.slice(0, 7)}&plantId=${s.plantId}&state=OPEN`} className="flex flex-wrap gap-1">
                                {(s.evidenceMissing ?? 0) > 0 && <Badge className="border-rose-200 bg-rose-50 text-rose-800" data-testid="close-site-no-bill">{s.evidenceMissing === 1 ? cm("siteNoBillOne") : cm("siteNoBill", { n: s.evidenceMissing ?? 0 })}</Badge>}
                                {s.blockers - (s.anomalyBlocks ?? 0) - (s.evidenceMissing ?? 0) > 0 && <Badge className="border-rose-200 bg-rose-50 text-rose-800">{s.blockers - (s.anomalyBlocks ?? 0) - (s.evidenceMissing ?? 0)} blocker{s.blockers - (s.anomalyBlocks ?? 0) - (s.evidenceMissing ?? 0) > 1 ? "s" : ""}</Badge>}
                                {(s.missingFeeds ?? []).map((f) => <Badge key={f} className="border-rose-200 bg-rose-50 text-rose-800">{cm("missingFeed", { what: f })}</Badge>)}
                                {s.warnings > 0 && <Badge className="border-amber-200 bg-amber-50 text-amber-900">{s.warnings} warning{s.warnings > 1 ? "s" : ""}</Badge>}
                                {s.info > 0 && <Badge className="border-sky-200 bg-sky-50 text-sky-800">{s.info} info</Badge>}
                                {(s.state ? s.state === "CLEAN" : !s.blockers && !s.warnings && !s.info) && <span className="text-xs text-emerald-700">{cm("clean")}</span>}
                                {s.state === "WAITING" && !s.warnings && !s.info && <span className="text-xs text-slate-600" data-testid="close-site-waiting">{cm("waiting", { n: s.tasks - s.approved })}</span>}
                              </Link>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </CardContent>
            </Card>
          </>
        )}
      </DataState>
      <Dialog open={force} onOpenChange={setForce}>
        <DialogContent data-testid="override-dialog">
          <DialogHeader>
            <DialogTitle>{gm("overrideAsk", { month: d?.label ?? "" })}</DialogTitle>
            <DialogDescription>{gm("overrideDesc")}</DialogDescription>
          </DialogHeader>
          <ul className="list-disc space-y-1 pl-5 text-sm text-slate-700">{(d?.gates ?? []).filter((g) => g.count).map((g) => <li key={g.key}>{gm(`g_${g.key}`)}: {g.count}</li>)}</ul>
          <div className="space-y-1.5">
            <Label htmlFor="override-reason">{gm("reason")}</Label>
            <Textarea id="override-reason" rows={3} value={reason} maxLength={1000} onChange={(e) => setReason(e.target.value)} data-testid="override-reason" />
            <p className="text-xs text-slate-500">{gm("reasonHint")}</p>
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setForce(false)}>{gm("cancel")}</Button>
            <Button variant="destructive" onClick={() => lock(reason.trim())} disabled={!!act.busy || reason.trim().length < 20} data-testid="override-confirm"><Lock className="h-4 w-4" /> {gm("overrideGo")}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/** One thing that must be done before the lock: how many are open, where to work on them, and each one by name. */
function GateRow({ g, t }: { g: Gate; t: (key: keyof typeof GATE_M.en, vars?: Record<string, string | number>) => string }) {
  return (
    <li className="py-2.5" data-testid={`gate-${g.key}`} data-count={g.count}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        {g.count ? <CircleAlert className="h-4 w-4 shrink-0 text-rose-700" aria-hidden /> : <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" aria-hidden />}
        <span className="min-w-0 flex-1 text-sm text-slate-800">{t(`g_${g.key}`)}</span>
        <span className={cn("text-sm font-semibold tabular-nums", g.count ? "text-rose-700" : "text-emerald-700")}>{g.count}</span>
        <Link href={g.href} className="text-sm text-river-700 hover:underline" data-testid={`gate-link-${g.key}`} aria-label={`${t("open")}: ${t(`g_${g.key}`)}`}>{t("open")}</Link>
      </div>
      {g.items.length > 0 && g.key !== "NO_ENTRIES" && (
        <details className="ml-7 mt-1">
          <summary className="cursor-pointer text-sm text-slate-600">{t("which")}</summary>
          <ul className="mt-1.5 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
            {g.items.map((x) => <li key={x.id} className="min-w-0"><Link href={x.href} className="break-words text-river-700 hover:underline" data-testid="gate-item">{x.siteCode ? `${x.siteCode} · ` : ""}{x.what}</Link></li>)}
          </ul>
          {g.count - g.elsewhere > g.items.length && <p className="mt-1 text-xs text-slate-500">{t("more", { n: g.count - g.elsewhere - g.items.length })}</p>}
        </details>
      )}
      {g.elsewhere > 0 && <p className="ml-7 mt-1 text-xs text-slate-500">{t("elsewhere", { n: g.elsewhere })}</p>}
    </li>
  );
}
