import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { Main, OffMap, OnGauge } from "@/components/Chrome";
import OfficialStrip from "@/components/OfficialStrip";
import Nav from "@/components/Nav";
import ThemeButton from "@/components/ThemeButton";
import { SITE_NAME } from "@/lib/seo";
import { FEEDBACK_URL, SITE_URL } from "@/lib/site";
import { THEME_SCRIPT } from "@/lib/theme";
import "./globals.css";

export const metadata: Metadata = {
  // No canonical here: "Page not found" would inherit it.
  metadataBase: new URL(SITE_URL),
  title: { default: SITE_NAME, template: `%s · ${SITE_NAME}` },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#1c1e21" },
  ],
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en-GB" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} /></head>
      <body>
        <a className="skip" href="#main">Skip to content</a>
        <header className="site">
          <div className="wrap">
            <Link href="/" className="brand"><span aria-hidden="true">≋ </span>River Level Outlook</Link>
            <Nav />
            <ThemeButton />
          </div>
        </header>
        <OnGauge><aside className="strip" aria-label="Official warnings">
          <OfficialStrip>
            <b>Not a flood warning</b> ·{" "}
            <a href="https://check-for-flooding.service.gov.uk/">Official warnings on GOV.UK ›</a>
            <span className="wide-only"> · Floodline <a href="tel:03459881188">0345 988 1188</a></span>
          </OfficialStrip>
        </aside></OnGauge>
        <Main>{children}</Main>
        <OffMap><footer className="site">
          <div className="wrap">
            <p><Link href="/rivers">Rivers A to Z</Link> · <Link href="/about#sources">Sources and privacy ›</Link>
              {FEEDBACK_URL && <> · <a href={FEEDBACK_URL}>Send feedback</a></>}</p>
          </div>
        </footer></OffMap>
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  );
}
