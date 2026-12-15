import { PAGE, PageTitle } from "@/app/(main)/dashboard/_components/page-chrome";

import { ChatShell } from "./_components/chat-shell";

export default function Page() {
  return (
    <div className={PAGE}>
      <PageTitle
        title="CoinDayTime"
        description="Ask what time does to price. The assistant runs deterministic CoinGecko OHLCV analytics and returns a cited card, not an opinion."
      />
      <div className="mt-6">
        <ChatShell />
      </div>
    </div>
  );
}
