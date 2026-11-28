import test from 'node:test';
import assert from 'node:assert/strict';
import { getXauUsdDataset } from './xauusdData';
import { DEFAULT_RMS_SETTINGS, runRmsPullbackStrategy } from './rmsPullbackEngine';
import type { Candle } from '../types/chart';

test('runs RMS Pullback Trend on XAU/USD 1H dataset without NaN values', () => {
  const candles = getXauUsdDataset('1H');
  const res = runRmsPullbackStrategy(candles, DEFAULT_RMS_SETTINGS);

  assert.equal(res.bars.length, candles.length);
  assert.ok(res.summary.lastBar !== null);
  assert.ok(Number.isFinite(res.summary.finalEquity));
  assert.ok(Number.isFinite(res.summary.maxDrawdownPct));
});

test('fixed loBand mode ratchets upward during rising uptrend unlike original prevUp typo', () => {
  // Build a steady rising trend after warm-up so rawLo climbs cleanly
  const candles: Candle[] = [];
  let price = 2650;
  for (let i = 0; i < 45; i++) {
    const step = i < 20 ? 0.1 : 1.8;
    const o = price;
    const c = price + step;
    candles.push({
      id: i,
      time: `2026-11-25 ${String(i % 24).padStart(2, '0')}:00`,
      timestamp: 1764000000 + i * 3600,
      open: o,
      high: Math.max(o, c) + 0.6,
      low: Math.min(o, c) - 0.5,
      close: c,
      volume: 2000,
    });
    price = c;
  }

  const fixed = runRmsPullbackStrategy(candles, {
    ...DEFAULT_RMS_SETTINGS,
    ratchetMode: 'fixed_loBand',
  });
  const orig = runRmsPullbackStrategy(candles, {
    ...DEFAULT_RMS_SETTINGS,
    ratchetMode: 'original',
  });

  const lastFixedLo = fixed.bars[fixed.bars.length - 1].loBand ?? 0;
  const lastOrigLo = orig.bars[orig.bars.length - 1].loBand ?? 0;
  assert.ok(
    lastFixedLo > lastOrigLo,
    `Expected fixed loBand (${lastFixedLo}) to ratchet higher than original (${lastOrigLo})`
  );
});

test('respects Long Only and Short Only direction filters', () => {
  const candles = getXauUsdDataset('1H');
  const longOnly = runRmsPullbackStrategy(candles, {
    ...DEFAULT_RMS_SETTINGS,
    dirMode: 'Long Only',
  });
  const shortOnly = runRmsPullbackStrategy(candles, {
    ...DEFAULT_RMS_SETTINGS,
    dirMode: 'Short Only',
  });

  assert.equal(longOnly.trades.some((t) => t.side === 'SHORT'), false);
  assert.equal(shortOnly.trades.some((t) => t.side === 'LONG'), false);
});
