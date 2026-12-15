import { Suspense } from "react";

import { Analytics, AnalyticsBody } from "./_components/analytics";

/** `?view=activity` opens the Activity tab (the sidebar links both views); anything else opens Sales. */
export default function AnalyticsPage() {
  return (
    // The fallback is the same screen with an empty query, so the page is never blank.
    <Suspense fallback={<AnalyticsBody />}>
      <Analytics />
    </Suspense>
  );
}
