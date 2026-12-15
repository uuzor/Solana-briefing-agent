import { version } from "../../package.json";

/** Product identity, read by metadata, the sidebar header, auth screens and the maintenance page. */
export const APP_CONFIG = {
  name: "CoinDayTime",
  version,
  copyright: `© ${new Date().getFullYear()} CoinDayTime`,
  meta: {
    title: "CoinDayTime · Time-of-day crypto analytics",
    description: "Time-of-day analytics for Solana tokens. Ask in chat, get a deterministic, cited card.",
  },
} as const;
