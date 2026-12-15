import type { ReactNode } from "react";

import { cn } from "cn";

import { ground, sheet } from "@/app/(main)/dashboard/_components/page-chrome";
import { ShellProvider } from "@/app/(main)/dashboard/_components/shell/shell-context";
import { Sidebar } from "@/app/(main)/dashboard/_components/shell/sidebar";
import { TopBar } from "@/app/(main)/dashboard/_components/shell/top-bar";

/**
 * The app shell (Panelo Pro): grey ground, the App Sidebar card on the left, the top bar,
 * and every page rendered into one white inset sheet that scrolls on its own.
 *
 * It reads nothing per request (the sidebar's folded state is a pre-paint preference), so
 * every page is static and links prefetch the whole page: navigation swaps instantly.
 */
export default function DashboardLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <ShellProvider>
      <div className={cn("flex h-svh w-full overflow-hidden text-foreground", ground)}>
        <Sidebar />
        <div className="flex min-w-0 flex-1 flex-col">
          <TopBar />
          <div className={sheet}>
            <div id="page-scroll" className="h-full overflow-y-auto">
              {children}
            </div>
          </div>
        </div>
      </div>
    </ShellProvider>
  );
}
