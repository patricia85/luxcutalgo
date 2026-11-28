import test from 'node:test';
import assert from 'node:assert/strict';
import {
  mapBrokerTimeframe,
  normalizeMetaApiCandles,
  normalizeOandaCandles,
} from './brokerFeed';

test('maps timeframes to OANDA and MetaApi granularities accurately', () => {
  assert.equal(mapBrokerTimeframe('oanda', '15m'), 'M15');
  assert.equal(mapBrokerTimeframe('oanda', '1H'), 'H1');
  assert.equal(mapBrokerTimeframe('oanda', '4H'), 'H4');
  assert.equal(mapBrokerTimeframe('oanda', '1D'), 'D');

  assert.equal(mapBrokerTimeframe('metaapi', '15m'), '15m');
  assert.equal(mapBrokerTimeframe('metaapi', '1H'), '1h');
  assert.equal(mapBrokerTimeframe('metaapi', '4H'), '4h');
  assert.equal(mapBrokerTimeframe('metaapi', '1D'), '1d');
});

test('normalizes OANDA v20 mid candles into AurumCut Candle format', () => {
  const candles = normalizeOandaCandles([
    {
      complete: true,
      volume: 3120,
      time: '2026-11-26T10:00:00.000000000Z',
      mid: { o: '2676.800', h: '2686.500', l: '2676.200', c: '2678.400' },
    },
    {
      // invalid row should be skipped safely
      complete: true,
      time: '2026-11-26T11:00:00Z',
      mid: { o: 'bad', h: '2680', l: '2675', c: '2678' },
    },
  ]);

  assert.equal(candles.length, 1);
  assert.equal(candles[0].time, '2026-11-26 10:00');
  assert.equal(candles[0].open, 2676.8);
  assert.equal(candles[0].high, 2686.5);
  assert.equal(candles[0].low, 2676.2);
  assert.equal(candles[0].close, 2678.4);
  assert.equal(candles[0].volume, 3120);
});

test('normalizes MetaApi MT4/MT5 candles with tickVolume', () => {
  const candles = normalizeMetaApiCandles([
    {
      time: '2026-11-26T14:00:00.000Z',
      open: 2680.1,
      high: 2685.4,
      low: 2679.5,
      close: 2684.2,
      tickVolume: 1850,
    },
  ]);

  assert.equal(candles.length, 1);
  assert.equal(candles[0].time, '2026-11-26 14:00');
  assert.equal(candles[0].close, 2684.2);
  assert.equal(candles[0].volume, 1850);
});
