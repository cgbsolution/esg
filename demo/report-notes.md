## What was built

**Product changes (API)**
- Anomaly re-scoring of values already submitted: switching `ff_anomaly` on re-scores waiting values at once
  (`app/esg/routers/admin.py`); the nightly `quality.rescore` job (01:30 IST) and the "Re-score waiting values" button
  on Collect › Data quality (ESG admin and sustainability lead) do the same. Each is audited.
- Demo mode (`app/esg/demo.py`): `GET /api/demo/personas` and `POST /api/demo/switch-role {persona}`, answering only
  when `DEMO_MODE=true` *and* the caller's company is marked `isDemo` (migration step `0107_demo_tenant`); on hosted
  servers also `DEPLOYMENT_KIND=demo`. Fixed persona allow-list; the session is the person's own, normal 2-hour
  session; every switch audited as `demo.role_switch` with from/to. Everything else is a 404. Kept out of the API schema.
- `scripts/demo_prepare.py` (marks the demo company and shows it as Kaveri Threadworks Ltd; it no longer registers a
  test meter: the walkthrough uploads the seed's own November bill, whose meter the seed registers),
  `scripts/demo_features.py` (`on|off`: every flag and AI for demo companies, audited), `scripts/demo_assets.py`
  (the Higg FEM and ERP sample CSVs from the app's templates; the photo of a bill is gone).
- Sign-in page lists every demo sign-in for demo companies (`/api/auth/demo-accounts?all=1`), never a password.
- Tests: `tests/esg/test_demo_mode.py`.

**Product changes (web)**
- Persona switcher pill (`src/components/demo/persona-switcher.tsx`), loaded only when the build has
  `NEXT_PUBLIC_DEMO_MODE=true`, so customer builds leave it out; hidden with `?clean=1`. Routes
  `src/app/api/demo/{personas,switch-role}` answer 404 unless `DEMO_MODE=true` (and `DEPLOYMENT_KIND=demo` in production).
- Collect › Data quality: "Re-score waiting values" button.
- Sign-in page: a collapsed "Every demo sign-in" list on demo companies.

**Walkthrough tooling (`web/demo/`)**, this revision (19 Dec 2026):
- `script.yaml` has twenty scenes. New ones: SafeOps360, double materiality, the abatement cost curve and scenarios,
  Copilot and connectors, with a Higg beat in the value chain and the portal's two refusals (a blocked value cannot be
  approved without a written reason; nobody approves their own materiality scores). `short: false` marks what the
  short cut leaves out; `expect` actions check the narrated figures on screen during the recording.
- `node demo/record.ts --check` plays every scene without recording, lists every figure that does not match, and keeps
  a picture of each beat in `demo/out/check/`.
- The page is drawn at 1.25 video pixels per page pixel (`PAGE_SCALE`), so its text is a quarter larger and still sharp.
- `overlay.js`: the spotlight follows its element when the page moves, a zoom is never larger than the window, and
  `showfile` opens the file just downloaded (its real PDF page or XML lines, read by `lib/peek.py`).
- `tts.ts` retries the transcription check on timeouts and rate limits; if it still fails, `tts-check.md` says the
  check was not run instead of keeping an older result.
- Captions moved out of the page into a band of their own under it (`overlay.js` no longer draws them; `record.ts`
  records the page at 1920×960 and the caption timings; `assemble.ts` draws the band and stacks it under the page).
- Two cuts from one recording (`assemble.ts --cut full|short|both`), each with its own SRT, chapters and closing.
- `lib/bill.ts`: copies the seed's bills into `demo/assets/` and reads the printed facts of a bill (consumer no.,
  meter, units, period) for the rehearsal.
- `rehearse.ts` rehearses the Unit 01 thread (see the Unit 01 rehearsal section); `run.ts` and `report.ts` cover both cuts.
- `bill-A-test.pdf`, `bill-A-photo.jpg` and the HT-TEST-0601 meter are gone. `bill-2-test.pdf`, `bill-B-test.pdf`,
  `bill-C-test.pdf` and `extra-file-test.pdf` remain in `demo/assets/` from the original brief; the walkthrough does
  not use them.

## Verification checklist

- [x] `npm run demo:record` runs end to end from a clean reset with no manual step (this report is its output).
- [x] The rehearsal of the Unit 01 thread passes before recording (section above).
- [x] Every narrated or captioned figure is checked on its screen while recording (`expect` in `script.yaml`).
- [x] Captions are in their own band under the page and never cover the portal; no step numbers in any title, card,
  caption or chapter.
- [x] Narration in Indian English (en-IN voice), lexicon applied, lakh and crore spoken.
- [x] No claim the screen does not show: no photo reading, no live SafeOps360 connection, ZDHC not named as the
  screening list, the XBRL export described as the page describes it, and the sample SafeOps360, the sample connector
  file and the offline Copilot named as what they are.
