import {
  ANALYTICS_ENGINE_VERSION,
  canonicalRequest,
  type AnalyticsCacheMeta,
  type StrategyResult,
  type StrategyRule,
  type StrategyTrade,
} from '@tail-brief/shared';
import type { AppContext } from '../../context';
import type { OhlcvCandle } from '../history';
import { TIMEFRAME_SECONDS } from '../history';
import { aggregateWindow, bucketByLocalDay, findCandleAtMinute, type DayBucket } from './buckets';
import { buyHoldUsd, randomEntryEquity } from './baselines';
import { loadCandles } from './candles';
import { buildDataQuality } from './dataQuality';
import { splitTrades, summarizeTrades } from './split';
import { bootstrapMeanCI, hashSeed, round } from './stats';

interface EntryPlan {
  trigger: OhlcvCandle;
  entryIndex: number;
}

function conditionMet(
  rule: StrategyRule,
  days: Map<string, DayBucket>,
  dates: string[],
  dayIndex: number,
): OhlcvCandle | undefined {
  const day = days.get(dates[dayIndex]);
  if (!day) return undefined;
  const condition = rule.condition;
  if (condition.type === 'day_of_week') {
    if (!condition.days.includes(day.weekday)) return undefined;
    return day.candles[0];
  }
  if (condition.type === 'pct_move') {
    const aggregate = aggregateWindow(day, condition.window, rule.tz, rule.timeframe);
    if (!aggregate.complete || aggregate.returnPct === null) return undefined;
    const met = condition.operator === '<'
      ? aggregate.returnPct < condition.thresholdPct
      : aggregate.returnPct > condition.thresholdPct;
    return met ? aggregate.candles[aggregate.candles.length - 1] : undefined;
  }
  const at = findCandleAtMinute(day, condition.atMinute, rule.tz);
  if (!at) return undefined;
  let vsDay = day;
  if (condition.vsMinute > condition.atMinute) {
    const previous = dates[dayIndex - 1];
    if (!previous) return undefined;
    vsDay = days.get(previous)!;
  }
  const vs = findCandleAtMinute(vsDay, condition.vsMinute, rule.tz);
  if (!vs || vs.close <= 0) return undefined;
  const tolerance = 1 + condition.offsetPct / 100;
  const left = at.close;
  const right = vs.close * tolerance;
  const met =
    condition.operator === '<' ? left < right
      : condition.operator === '>' ? left > right
        : condition.operator === '<=' ? left <= right
          : left >= right;
  return met ? at : undefined;
}

function planEntry(candles: OhlcvCandle[], trigger: OhlcvCandle): EntryPlan | undefined {
  const index = candles.findIndex((candle) => candle.ts === trigger.ts);
  if (index < 0 || index + 1 >= candles.length) return undefined;
  return { trigger, entryIndex: index + 1 };
}

function exitPriceFor(
  rule: StrategyRule,
  candles: OhlcvCandle[],
  entryIndex: number,
  holdCandles: number,
): { price: number; at: OhlcvCandle; reason: StrategyTrade['exitReason'] } {
  const action = rule.action;
  const entry = candles[entryIndex];
  const endIndex = Math.min(candles.length - 1, entryIndex + holdCandles - 1);
  const liquidationMove = Math.max(0.0001, 1 / action.leverage - action.maintenanceMarginPct / 100);
  const stop = action.stopLossPct !== null ? action.stopLossPct / 100 : null;
  const target = action.takeProfitPct !== null ? action.takeProfitPct / 100 : null;

  for (let i = entryIndex; i <= endIndex; i += 1) {
    const candle = candles[i];
    if (action.side === 'long') {
      if (stop !== null && candle.low <= entry.open * (1 - stop)) {
        return { price: entry.open * (1 - stop), at: candle, reason: 'stop' };
      }
      if (candle.low <= entry.open * (1 - liquidationMove)) {
        return { price: entry.open * (1 - liquidationMove), at: candle, reason: 'liquidation' };
      }
      if (target !== null && candle.high >= entry.open * (1 + target)) {
        return { price: entry.open * (1 + target), at: candle, reason: 'target' };
      }
    } else {
      if (stop !== null && candle.high >= entry.open * (1 + stop)) {
        return { price: entry.open * (1 + stop), at: candle, reason: 'stop' };
      }
      if (candle.high >= entry.open * (1 + liquidationMove)) {
        return { price: entry.open * (1 + liquidationMove), at: candle, reason: 'liquidation' };
      }
      if (target !== null && candle.low <= entry.open * (1 - target)) {
        return { price: entry.open * (1 - target), at: candle, reason: 'target' };
      }
    }
  }
  const last = candles[endIndex];
  return { price: last.close, at: last, reason: endIndex === candles.length - 1 ? 'end' : 'hold' };
}

