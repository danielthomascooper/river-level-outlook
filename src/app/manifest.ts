import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "River Level Outlook",
    short_name: "River Outlook",
    description: "Research outlook of river levels in England and Wales, 1-3 days ahead. Not a flood warning.",
    start_url: "/",
    display: "standalone",
    background_color: "#f7f7f5",
    theme_color: "#1f5a94",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }],
  };
}
