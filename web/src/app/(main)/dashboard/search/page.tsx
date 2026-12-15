import { Suspense } from "react";

import { PAGE, PageTitle } from "@/app/(main)/dashboard/_components/page-chrome";
import { SearchPageClient } from "@/app/(main)/dashboard/_components/tail-brief/search-page-client";

export default function Page() {
  return (
    <div className={PAGE}>
      <PageTitle
        title="Search the long tail"
        description="Find a Solana token by ticker or name. Watch it, then let Tail Brief build a cited brief around it."
      />
      <div className="mt-6 max-w-3xl">
        <Suspense fallback={<div className="h-11 animate-pulse rounded-lg bg-foreground/[0.04]" />}>
          <SearchPageClient />
        </Suspense>
      </div>
    </div>
  );
}
