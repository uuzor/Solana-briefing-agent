import Link from "next/link";

import { PAGE, PageTitle, primaryButton, statCard } from "@/app/(main)/dashboard/_components/page-chrome";

const ROWS = [
  ["Plan", "Pro · 100 brief credits / 30 days"],
  ["Billing", "USDC on Solana"],
  ["Data", "CoinGecko Pro API"],
  ["Wallet", "Read-only Solana address"],
  ["Citations", "Every metric keeps its endpoint, params, timestamp and response hash"],
] as const;

export default function Page() {
  return (
    <div className={PAGE}>
      <PageTitle
        title="Settings"
        description="Billing, wallet connection and the data contract behind every brief."
        actions={
          <Link href="/dashboard/briefs" className={primaryButton}>
            Back to briefs
          </Link>
        }
      />
      <div className={`${statCard} mt-6 max-w-2xl`}>
        <dl className="flex flex-col">
          {ROWS.map(([label, value]) => (
            <div
              key={label}
              className="grid grid-cols-[7rem_minmax(0,1fr)] gap-3 border-border/60 border-b py-3 text-[13px] last:border-0"
            >
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="font-medium">{value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}
