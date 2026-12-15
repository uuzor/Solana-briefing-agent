import { PAGE, PageTitle } from "@/app/(main)/dashboard/_components/page-chrome";
import { BriefPanel } from "@/app/(main)/dashboard/_components/tail-brief/brief-panel";

export default function Page() {
  return (
    <div className={PAGE}>
      <PageTitle
        title="Briefs"
        description="A wallet-aware briefing with a citation for every number. Generated on demand from CoinGecko data."
      />
      <BriefPanel />
    </div>
  );
}
