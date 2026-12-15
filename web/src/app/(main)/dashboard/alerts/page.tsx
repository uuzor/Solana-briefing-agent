import Link from "next/link";

import { Bell, Sparkle } from "@keyline-icons/react";

import { EmptyState, PAGE, PageTitle, primaryButton } from "@/app/(main)/dashboard/_components/page-chrome";

export default function Page() {
  return (
    <div className={PAGE}>
      <PageTitle
        title="Alerts"
        description="Solana-native rules for price, liquidity, holder concentration, mint authority and freeze authority."
        actions={
          <Link href="/dashboard/watchlist" className={primaryButton}>
            <Bell className="size-4" aria-hidden="true" />
            Add a rule
          </Link>
        }
      />
      <div className="mt-6 rounded-xl bg-card ring-1 ring-border/70">
        <EmptyState
          title="No alerts yet"
          description="Alerts are created with a watchlist item. Add a token and choose a rule; the backend worker evaluates it and sends a push when it fires."
          action={
            <Link href="/dashboard/watchlist" className={primaryButton}>
              <Sparkle className="size-4" aria-hidden="true" />
              Open watchlist
            </Link>
          }
        />
      </div>
    </div>
  );
}