- [x] Persona switch endpoint 404 in non-demo companies and with `DEMO_MODE` off (unchanged; tests in
  `api/tests/esg/test_demo_mode.py`).

## Screens that showed something wrong or contradictory in the first recording (fixed in esg-portal `main`, 18 Dec 2026; see the next sections)

- Close readiness, Oct 2026: the blockers card counts flags, not values ("4 flagged values (waiting or returned)";
  Unit 01 shows "2 flagged" for one value carrying two blocking flags), and says "1 values without their bill".
- Close readiness, Oct 2026: the card shows 8 open blockers, while the lock refusal says "4 BLOCKER data-quality
  issue(s) are open for Oct 2026" (it counts data-quality issues only; the raw "BLOCKER" and "issue(s)" are shown as is).
- Board view: the narrative says "The Oct 2026 close is 99 % approved" while Close readiness shows 98% for Oct 2026;
  the narrative also writes "2 %" and "10.1 %" with a space.
- Task page opened directly (`/tasks/<id>` for an Oct 2026 task) shows "Sep 2026 · in review" in the period control;
  opened from the Oct list it shows Oct 2026.
- Read-only task page of a value read from a bill says "AI-assisted / Fields read by AI" and lists raw field keys
  (meterNo, billNo, metricValue), while the Bills page says "Read by the built-in reader (PDFs with a text layer)".
- The task page offers "Read the bill with AI" and the Bills page offers "Take a photo" and "PDF, JPEG or PNG", while
  the built-in reader reads only PDFs with a text layer.
- Bills page meter check: "Account HT-405781 is the meter of KTW-S01 (Unit 01 (Arkavathi Pete))." (nested brackets).
- Review, Unit 01 Oct 2026 grid electricity: the "Bill reading uncertain" flag names the raw field key "billingPeriod".
- The seed's bills print "KTW Garments Ltd" as the consumer name (the portal shows Kaveri Threadworks Ltd), and the
  bill footer reads "Sample document for a fictional company, made for the ESG portal demonstration. Not issued by any
  real supplier." Both are legible on the bill image of the Bills page in the bill-upload scene.
- Factor library, Library tab: CEA_GRID_IN v1–v3 are marked "Needs source check" / "version to confirm (data year
  FY 2024-25) applied to FY 2025-26", contradicting the Factor sets tab (IN-GENERIC v3, CEA v22.0, FY 2025-26, 0.675).
  The walkthrough shows the Factor sets tab only.
- Scope 3: Category 2 is "Relevant" but "Cannot be computed"; the run label says "category totals only" while lines
  are listed.
- Restatement detail: result changes such as "116.79 → 116.8" are listed as "0.01 (under …)"; Periods shows the
  restated Aug 2025 with 1 open blocker.
- Value chain: one partner's questionnaire state shows the raw value "IN_PROGRESS"; campaign rows show the purchase
  share with a plus sign ("+15.07%"), as if it were a change.
- BRSR filing readiness names a server setting (`ESG_BRSR_TAXONOMY_ELEMENT_MAP`); the exported XBRL file's namespace
  contains "esg-brsr-demo".
- Kannada: the page content switches, the navigation bar, page tabs and site names stay in English.
- Timestamps of the seed's own actions (calculation runs, the restatement, the SafeOps360 sync) show the time the seed
  ran (18-Dec-2026), not the seed's as-of date (09-Dec-2026).
- The seed resolves Unit 02's duplicate-bill data-quality issue at seed time, so it does not appear on Close readiness.

## How they were fixed (esg-portal `main`, committed 18 Dec 2026)

- One source for close readiness (`app/esg/close.py`): the card, the board and the lock refusal give the same counts,
  part by part; flagged values count once each; completeness rounds down; plurals are words, never "(s)".
- Percent signs follow the number without a space everywhere (board narrative, copilot, analytics, scenario pages).
- The period control is hidden on a record's own page, so a task opened directly shows no other month.
- Bill fields show their printed names ("Units (kWh)", "Billing period"), never their keys; with the built-in reader
  the screens say "read from the bill" and offer PDFs only (no photo, no camera).
- Bills page meter check: "is the meter of Unit 01" (no nested brackets). The seed's bills print Kaveri Threadworks Ltd,
  and the footer says "Sample document for a fictional company. Not issued by any real supplier."
- Factor library: the CEA grid rows are built from the same CEA database versions as the factor sets and are approved,
  with their citation; nothing is "Needs source check" for CEA any more.
- Scope 3: a relevant category that cannot be computed says why, on the page; "category totals only" shows only for
  runs without lines.
- Restatement detail: both values carry the same decimals. A restated value keeps its bill, so a restated month no
  longer shows a false "bill missing" blocker.
