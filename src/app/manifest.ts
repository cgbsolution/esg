import type { MetadataRoute } from "next";

// Installable on a phone, so a contributor can open Bills from the home screen and photograph a bill.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "ESG Portal",
    short_name: "ESG",
    description: "Sustainability data, bills and disclosures.",
    start_url: "/intake",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#ffffff",
    theme_color: "#164c40",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" }],
    shortcuts: [{ name: "Bills", url: "/intake" }, { name: "My entries", url: "/tasks" }],
  };
}
