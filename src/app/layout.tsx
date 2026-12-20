import { ReleaseNavigation } from "@/components/release-navigation";
import { controlsEnabled,releaseSnapshot } from "@/modules/release-control/server";
import { releaseCatalogue } from "@/modules/release-control/catalogue";
import { SiteNavigationShell } from "@/components/site-navigation-shell";
import { Suspense } from "react";
import { PageLoading } from "@/components/page-loading";
import { EngagementPreferences } from "@/components/engagement-preferences";
import { serializePublicRuntimeConfiguration } from "@/lib/public-runtime-config";
import "@/components/professional-notifications.css";
import "@/components/taxonomy.css";
import "@/components/professional-activity.css";
import "@/components/commission-control-centre.css";
import { AuthSessionProvider } from "@/components/auth-session";
import { InitialLoadingScreen } from "@/components/initial-loading-screen";
import { publicViewerSignedIn } from "@/lib/public-viewer";
import { jsonLd, publicOrigin } from "@/lib/public-seo";
import { PlatformLabelsProvider } from "@/components/platform-labels";
import { publicLabels } from "@/modules/platform/repository";
import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import { PwaShell } from "@/components/pwa-shell";
import "@/components/pwa.css";
import { SiteFooter } from "@/components/site-footer";
import { ThemeToggle } from "@/components/theme-toggle";
import { themeBootstrap } from "@/lib/theme-preference";
import { appThemeColors } from "@/lib/app-theme-colors";
import "./globals.css";
import "@/components/loading-dots.css";
import "./glohaus-splash.css";
import "./ui-upgrades.css";
import "./theme-compat.css";
import "./customer-polish.css";
import "./site-improvements.css";
import "./design-system.css";
import "./location.css";
import "../components/professional-profile.css";
import "../components/viewport-video.css";
import "../components/professional-policies.css";
import "./visual-refinement.css";
import "./theme-controls.css";
import "@/components/app-icon.css";

export const dynamic = "force-dynamic";


export const metadata: Metadata = {
  metadataBase: new URL("https://www.glohaus.shop"),
  title: {
    default: "GLOHAUS — Beauty, community and bookings",
    template: "%s · GLOHAUS",
  },
  description:
    "Discover, book and get inspired by independent beauty professionals near you.",
  robots: { index: false, follow: false },
  appleWebApp: { capable: true, title: "GLOHAUS", statusBarStyle: "default" },
  icons: { icon: [{ url: "/icon.png", sizes: "64x64", type: "image/png" }], apple: [{ url: "/icons/glohaus-app-apple-180.png", sizes: "180x180", type: "image/png" }] },
};
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: appThemeColors.light },
    { media: "(prefers-color-scheme: dark)", color: appThemeColors.night },
  ],
};
async function PlatformContent({ children }: { children: React.ReactNode }) {
  const [labels, signedIn, releaseAccess] = await Promise.all([
    publicLabels(),
    publicViewerSignedIn(),
    controlsEnabled()?releaseSnapshot(releaseCatalogue.map(f=>f.id)):Promise.resolve({}),
  ]);
  return (
    <AuthSessionProvider initialSignedIn={signedIn}>
      <PlatformLabelsProvider labels={labels}><ReleaseNavigation value={releaseAccess}><SiteNavigationShell>{children}</SiteNavigationShell></ReleaseNavigation></PlatformLabelsProvider>
    </AuthSessionProvider>
  );
}

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  const content = (
    <>
      <a className="skip-link" href="#main">Skip to content</a>
      <Suspense fallback={<PageLoading />}>
        <PlatformContent>{children}</PlatformContent>
      </Suspense>
    </>
  );
  return (
    <html lang="en" data-scroll-behavior="smooth" suppressHydrationWarning>
      <head>
        <script id="glohaus-public-configuration" type="application/json" nonce={nonce} dangerouslySetInnerHTML={{ __html: serializePublicRuntimeConfiguration() }} />
        <script
          id="glohaus-theme-bootstrap"
          nonce={nonce}
          dangerouslySetInnerHTML={{ __html: themeBootstrap }}
        />
      </head>
      <body>
        <script
          type="application/ld+json"
          nonce={nonce}
          dangerouslySetInnerHTML={{
            __html: jsonLd({
              "@context": "https://schema.org",
              "@type": "WebSite",
              name: "GLOHAUS",
              url: publicOrigin,
              description:
                "Find and book independent beauty professionals near you.",
            }),
          }}
        />
        {content}
        <InitialLoadingScreen />
        <script nonce={nonce} dangerouslySetInnerHTML={{ __html: `window.setTimeout(function(){document.querySelector(".glohaus-intro")?.classList.add("is-timed-out")}, 6000);` }} />
        <noscript><style nonce={nonce}>{`.glohaus-intro { display: none !important; }`}</style></noscript>
        <PwaShell />
        <SiteFooter />
        <ThemeToggle />
        <EngagementPreferences />
      </body>
    </html>
  );
}
