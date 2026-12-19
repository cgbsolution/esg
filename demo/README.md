# Walkthrough video

A self-running, narrated (Indian English) 1920×1080 walkthrough of the real portal, made with a fictional
company (Kaveri Threadworks Ltd), in two cuts from one recording, regenerated with one command:

```
npm run demo:record
```

That runs: reset the demo database → switch every feature on → make the narration → rehearse the Unit 01 thread
→ reset again → features on → record every scene → assemble the full cut and the short cut → write
`demo/out/run-report.md`.

The story follows one unit through a month-end:

- Meera Iyer (sustainability lead) locks Sep 2026 on the close page; Oct 2026 is refused, with its blockers.
- Suresh Gowda (checker, Unit 01) finds October's grid electricity entered as 344.5 kWh while its bill says
  3,44,475 kWh, and returns it with a note.
- Lakshmi Narayan (contributor, Unit 01) sees the note, switches her screens to Kannada and back, corrects the
  value and sends it again; then uploads November's bill on the Bills page: fields read and boxed on the bill,
  checks, months table, confirm, and the same bill refused as a duplicate.
- Suresh sees both values arrive without a flag (with their change against last month and last year) and
  approves October.
- Then: safety figures from SafeOps360, a restatement (old value, new value, reason, approver), versioned emission
  factors, a reproducible calculation run and its lineage, Scope 3 by category and line, chemistry and wastewater,
  double materiality, the abatement cost curve and scenarios, Copilot, connectors, BRSR Core with filing readiness
  and the exported XBRL file, the value chain with Higg FEM, the board view and the board pack itself, and the
  assessor's read-only workspace.

## Rehearsal

`demo/rehearse.ts` plays the Unit 01 thread once, unrecorded, through the app's own endpoints and the Bills page,
and stops the run unless:

- Unit 01's Oct 2026 grid electricity is in Suresh Gowda's queue, the checker's panel quotes the units on its
  October bill, and the value typed in the `correction` scene is exactly that;
- November's bill (`demo/assets/electricity-bill-KTW-S01-2026-11.pdf`, copied from the seed's upload folder) is read
  as the units printed on it, the meter check names KTW-S01, Nov 2026 is covered 30 of 30 days, and every caption of
  the `bill-upload` scene that quotes kWh quotes that figure;
- the second upload of the same bill is refused as a duplicate.

While recording, `expect` actions in `script.yaml` check every figure that is narrated or captioned against the
screen it is read from, and stop the recording if the screen says something else.

## Outputs

In `demo/out/` (git-ignored):

| File | What |
|---|---|
| `esg-portal-demo.mp4` | Full cut, every scene and beat |
| `esg-portal-demo-short.mp4` | Short cut (about five minutes): beats and scenes marked `short: false` are left out |
| `captions.srt`, `captions-short.srt` | Subtitles for each cut |
| `chapters.txt`, `chapters-short.txt` | Chapter list for each cut |
| `narration.txt`, `tts-check.md` | The narration as sent to the voice, and its transcription check |
| `run-report.md` | What the run produced, measured from its outputs, with the notes in `demo/report-notes.md` |

Captions are drawn in a band of their own under the page (the page is recorded at 1920×960, the band is the bottom
120 pixels of the 1080-pixel frame), so they never cover the portal.

## Once: a local database and the app in demo mode

Never point this at the shared tester site or any hosted database: the reset drops and restores the database
named in `ESG_DATABASE_URL`, and refuses anything that is not on this machine.

1. Seed a local database with the sample company (from `api/`):

   ```
   python -m scripts.setup_db          # an empty database only
   python -m scripts.migrate
   ESG_SEED_AS_OF=2026-12-09 python -m seed.esg_demo.generate --reset --tenant ktw
   python -m seed.gap.run --tenant ktw
   python -m scripts.demo_prepare --company-name "Kaveri Threadworks Ltd"
   ```

2. Copy `demo/.env.demo.example` to `demo/.env.demo` and fill it in (database, API folder and Python, voice keys).
   Then save the starting point: `npm run demo:snapshot`. Reseed and snapshot again whenever the seed changes.
3. Start the API with `DEMO_MODE=true` (and `DEPLOYMENT_KIND=demo`) on the same database and data folder; leave
   `ESG_SCHEDULER` unset. Build and start the app in demo mode:

   ```
   NEXT_PUBLIC_DEMO_MODE=true npm run build
   DEMO_MODE=true DEPLOYMENT_KIND=demo ESG_API_URL=http://127.0.0.1:<api port> npx next start -p 3051
   ```

   `NEXT_PUBLIC_DEMO_MODE` only adds the persona switcher to the build; customer builds leave it out entirely.
4. Tools: `npx playwright install chromium`, and ffmpeg (`ffmpeg -version`; on Windows `winget install Gyan.FFmpeg`).

## Pieces

| Command | Does |
|---|---|
| `npm run demo:reset` | Restore the snapshot, migrate, remove uploaded files, prepare the demo company (`api/scripts/demo_prepare.py`: demo flag, company name) |
| `npm run demo:features:on` | Every feature flag and AI on for the demo company, waiting values re-scored (`api/scripts/demo_features.py`), all audited |
| `npm run demo:assets` | Copy the seed's bills into `demo/assets/` and regenerate the sample Higg FEM and ERP CSVs from the app's templates |
| `npm run demo:audio` | Narration from `script.yaml` through `lexicon.json`, then a transcription check (`tts-check.md`) |
| `npm run demo:rehearse` | The Unit 01 thread once, unrecorded, with its checks (`out/state/rehearsal.json`) |
| `npm run demo:record:screen` | Record the scenes (`-- --only review,close` for some of them) |
| `node demo/record.ts --check` | Play every scene without recording: lists each figure that does not match its screen and keeps a picture of each beat in `demo/out/check/`. It changes the data, so reset before recording |
| `npm run demo:assemble` | Both cuts from the last recording, then the report (`node demo/assemble.ts --cut short` for one cut) |

`script.yaml` holds the whole walkthrough as data: who presents each scene, where it starts, and each beat's
narration, caption, actions and checks. `short: false` on a beat or a scene leaves it out of the short cut;
changing those flags needs only `npm run demo:assemble`, not a new recording. A target's `up: 2` points at the element
two levels above it (a whole card, not its heading). `showfile` opens the file the last click downloaded, at the page
or line that holds `find`; `closefile` puts it away. Every place where the walkthrough
differs from the brief is listed under `adapted` and appears in the run report.

## Voice

`DEMO_TTS_PROVIDER` is `google` (default voice `en-IN-Chirp3-HD-Sulafat`), `azure` (`en-IN-NeerjaNeural`) or
`elevenlabs` (`DEMO_ELEVENLABS_VOICE_ID`). Only en-IN voices are accepted. Without the provider's key the run writes
`narration.txt`, records a captioned silent cut, and exits with code 2 naming the missing variable.
Keys live only in `demo/.env.demo`, which git ignores.
