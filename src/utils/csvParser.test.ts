import test from 'node:test';
import assert from 'node:assert/strict';
import { parseOhlcInput } from './csvParser';

test('parses standard TradingView CSV export', () => {
  const csv = [
    'time,open,high,low,close,Volume',
    '2026-11-26 08:00,2670.50,2678.20,2669.10,2672.00,1200',
    '2026-11-26 09:00,2672.00,2675.00,2664.00,2674.50,1850',
    '2026-11-26 10:00,2674.50,2680.10,2674.30,2679.80,2100',
  ].join('\n');

  const res = parseOhlcInput(csv);
  assert.equal(res.error, undefined);
  assert.equal(res.candles.length, 3);
  assert.equal(res.candles[1].low, 2664.0);
  assert.equal(res.candles[2].close, 2679.8);
});

test('rejects empty or invalid CSV with actionable error', () => {
  const emptyRes = parseOhlcInput('   ');
  assert.ok(emptyRes.error);
  assert.equal(emptyRes.candles.length, 0);

  const badHeader = parseOhlcInput('foo,bar,baz\n1,2,3');
  assert.ok(badHeader.error);
});

test('parses JSON OHLC array', () => {
  const json = JSON.stringify([
    { time: '2026-11-26 08:00', open: 2670, high: 2675, low: 2668, close: 2674 },
    { time: '2026-11-26 09:00', open: 2674, high: 2679, low: 2673, close: 2678 },
    { time: '2026-11-26 10:00', open: 2678, high: 2682, low: 2677, close: 2680 },
  ]);

  const res = parseOhlcInput(json);
  assert.equal(res.error, undefined);
  assert.equal(res.candles.length, 3);
});
