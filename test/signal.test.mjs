// Signal unit tests (node --test). Pure logic, no network, no funds.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emaSeries, evaluateSignal } from '../src/signal.mjs';

test('emaSeries tracks a flat series', () => {
  const out = emaSeries(Array(50).fill(100), 15);
  assert.equal(out.length, 50);
  assert.ok(Math.abs(out.at(-1) - 100) < 1e-9);
});

test('insufficient history holds with reason', () => {
  const s = evaluateSignal([100, 101, 102]);
  assert.equal(s.action, 'HOLD');
  assert.match(s.reason, /insufficient history: 3\/90/);
});

test('sustained uptrend buys risk', () => {
  const prices = Array.from({ length: 120 }, (_, i) => 100 * (1.002 ** i));
  const s = evaluateSignal(prices);
  assert.equal(s.action, 'BUY_RISK');
  assert.ok(s.gapBps >= 30);
});

test('sustained downtrend sells to stable', () => {
  const prices = Array.from({ length: 120 }, (_, i) => 100 * (0.998 ** i));
  const s = evaluateSignal(prices);
  assert.equal(s.action, 'SELL_TO_STABLE');
  assert.ok(s.gapBps <= -30);
});

test('flat market stays in band', () => {
  const s = evaluateSignal(Array(120).fill(100));
  assert.equal(s.action, 'HOLD');
  assert.ok(Math.abs(s.gapBps) < 30);
});
