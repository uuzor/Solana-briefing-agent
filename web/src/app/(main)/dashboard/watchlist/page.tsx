import Link from "next/link";

import { PAGE, PageTitle, primaryButton } from "@/app/(main)/dashboard/_components/page-chrome";
import { SearchPanel } from "@/app/(main)/dashboard/_components/tail-brief/search-panel";
import { WatchlistPanel } from "@/app/(main)/dashboard/_components/tail-brief/watchlist-panel";

export default function Page() {
  return (
    <div className={PAGE}>
      <PageTitle
        title="Watchlist"
        description="The tokens Tail Brief follows for you. Add any Solana ticker, then create a brief with citations for every number."
        actions={
          <Link href="/dashboard/briefs" className={primaryButton}>
            Create brief
          </Link>
        }
      />

      <div className="mt-6 grid gap-8 xl:grid-cols-[minmax(0,1fr)_26rem]">
        <WatchlistPanel />
        <aside className="min-w-0 rounded-xl bg-card p-4 ring-1 ring-border/70 xl:sticky xl:top-6 xl:self-start">
          <h2 className="font-medium text-[14px]">Add a token</h2>
          <p className="mt-1 text-[12.5px] leading-5 text-muted-foreground">
            Search by ticker. Tail Brief resolves the Solana mint, then enriches the row with a live CoinGecko price.
          </p>
          <div className="mt-4">
            <SearchPanel compact />
          </div>
        </aside>
      </div>
    </div>
  );
}
