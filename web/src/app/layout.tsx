import type { ReactNode } from "react";

import { cn } from "cn";
import type { Metadata } from "next";

import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { APP_CONFIG } from "@/config/app-config";
import { FONT_VARIABLES } from "@/lib/fonts/registry";
import { PreferenceBootScript } from "@/lib/preferences/boot-script";
import { DEFAULT_SETTINGS, SETTING_NAMES, SETTINGS } from "@/lib/preferences/settings";

import "./globals.css";

export const metadata: Metadata = {
  title: APP_CONFIG.meta.title,
  description: APP_CONFIG.meta.description,
};

/** The server always renders the defaults; the boot script swaps in saved values before paint. */
const settingAttributes = Object.fromEntries(
  SETTING_NAMES.map((name) => [SETTINGS[name].attribute, DEFAULT_SETTINGS[name]]),
);

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    // The boot script rewrites <html> attributes before hydration, hence the warning opt-out.
    <html lang="en" {...settingAttributes} suppressHydrationWarning>
      <head>
        <PreferenceBootScript />
      </head>
      {/* relative: on iOS 26+ Safari, dialog backdrops cover the whole visual viewport (Base UI quick start). */}
      <body className={cn(FONT_VARIABLES, "relative min-h-screen antialiased")}>
        <TooltipProvider>
          {/* isolate: the app is its own stacking context, so Base UI's portalled popups always sit above it. */}
          <div className="isolate">{children}</div>
          <Toaster />
        </TooltipProvider>
      </body>
    </html>
  );
}
