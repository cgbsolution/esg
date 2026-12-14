// The portal's map. Pages are grouped by the stage of the reporting year they
// belong to; a stage disappears when the person can open none of its pages.

export type NavPage = { href: string; label: string; perm: string | string[]; ai?: boolean; also?: string[] };
export type NavStage = { key: string; label: string; pages: NavPage[]; home: string };

export const STAGES: Omit<NavStage, "home">[] = [
  { key: "overview", label: "Overview", pages: [{ href: "/", label: "Overview", perm: "ESG.READ" }] },
  {
    key: "collect", label: "Collect", pages: [
      { href: "/tasks", label: "My entries", perm: "ESG.ENTER" },
      { href: "/review", label: "Review queue", perm: "ESG.CHECK" },
      { href: "/close", label: "Close readiness", perm: "ESG.READ" },
      { href: "/quality", label: "Data quality", perm: "ESG.READ" },
      { href: "/migration", label: "Legacy import", perm: "ESG.IMPORT" },
    ],
  },
  {
    key: "measure", label: "Measure", pages: [
      { href: "/calculations", label: "Calculations", perm: "ESG.READ", also: ["/lineage", "/records"] },
      { href: "/scope3", label: "Scope 3", perm: "ESG.READ" },
      { href: "/factors", label: "Factor library", perm: "ESG.READ" },
      { href: "/periods", label: "Periods and restatements", perm: "ESG.READ", also: ["/restatements"] },
    ],
  },
  {
    key: "report", label: "Report", pages: [
      { href: "/brsr", label: "BRSR", perm: "ESG.READ" },
      { href: "/frameworks", label: "Frameworks", perm: "ESG.READ" },
      { href: "/materiality", label: "Materiality", perm: "ESG.STRATEGY" },
      { href: "/assurance", label: "Assurance", perm: "ESG.ASSURANCE_MANAGE" },
      { href: "/copilot", label: "Copilot", perm: "ESG.COPILOT", ai: true },
    ],
  },
  {
    key: "improve", label: "Improve", pages: [
      { href: "/missions", label: "Missions", perm: "ESG.READ" },
      { href: "/climate", label: "Climate and net zero", perm: "ESG.STRATEGY" },
      { href: "/chemistry", label: "Chemistry", perm: "ESG.CHEMISTRY" },
    ],
  },
  {
    key: "value-chain", label: "Value chain", pages: [
      { href: "/value-chain", label: "Partners", perm: "ESG.VALUE_CHAIN" },
      { href: "/value-chain/disclosures", label: "Disclosures", perm: "ESG.VALUE_CHAIN" },
    ],
  },
  {
    key: "board", label: "Board", pages: [
      { href: "/dashboard", label: "Board dashboard", perm: ["ESG.EXEC", "ESG.READ"] },
      { href: "/dashboard/plant", label: "Site dashboard", perm: ["ESG.EXEC", "ESG.READ"] },
      { href: "/benchmarks", label: "Peer benchmarks", perm: "ESG.BENCHMARK" },
    ],
  },
  { key: "assessor", label: "Assessor workspace", pages: [{ href: "/assessor", label: "Assessor workspace", perm: "ESG.ASSURE", also: ["/lineage", "/records"] }] },
];

export function stagesFor(has: (p: string) => boolean, aiEnabled: boolean): NavStage[] {
  return STAGES.flatMap((s) => {
    const pages = s.pages.filter((p) => (!p.ai || aiEnabled) && (Array.isArray(p.perm) ? p.perm.some(has) : has(p.perm)));
    if (!pages.length) return [];
    // People who check others' entries start at the queue, not at their own (usually empty) list.
    const home = s.key === "collect" && has("ESG.CHECK") ? "/review" : pages[0].href;
    return [{ ...s, pages, home }];
  });
}

const under = (path: string, base: string) => (base === "/" ? path === "/" : path === base || path.startsWith(`${base}/`));

/** The most specific page that owns this path, so /value-chain/disclosures does not light up Partners. */
export function locate(stages: NavStage[], path: string): { stage?: NavStage; page?: NavPage } {
  let best: { stage?: NavStage; page?: NavPage; len: number } = { len: -1 };
  for (const stage of stages) {
    for (const page of stage.pages) {
      for (const base of [page.href, ...(page.also ?? [])]) {
        if (under(path, base) && base.length > best.len) best = { stage, page, len: base.length };
      }
    }
  }
  return { stage: best.stage, page: best.page };
}