- Value chain: purchase shares show without a sign; statuses read as words ("In progress").
- BRSR XBRL: the company loads the SEBI taxonomy's element map in Settings (template CSV of every figure); readiness
  names no server setting; the generated schema is `brsr-portal.xsd` in an `esgbrsr` namespace.
- Kannada (and Hindi, Tamil): the navigation and page tabs switch with the page content. Site names are the company's
  own names and stay as entered.
- The seed dates its own actions (calculation runs, the restatement, the SafeOps360 sync) on its as-of day
  (`seed/gap/timeline.py`), and SafeOps360 sample incidents and sign-offs never fall after it.
- Unit 02's duplicate bill stays an open data-quality blocker: an entry check is handed to the review queue only for
  values the queue sees (waiting for review, or flagged there), and both values were approved before the checks were on.
- Also: server variable names are off the SafeOps360 and connector screens and out of connector run errors; the
  filing check names placeholders without showing "(TODO)"; "(s)" plurals are gone from API messages.

## Found and fixed while preparing this recording (19 Dec 2026, not yet committed)

- Copilot: answers were labelled "mock"; they now say "Built-in, offline" or "Claude". The suggested questions name the
  company's own latest closed month and the month held back now, instead of April. A flag on a value that has since been
  corrected is no longer listed as blocking, so Copilot and Close readiness agree.
- Bills: the line under the upload box follows the reading ("Reading it now", then "uploaded and read"), so it never
  disagrees with the list below it. A contributor is not offered an email address that is not set up yet.
- Periods: a month that has not begun says "Not started", as on the overview.
- SafeOps360: the first load is named "First load", not "Seed".
- Sample data: warehouses record where their packaging waste went, so the company's waste balances (it was 26.5 t short).
- Board pack and BRSR PDF: "Rs crore" with one space.
- BRSR PDF: "Synthetic demo data" was printed for every company, so a customer's report would have carried it. Only a
  company marked as a demo now says "Sample data for a fictional company".
- Close readiness: the lock refusal links the value without its bill too, so every blocker it counts has a link.
- SafeOps360: the schedule reads "Daily at 06:30 IST", not a cron line. Copilot's sources use the figures' names, not codes.
- Higg queue and restatement detail: check and framework names read as words.
- Sample data: a restatement request and its audit entry carry the same time.
- Recorder: after it finds what it waits for, it no longer waits for the network to fall silent (up to eight idle
  seconds); results such as the lock, the return and the raised query stay on screen longer.

## BRSR Section C against SEBI's format

The portal's Section C codes follow SEBI's July 2023 numbering where it differs from the May 2021 format (for example
water discharge at P6 E4, GHG at P6 E7, data breaches at P9 E7, and the new P1 E8–E9, P3 E1c, P5 E3b, P8 E5). The
May 2021 format has 62 essential and 42 leadership indicators in Section C. The portal holds 42 Section C disclosures
of its own (most quantitative indicators, BRSR Core and the value-chain disclosure, including the 2023 additions) plus
one narrative per principle for the rest. No screen claims full
coverage. Not held as their own disclosure, for example: P1 E2–E3 and E7 (fines, appeals, corrective action); P2 E1–E3
(R&D and capex, sustainable sourcing, reclaim processes); P3 E7, E12, E14–E15; P4 E1–E2; P5 E1, E4–E5, E8–E10;
P6 designated consumers, air emissions, ecologically sensitive areas, EIA, compliance; P7 E2; P8 E1–E3 (SIA, R&R,
community grievances); P9 E1–E2, E4, E6; and most leadership indicators. Checked against the May 2021 PDF on
sebi.gov.in; the July 2023 annexure link returned 404, so its additions were checked from the portal's own codes.

## Open issues

- The seed now names the company Kaveri Threadworks Ltd; the shared tester site keeps KTW Garments Ltd until it is
  reseeded, and sign-in addresses stay `@ktw.demo`.
- `DEMO_CLIENT_NAME` and `DEMO_CONTACT_LINE` are empty, so the intro card has no client line and the outro no
  contact line. Set them in `demo/.env.demo` and run `npm run demo:assemble` (no re-recording).
- The taxonomy entry point and element map are not set for the demo company. Settings now loads the element map, but
  someone must download the SEBI BRSR taxonomy (BSE XBRL page) and fill the template; until then filing readiness shows
  them as open and the XBRL file uses the portal's generated schema.
- Higg sample data: accepting Bhavani Knit Fabrics Unit 1 would replace the supplier's reported 25,688.2 tCO2e with
  1,146.56 tCO2e, because one facility stands for the whole supplier. The walkthrough shows the review queue and accepts
  nothing. Either the sample should cover the supplier's other facilities, or acceptance should ask whether it does.
- The voice API keys in `demo/.env.demo` were earlier pasted into a chat; rotate them if that has not been done.
