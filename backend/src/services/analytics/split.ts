import type { StrategySummary, StrategyTrade } from '@tail-brief/shared';
import { maxDrawdownPct } from './stats';

export function summarizeTrades(
  trades: StrategyTrade[],
  initialCapitalUsd: number,
  finalEquityUsd: number,
): StrategySummary {
  const wins = trades.filter((trade) => trade.pnlUsd > 0);
  const losses = trades.filter((trade) => trade.pnlUsd < 0);
  const grossProfit = wins.reduce((sum, trade) => sum + trade.pnlUsd, 0);
  const grossLoss = Math.abs(losses.reduce((sum, trade) => sum + trade.pnlUsd, 0));
  const equity = [initialCapitalUsd, ...trades.map((trade) => trade.equityAfterUsd)];
  return {
    trades: trades.length,
    winRatePct: trades.length ? (wins.length / trades.length) * 100 : 0,
    finalEquityUsd,
    totalReturnPct: initialCapitalUsd > 0 ? (finalEquityUsd / initialCapitalUsd - 1) * 100 : 0,
    maxDrawdownPct: maxDrawdownPct(equity),
    liquidations: trades.filter((trade) => trade.exitReason === 'liquidation').length,
    profitFactor: grossLoss > 0 ? grossProfit / grossLoss : grossProfit > 0 ? null : 0,
  };
}

export function splitTrades(
  trades: StrategyTrade[],
  midpointMs: number,
  initialCapitalUsd: number,
): { train: StrategySummary; test: StrategySummary } {
  const train = trades.filter((trade) => Date.parse(trade.entryAt) < midpointMs);
  const test = trades.filter((trade) => Date.parse(trade.entryAt) >= midpointMs);
  const trainFinal = train.length ? train[train.length - 1].equityAfterUsd : initialCapitalUsd;
  const testInitial = trainFinal;
  const testFinal = test.length ? test[test.length - 1].equityAfterUsd : testInitial;
  return {
    train: summarizeTrades(train, initialCapitalUsd, trainFinal),
    test: summarizeTrades(test, testInitial, testFinal),
  };
}