export async function runStrategy(
  ctx: AppContext,
  rule: StrategyRule,
  cache: AnalyticsCacheMeta,
): Promise<StrategyResult> {
  const loaded = await loadCandles(
    ctx,
    rule.network,
    rule.address,
    rule.timeframe,
    rule.from,
    rule.to,
  );
  const candles = loaded.candles;
  const days = bucketByLocalDay(candles, rule.tz);
  const dates = [...days.keys()].sort();
  const tfMinutes = TIMEFRAME_SECONDS[rule.timeframe] / 60;
  const holdCandles = Math.max(1, Math.ceil(rule.action.holdMinutes / tfMinutes));
  const notional = rule.capitalUsd * rule.action.leverage;
  const feeRate = rule.action.feeBps / 10_000;
  const slipRate = rule.action.slippageBps / 10_000;
  const trades: StrategyTrade[] = [];
  let equity = rule.capitalUsd;
  let lastExitTs = 0;

  for (let dayIndex = 0; dayIndex < dates.length; dayIndex += 1) {
    const trigger = conditionMet(rule, days, dates, dayIndex);
    if (!trigger || trigger.ts <= lastExitTs) continue;
    const plan = planEntry(candles, trigger);
    if (!plan) continue;
    const entryCandle = candles[plan.entryIndex];
    if (entryCandle.ts <= lastExitTs) continue;
    const side = rule.action.side === 'long' ? 1 : -1;
    const entryPrice = entryCandle.open * (1 + side * slipRate);
    const exit = exitPriceFor(rule, candles, plan.entryIndex, holdCandles);
    const rawExit = exit.price;
    const exitPrice = rawExit * (1 - side * slipRate);
    const priceMove = entryPrice > 0 ? exitPrice / entryPrice - 1 : 0;
    const fees = notional * feeRate * 2;
    let pnl = notional * priceMove * side - fees;
    if (exit.reason === 'liquidation') pnl = -equity;
    equity = Math.max(0, equity + pnl);
    trades.push({
      entryAt: new Date(entryCandle.ts * 1000).toISOString(),
      exitAt: new Date(exit.at.ts * 1000).toISOString(),
      side: rule.action.side,
      entryPrice: round(entryPrice, 8),
      exitPrice: round(exitPrice, 8),
      pnlUsd: round(pnl, 4),
      pnlPct: round((pnl / rule.capitalUsd) * 100, 4),
      exitReason: exit.reason,
      equityAfterUsd: round(equity, 4),
    });
    lastExitTs = exit.at.ts;
    if (equity <= 0) break;
  }

  const summary = summarizeTrades(trades, rule.capitalUsd, equity);
  const midpoint = (Date.parse(rule.from) + Date.parse(rule.to)) / 2;
  const split = trades.length >= 4 ? splitTrades(trades, midpoint, rule.capitalUsd) : undefined;
  const seed = hashSeed(canonicalRequest(rule));
  const confidence = bootstrapMeanCI(trades.map((trade) => trade.pnlPct), seed);
  const randomBaseline = randomEntryEquity(
    candles,
    holdCandles,
    rule.capitalUsd,
    rule.action.leverage,
    rule.action.side,
    seed + 11,
  );
  const dataQuality = buildDataQuality({
    timeframe: rule.timeframe,
    candles: candles.length,
    expectedCandles: loaded.dataQuality.expectedCandles,
    excludedDays: 0,
    firstCandle: loaded.dataQuality.firstCandle,
    lastCandle: loaded.dataQuality.lastCandle,
  });

  return {
    engineVersion: ANALYTICS_ENGINE_VERSION,
    cache,
    rule,
    trades,
    equityCurve: [
      { t: rule.from, equityUsd: rule.capitalUsd },
      ...trades.map((trade) => ({ t: trade.exitAt, equityUsd: trade.equityAfterUsd })),
    ],
    summary,
    baselines: {
      buyHoldUsd: round(buyHoldUsd(candles, rule.capitalUsd), 2),
      randomEntryMeanUsd: round(randomBaseline.meanUsd, 2),
      randomEntryP95Usd: round(randomBaseline.p95Usd, 2),
    },
    split,
    confidence,
    dataQuality,
    caveats: [
      'Simulated on spot candles; funding and borrow costs are ignored.',
      `Liquidation is synthetic at ${rule.action.maintenanceMarginPct}% maintenance margin.`,
      'Fees and slippage are applied on entry and exit.',
      'Past performance is not predictive; check the confidence range and baseline.',
    ],
    citations: [loaded.citation],
    attribution: 'Data by CoinGecko API',
    asOf: new Date().toISOString(),
  };
}
