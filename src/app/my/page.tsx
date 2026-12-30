import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import MyGaugesPage from "@/components/MyGaugesPage";

export const metadata: Metadata = pageMeta({
  title: "My gauges",
  description: "The river gauges you have saved in this browser, with their levels and forecasts on one page.",
  path: "/my",
});

export default function Page() {
  return <MyGaugesPage />;
}
