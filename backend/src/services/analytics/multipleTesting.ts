export interface AdjustedSignificance {
  rawPValue: number;
  adjustedPValue: number;
  tests: number;
  alpha: number;
  significant: boolean;
}

/** Bonferroni correction for scanning N windows or rules. */
export function bonferroni(rawPValue: number, tests: number, alpha = 0.05): AdjustedSignificance {
  const adjustedPValue = Math.min(1, rawPValue * Math.max(1, tests));
  return {
    rawPValue,
    adjustedPValue,
    tests,
    alpha,
    significant: adjustedPValue <= alpha,
  };
}

/** Expected best-of-N result under the null, useful for "is this just noise?" */
export function expectedBestOfNoise(perTestP95Pct: number, tests: number): number {
  if (tests <= 1) return perTestP95Pct;
  return perTestP95Pct * Math.sqrt(Math.log(Math.max(2, tests)));
}
