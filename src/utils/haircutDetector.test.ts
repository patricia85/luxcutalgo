import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_DETECTOR_SETTINGS,
  computeZoneStats,
  detectHaircutZones,
} from './haircutDetector';
import { getXauUsdDataset } from './xauusdData';
import type { Candle } from '../types/chart';

test('detects upper wick haircut and marks mitigation on later breakout candle', () => {
  const candles: Candle[] = [
    { id: 0, time: '2026-11-26 10:00', timestamp: 1000, open: 2670, high: 2672, low: 2669, close: 2671 },
    // Huge upper wick: body = 1 (2671 -> 2670), upperWick = 5 (2671 -> 2676)
    { id: 1, time: '2026-11-26 11:00', timestamp: 4600, open: 2671, high: 2676, low: 2669.5, close: 2670 },
    // Inside candle: does not mitigate
    { id: 2, time: '2026-11-26 12:00', timestamp: 8200, open: 2670, high: 2673, low: 2669, close: 2672 },
    // Mitigates upper wick zone (high 2677 >= 2676)
    { id: 3, time: '2026-11-26 13:00', timestamp: 11800, open: 2672, high: 2677, low: 2671.5, close: 2675 },
  ];

  const zones = detectHaircutZones(candles, {
    ...DEFAULT_DETECTOR_SETTINGS,
    mode: 'wick',
    wickBodyRatio: 1.0,
    minWickDollars: 2.0,
    mitigationRule: 'full_fill',
  });

  assert.equal(zones.length, 1);
  assert.equal(zones[0].kind, 'wick_upper');
  assert.equal(zones[0].priceLow, 2671);
  assert.equal(zones[0].priceHigh, 2676);
  assert.equal(zones[0].midpoint, 2673.5);
  assert.equal(zones[0].mitigated, true);
  assert.equal(zones[0].mitigatedIndex, 3);
});

test('detects shaved low bullish candle and leaves unmitigated when price stays above', () => {
  const candles: Candle[] = [
    // Shaved low bullish: open=2660, low=2659.9 (0.10 wick <= 0.35), close=2666, high=2667
    { id: 0, time: '2026-11-26 10:00', timestamp: 1000, open: 2660, high: 2667, low: 2659.9, close: 2666 },
    { id: 1, time: '2026-11-26 11:00', timestamp: 4600, open: 2666, high: 2670, low: 2664, close: 2669 },
  ];

  const zones = detectHaircutZones(candles, {
    ...DEFAULT_DETECTOR_SETTINGS,
    mode: 'shaved',
    shavedToleranceDollars: 0.35,
    minShavedRangeDollars: 3.0,
  });

  assert.equal(zones.length, 1);
  assert.equal(zones[0].kind, 'shaved_low');
  assert.equal(zones[0].mitigated, false);
  assert.equal(zones[0].priceLow, 2659.9);
});

test('midpoint mitigation rule marks zone mitigated at 50% CE touch', () => {
  const candles: Candle[] = [
    // Lower wick: low 2650, bodyBottom 2660 -> midpoint 2655
    { id: 0, time: '2026-11-26 10:00', timestamp: 1000, open: 2660, high: 2662, low: 2650, close: 2661 },
    // Dips to 2654 (touches midpoint 2655, not full fill 2650)
    { id: 1, time: '2026-11-26 11:00', timestamp: 4600, open: 2661, high: 2662, low: 2654, close: 2659 },
  ];

  const fullZones = detectHaircutZones(candles, {
    ...DEFAULT_DETECTOR_SETTINGS,
    mode: 'wick',
    mitigationRule: 'full_fill',
  });
  const fullOrigin = fullZones.find((z) => z.candleIndex === 0);
  assert.ok(fullOrigin);
  assert.equal(fullOrigin.mitigated, false);

  const ceZones = detectHaircutZones(candles, {
    ...DEFAULT_DETECTOR_SETTINGS,
    mode: 'wick',
    mitigationRule: 'midpoint_touch',
  });
  const ceOrigin = ceZones.find((z) => z.candleIndex === 0);
  assert.ok(ceOrigin);
  assert.equal(ceOrigin.mitigated, true);
  assert.equal(ceOrigin.mitigatedIndex, 1);
});

test('default XAU/USD 1H dataset produces active and mitigated haircut zones', () => {
  const candles = getXauUsdDataset('1H');
  const zones = detectHaircutZones(candles, DEFAULT_DETECTOR_SETTINGS);
  const stats = computeZoneStats(zones);

  assert.equal(candles.length, 84);
  assert.ok(stats.total >= 10, `expected >= 10 zones, got ${stats.total}`);
  assert.ok(stats.active >= 1, 'expected at least 1 active unmitigated zone');
  assert.ok(stats.mitigated >= 1, 'expected at least 1 mitigated zone');
});
