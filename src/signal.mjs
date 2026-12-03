// EMA trend signal for the agent. Cash by default: only act on a clear trend,
// mirroring the risk posture proven in earlier BTC-race bots (fresh code, 3 Dec 2026).
export function emaSeries(prices, period) {
  const k = 2 / (period + 1);
  const out = [];
  let prev = prices[0];
  for (const p of prices) { prev = p * k + prev * (1 - k); out.push(prev); }
  return out;
}
export function evaluateSignal(prices, { fast = 15, slow = 90, thresholdBps = 30 } = {}) {
  if (prices.length < slow) {
    return { action: 'HOLD', reason: `insufficient history: ${prices.length}/${slow} samples`, gapBps: null };
  }
  const f = emaSeries(prices, fast).at(-1);
  const s = emaSeries(prices, slow).at(-1);
  const gapBps = ((f - s) / s) * 10000;
  if (gapBps >= thresholdBps) return { action: 'BUY_RISK', reason: `EMA${fast} is ${gapBps.toFixed(1)}bps above EMA${slow}`, gapBps };
  if (gapBps <= -thresholdBps) return { action: 'SELL_TO_STABLE', reason: `EMA${fast} is ${Math.abs(gapBps).toFixed(1)}bps below EMA${slow}`, gapBps };
  return { action: 'HOLD', reason: `EMA gap ${gapBps.toFixed(1)}bps inside ±${thresholdBps}bps band`, gapBps };
}
