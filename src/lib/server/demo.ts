import "server-only";

// Demo mode (instant persona switching for recorded walkthroughs). Fails closed: on only when
// DEMO_MODE=true, and under `next start` (NODE_ENV=production) only on a dedicated demo
// deployment (DEPLOYMENT_KIND=demo). The API checks the same and that the company is a demo company.
export function demoOn(): boolean {
  if ((process.env.DEMO_MODE ?? "").trim().toLowerCase() !== "true") return false;
  const prod = (process.env.NODE_ENV ?? "").toLowerCase() === "production";
  return !prod || (process.env.DEPLOYMENT_KIND ?? "").trim().toLowerCase() === "demo";
}
