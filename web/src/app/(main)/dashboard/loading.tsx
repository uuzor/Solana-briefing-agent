import { PAGE } from "@/app/(main)/dashboard/_components/page-chrome";
import { Skeleton } from "@/components/ui/skeleton";

/** One skeleton for every page: the title, a row of stats and a list, inside the sheet. */
export default function Loading() {
  return (
    <div role="status" aria-busy="true" aria-label="Loading page" className={PAGE}>
      <Skeleton className="h-7 w-56 rounded-md" />
      <Skeleton className="mt-2.5 h-4 w-80 max-w-full rounded-md" />
      <div className="mt-7 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {["a", "b", "c", "d"].map((key) => (
          <Skeleton key={key} className="h-24 rounded-xl" />
        ))}
      </div>
      <div className="mt-7 flex flex-col gap-2">
        {["a", "b", "c", "d", "e", "f"].map((key) => (
          <Skeleton key={key} className="h-9 rounded-md" />
        ))}
      </div>
    </div>
  );
}
