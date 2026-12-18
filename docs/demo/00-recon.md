# Walkthrough video: recon

What the portal offered before the walkthrough tooling was built, checked against the brief's scene list.
Checked on a fresh local seed of the Kaveri sample company (`seed.esg_demo.generate --tenant ktw` + `seed.gap.run`),
web `main` at f874693 and API `main` at a50109b.

## Stack

- Web: Next.js 15 (app router), React 19, Tailwind tokens (pine brand colour `#164c40`), Hanken Grotesk via
  `@fontsource-variable`; npm with a lockfile, so the brief's `pnpm demo:*` commands are `npm run demo:*` here
  (pnpm runs the same scripts).
- API: FastAPI on Python 3.12, async SQLAlchemy, PostgreSQL, forward-only migrations (`@step` in
  `app/esg/migrations/steps.py`), a job registry (`app/esg/jobs`, cron in IST, inline when no queue is configured).
- Sessions: the web app holds the API's JWT in the `esg_session` cookie; every `/api/esg/*` call is proxied.
- Bill reading: the Offline provider reads text PDFs (confidence 0.97; a repaired digit such as the letter O is 0.62).
  It does not read photos. The tenant setting `aiProvider` already offers `mock`, `anthropic` and `azure_openai`;
  the Claude provider reads `ANTHROPIC_API_KEY` and `ANTHROPIC_MODEL` (default `claude-sonnet-5-5`).

## Scene by scene

| Scene | Screen | Found | Gap or difference |
|---|---|---|---|
| Opening | Overview | Month strip (Apr 2026 in review, 6 blockers), headline figures FY 2025-26 vs 2024-25, waiting-for-action list | none |
| Plant enters data | Collect › My entries, May 2026 (Lakshmi Narayan, Unit 01) | "3 of 12 done", "Evidence required" badges, entry form with Upload the bill / Take a photo, last month's value, language switch | none |
| Bill upload | Collect › Bills | Site picker, upload, reading state, boxes on the bill, per-field "% sure", checks, months table, confirm, duplicate refusal | Meter HT-TEST-0601 was not registered for Unit 01, so the meter check failed: the reset now registers it. No two-month sample bill exists. |
| Review queue | Collect › Review queue (Suresh Swamy, Unit 07) | Chips, flag list with explanations, unit suggestion, sparkline, peer bars, return with comment, reason required to approve a blocked value | Planted values (Unit 07 382.4 kWh, Unit 09 0 h, Unit 05 ~10× high) were submitted before anomaly scoring was switched on and showed "No flags": fixed by re-scoring (below). |
| Closing the month | Collect › Close readiness | Completeness by site, blockers, Lock period | none |
| Calculations | Measure › Calculations, lineage, record | Runs with inputs/outputs hashes, Verify reproducibility, figure → lineage → factor versions → records → record | none |
| BRSR | Report › BRSR | Sections A, B, C, BRSR Core, narratives, PDF / XBRL / CSV export | Filing readiness is shown to ESG admins only, not to the sustainability lead. |
| Value chain | Value chain › Partners, Supplier campaigns (Usha Prasad) | ≥2% count (10), audit contradictions (2), questionnaire sending, campaign status board | none |
| Chemistry and Higg | Improve › Chemistry, Value chain › Higg imports | MRSL failures with CAPA, wastewater pass/fail, Higg imports | none |
| Board | Board dashboard (Prakash Menon) | Plain-words headline, "why it moved" split (activity vs intensity), tiles against targets, Board pack PDF with run hashes | The split is by turnover (or by production, site by site); the default view is turnover, not production. |
| Assessor | Assessor workspace (Nandita Acharya) | Read-only banner, figures, lineage, evidence, raise a query | none |

## Built for the walkthrough

- Re-scoring of already-submitted values when `ff_anomaly` is switched on, nightly (`quality.rescore`), and a
  "Re-score waiting values" button on Collect › Data quality for the ESG admin and sustainability lead; audited.
- Demo mode: `DEMO_MODE=true` and a tenant marked `isDemo` (only the Kaveri demo company), refused on hosted
  servers unless `DEPLOYMENT_KIND=demo`; `POST /api/demo/switch-role` with a fixed persona list, normal 2-hour
  session, `demo.role_switch` audit with from/to; 404 otherwise. A persona switcher pill in demo builds only
  (`NEXT_PUBLIC_DEMO_MODE`), hidden with `?clean=1`.
- Login table in both READMEs and an "every demo sign-in" list on the sign-in page of demo companies (no passwords).
- `npm run demo:features:on`, `demo:reset`, and the recording pipeline in `web/demo/`.
