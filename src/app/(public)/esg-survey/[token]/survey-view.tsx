"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, Loader2, Lock } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectItem } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";

type Survey = {
  assessment: { name: string; fy: string };
  companyName: string;
  audience: "INTERNAL" | "EXTERNAL";
  groups: string[];
  closed: boolean;
  topics: { code: string; name: string; pillar: string; description: string | null }[];
  scale: { min: number; max: number; labels: Record<string, string> };
};

const PILLAR: Record<string, string> = { ENV: "Environment", SOCIAL: "Social", GOV: "Governance" };

async function call(path: string, init?: RequestInit) {
  const res = await fetch(`/api/esg/portal/survey/${path}`, { cache: "no-store", ...init });
  const text = await res.text();
  let body: any = null;
  try { body = text ? JSON.parse(text) : null; } catch { body = text; }
  if (!res.ok) {
    const d = body?.detail ?? body?.error;
    throw Object.assign(new Error(typeof d === "string" ? d : Array.isArray(d) ? d.map((x: any) => x.msg).join("; ") : `Request failed (${res.status})`), { status: res.status });
  }
  return body;
}

export function SurveyView({ token }: { token: string }) {
  const [survey, setSurvey] = useState<Survey | null>(null);
  const [loadErr, setLoadErr] = useState<{ message: string; status?: number } | null>(null);
  const [group, setGroup] = useState("");
  const [ratings, setRatings] = useState<Record<string, number>>({});
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  // One number per filled-in form, so a second click or a resent request is not counted as a second answer.
  const responseKey = useRef("");

  useEffect(() => {
    call(encodeURIComponent(token))
      .then((s) => setSurvey(s))
      .catch((e) => setLoadErr({ message: e.message, status: e.status }));
  }, [token]);

  const rated = useMemo(() => Object.keys(ratings).length, [ratings]);
  const total = survey?.topics.length ?? 0;

  const submit = async () => {
    setErr(null);
    if (!group) { setErr("Choose the stakeholder group you belong to."); return; }
    if (rated < total) { setErr(`Rate every topic — ${total - rated} still unrated.`); return; }
    setBusy(true);
    responseKey.current ||= crypto.randomUUID?.() ?? Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");
    try {
      await call(encodeURIComponent(token), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ stakeholderGroup: group, ratings, responseKey: responseKey.current }),
      });
      setDone(true);
      window.scrollTo({ top: 0 });
    } catch (e: any) {
      if (e.status === 409) { setDone(true); return; }  // the first try did arrive
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:py-12">
      {!survey && !loadErr && (
        <div className="space-y-3" data-testid="survey-loading">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-40 w-full" />
        </div>
      )}
      {loadErr && (
        <Card data-testid="survey-invalid">
          <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
            <AlertTriangle className="h-8 w-8 text-amber-600" />
            <p className="text-base font-semibold">{loadErr.status === 404 ? "This survey link is not valid" : loadErr.status === 410 ? "This survey link has expired" : "The survey could not be loaded"}</p>
            <p className="max-w-md text-sm text-slate-600">{loadErr.status === 404 ? "The link may have been replaced with a new one. Ask the person who sent it for the current link." : loadErr.status === 410 ? "Ask the person who sent it for a new link." : loadErr.message}</p>
          </CardContent>
        </Card>
      )}
      {survey && done && (
        <Card data-testid="survey-thanks">
          <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
            <CheckCircle2 className="h-10 w-10 text-emerald-600" />
            <p className="text-lg font-semibold">Thank you — your ratings were recorded</p>
            <p className="max-w-md text-sm text-slate-600">{survey.companyName} will use them in its {survey.assessment.fy} double materiality assessment. You can close this page.</p>
          </CardContent>
        </Card>
      )}
      {survey && !done && (
        <div className="space-y-6">
          <div>
            <p className="text-xs font-medium text-slate-500">{survey.companyName}</p>
            <h1 className="mt-1 text-2xl font-semibold text-slate-900">Which sustainability topics matter most?</h1>
            <p className="mt-2 text-sm text-slate-600">
              {survey.assessment.name}. Rate how important each topic is {survey.audience === "EXTERNAL" ? "for its impact on people, communities and the environment" : "for the company's business and finances"}, from 1 (not important) to 5 (critical). It takes about five minutes; no login and no personal details are needed.
            </p>
            <Badge className="mt-3 border-slate-200 bg-white text-slate-700" data-testid="survey-audience">{survey.audience === "EXTERNAL" ? "External stakeholders" : "Internal stakeholders"}</Badge>
          </div>
          {survey.closed ? (
            <Alert variant="muted" size="lg" data-testid="survey-closed"><Lock /><div><AlertTitle>This survey has closed</AlertTitle><AlertDescription>The assessment has been approved. Thank you for your interest.</AlertDescription></div></Alert>
          ) : (
            <>
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-base">About you</CardTitle>
                  <CardDescription>Choose the group that best describes you.</CardDescription>
                </CardHeader>
                <CardContent>
                  <Label htmlFor="sg" className="sr-only">Stakeholder group</Label>
                  <Select id="sg" aria-label="Stakeholder group" value={group} onValueChange={setGroup} placeholder="Select your stakeholder group" className="max-w-sm">
                    <SelectItem value="" disabled>Select your stakeholder group</SelectItem>
                    {survey.groups.map((g) => <SelectItem key={g} value={g}>{g}</SelectItem>)}
                  </Select>
                </CardContent>
              </Card>
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-base">Topics</CardTitle>
                  <CardDescription>1 = not important · 3 = important · 5 = critical</CardDescription>
                  <div className="pt-2">
                    <div className="mb-1 flex justify-between text-xs text-slate-500"><span>{rated} of {total} rated</span></div>
                    <Progress value={total ? (rated / total) * 100 : 0} />
                  </div>
                </CardHeader>
                <CardContent className="divide-y divide-slate-100 p-0">
                  {survey.topics.map((t) => (
                    <div key={t.code} className="flex flex-col gap-3 px-6 py-4 sm:flex-row sm:items-center sm:justify-between" data-testid="survey-topic" data-code={t.code}>
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900">{t.name}</p>
                        <p className="text-xs text-slate-500">{PILLAR[t.pillar] ?? t.pillar}{t.description ? ` · ${t.description}` : ""}</p>
                      </div>
                      <RadioGroup
                        value={ratings[t.code] ? String(ratings[t.code]) : ""}
                        onValueChange={(v) => setRatings((r) => ({ ...r, [t.code]: Number(v) }))}
                        className="flex shrink-0 gap-3"
                        aria-label={`Rating for ${t.name}`}
                      >
                        {[1, 2, 3, 4, 5].map((n) => (
                          <div key={n} className="flex flex-col items-center gap-1">
                            <RadioGroupItem value={String(n)} id={`${t.code}-${n}`} aria-label={`${n} — ${survey.scale.labels[String(n)]}`} data-testid={`rate-${t.code}-${n}`} />
                            <Label htmlFor={`${t.code}-${n}`} className="text-xs text-slate-500">{n}</Label>
                          </div>
                        ))}
                      </RadioGroup>
                    </div>
                  ))}
                </CardContent>
              </Card>
              {err && <Alert variant="destructive" size="lg" data-testid="survey-error"><AlertTriangle /><AlertDescription>{err}</AlertDescription></Alert>}
              <div className="flex justify-end">
                <Button size="lg" onClick={submit} disabled={busy} data-testid="survey-submit">
                  {busy && <Loader2 className="h-4 w-4 animate-spin" />} Submit ratings
                </Button>
              </div>
            </>
          )}
          <p className="text-center text-xs text-slate-400">Responses are anonymous and used only for this assessment. Fictional company, demonstration data.</p>
        </div>
      )}
    </div>
  );
}
