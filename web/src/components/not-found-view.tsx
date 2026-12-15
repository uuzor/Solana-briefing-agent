import Link from "next/link";

import { ArrowRight } from "@keyline-icons/react";
import { cn } from "cn";

import { ground, pill, primaryButton } from "@/app/(main)/dashboard/_components/page-chrome";
import { sidebarItems } from "@/navigation/sidebar/sidebar-items";

const destinations = sidebarItems.flatMap((section) => section.items);

/** The app-level 404: two quiet lines on the ground, the pages as pills, one way home. */
export function NotFoundView() {
  return (
    <main className={cn("grid min-h-dvh place-items-center p-6 text-foreground", ground)}>
      <div className="flex max-w-md flex-col items-center gap-1 text-center">
        <p className="font-mono text-[12px] text-muted-foreground">404</p>
        <h1 className="font-semibold text-[22px] leading-7 tracking-tight">We can&apos;t find that page</h1>
        <p className="text-[13.5px] text-muted-foreground">The link may be broken, or the page may have moved.</p>
        <nav aria-label="Pages" className="mt-5 flex flex-wrap justify-center gap-1.5">
          {destinations.map((item) => (
            <Link key={item.id} href={item.url} className={pill}>
              <item.icon className="size-3.5" aria-hidden="true" />
              {item.title}
            </Link>
          ))}
        </nav>
        <Link href="/dashboard/default" className={cn(primaryButton, "mt-5")}>
          Go to Overview
          <ArrowRight aria-hidden="true" />
        </Link>
      </div>
    </main>
  );
}
