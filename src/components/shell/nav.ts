// The portal's map. Pages are grouped by the stage of the reporting year they
// belong to; a stage disappears when the person can open none of its pages.

/** What period a page is filtered by; see lib/esg/period.tsx. */
export type PeriodKind = "month" | "year" | "any" | "none";
export type NavPage = { href: string; label: string; perm: string | string[]; ai?: boolean; also?: string[]; period?: PeriodKind; flag?: string };
export type NavStage = { key: string; label: string; pages: NavPage[]; home: string };

export const STAGES: Omit<NavStage, "home">[] = [
  { key: "overview", label: "Overview", pages: [{ href: "/", label: "Overview", perm: "ESG.READ", period: "year" }] },
  {
    key: "collect", label: "Collect", pages: [
      { href: "/tasks", label: "My entries", perm: "ESG.ENTER", period: "month" },
      { href: "/intake", label: "Bills", perm: "ESG.ENTER", flag: "ff_ocr" },
      { href: "/social", label: "Social and governance forms", perm: "ESG.READ", flag: "ff_social", period: "year" },
      { href: "/safety", label: "Safety", perm: "ESG.READ", flag: "ff_social" },
      { href: "/hr", label: "HR and headcount", perm: "ESG.READ", flag: "ff_social" },
      { href: "/review", label: "Review queue", perm: "ESG.CHECK" },
      { href: "/close", label: "Close readiness", perm: "ESG.READ", period: "month" },
      { href: "/quality", label: "Data quality", perm: "ESG.READ", period: "any" },
      { href: "/migration", label: "Legacy import", perm: "ESG.IMPORT", period: "year" },
      { href: "/connectors", label: "Connectors", perm: "ESG.IMPORT", flag: "ff_connectors" },
      { href: "/intake/admin", label: "Bill reading", perm: "ESG.ADMIN", flag: "ff_ocr" },
    ],
  },
  {
    key: "measure", label: "Measure", pages: [
      { href: "/calculations", label: "Calculations", perm: "ESG.READ", also: ["/lineage", "/records"], period: "year" },
      { href: "/scope3", label: "Scope 3", perm: "ESG.READ", period: "year" },
      { href: "/safeops360", label: "SafeOps360 safety feed", perm: "ESG.READ", flag: "ff_social" },
      { href: "/factors", label: "Factor library", perm: "ESG.READ" },
      { href: "/periods", label: "Periods and restatements", perm: "ESG.READ", also: ["/restatements"] },
    ],
  },
  {
    key: "report", label: "Report", pages: [
      { href: "/brsr", label: "BRSR", perm: "ESG.READ", period: "year" },
      { href: "/frameworks", label: "Frameworks", perm: "ESG.READ", period: "year" },
      { href: "/governance", label: "Policy register", perm: "ESG.READ", flag: "ff_social", period: "year" },
      { href: "/materiality", label: "Materiality", perm: "ESG.STRATEGY" },
      { href: "/assurance", label: "Assurance", perm: "ESG.ASSURANCE_MANAGE" },
      { href: "/audit", label: "Audit trail", perm: "ESG.AUDIT" },
      { href: "/copilot", label: "Copilot", perm: "ESG.COPILOT", ai: true, period: "year" },
    ],
  },
  {
    key: "improve", label: "Improve", pages: [
      { href: "/missions", label: "Missions", perm: "ESG.READ" },
      { href: "/climate", label: "Climate and net zero", perm: "ESG.STRATEGY" },
      { href: "/analytics/macc", label: "Abatement cost curve", perm: "ESG.READ", flag: "ff_analytics", also: ["/analytics"] },
      { href: "/analytics/scenarios", label: "Scenarios", perm: "ESG.READ", flag: "ff_analytics" },
      { href: "/chemistry", label: "Chemistry", perm: "ESG.CHEMISTRY", flag: "ff_apparel" },
    ],
  },
  {
    key: "value-chain", label: "Value chain", pages: [
      { href: "/value-chain", label: "Partners", perm: "ESG.VALUE_CHAIN", period: "year" },
      { href: "/value-chain/disclosures", label: "Disclosures", perm: "ESG.VALUE_CHAIN", period: "year" },
      { href: "/value-chain/campaigns", label: "Supplier campaigns", perm: "ESG.VALUE_CHAIN", flag: "ff_supplier_portal" },
      { href: "/value-chain/supplier-answers", label: "Supplier answers", perm: "ESG.VALUE_CHAIN", flag: "ff_supplier_portal" },
      { href: "/value-chain/questionnaires", label: "Questionnaires", perm: "ESG.VALUE_CHAIN", flag: "ff_supplier_portal" },
      { href: "/value-chain/higg", label: "Higg imports", perm: "ESG.VALUE_CHAIN", flag: "ff_apparel" },
    ],
  },
  {
    key: "board", label: "Board", pages: [
      { href: "/dashboard", label: "Board dashboard", perm: ["ESG.EXEC", "ESG.READ"], period: "year" },
      { href: "/dashboard/plant", label: "Site dashboard", perm: ["ESG.EXEC", "ESG.READ"], period: "year" },
      { href: "/benchmarks", label: "Peer benchmarks", perm: "ESG.BENCHMARK", period: "year" },
    ],
  },
  {
    key: "assessor", label: "Assessor workspace", pages: [
      { href: "/assessor", label: "Assessor workspace", perm: "ESG.ASSURE", also: ["/lineage", "/records"] },
      { href: "/copilot", label: "Ask the data", perm: "ESG.ASSURE", ai: true, flag: "ff_copilot_v2" },
    ],
  },
];

/** `hidden` names pages the server says have nothing to show yet, such as peer benchmarks before a cited dataset exists. */
export function stagesFor(has: (p: string) => boolean, aiEnabled: boolean, flag: (code: string) => boolean = () => true, hidden: string[] = []): NavStage[] {
  return STAGES.flatMap((s) => {
    const pages = s.pages.filter((p) => !hidden.includes(p.href) && (!p.ai || aiEnabled) && (!p.flag || flag(p.flag))
      && (Array.isArray(p.perm) ? p.perm.some(has) : has(p.perm)));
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
