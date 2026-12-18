// Make the sample files in demo/assets (npm run demo:assets):
//   electricity-bill-KTW-S01-<yyyy-mm>.pdf  the seed's own November bill for Unit 01, copied from <ESG_DATA_DIR>/demo-uploads
//   higg-fem-sample.csv, erp-fuel-grn-sample.csv  made from the portal's own templates by api/scripts/demo_assets.py

import { spawnSync } from "node:child_process";
import { syncSeedBills } from "./lib/bill.ts";
import { ASSETS, cfg, pyEnv } from "./lib/config.ts";

syncSeedBills();
const r = spawnSync(cfg.python, ["-m", "scripts.demo_assets", ASSETS], { cwd: cfg.apiDir, env: pyEnv(), stdio: "inherit" });
process.exit(r.status ?? 1);
