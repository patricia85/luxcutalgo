import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_DETECTOR_SETTINGS } from './haircutDetector';
import { generatePineScript } from './pineScriptGenerator';

test('generates valid TradingView Pine Script v5 indicator with default settings and colors', () => {
  const code = generatePineScript(DEFAULT_DETECTOR_SETTINGS, 'indicator');

  assert.match(code, /^\/\/@version=5/);
  assert.ok(code.includes('indicator("AurumCut'));
  assert.ok(code.includes('input.string("All", "Haircut Type"'));
  assert.ok(code.includes('input.float(0.85, "Wick / Body Ratio"'));
  assert.ok(code.includes('input.float(2.00, "Min Wick Span ($)"'));
  assert.ok(code.includes('input.float(0.35, "Shaved Tolerance ($)"'));
  assert.ok(code.includes('color.rgb(239, 68, 68)'));   // Upper Wick Red
  assert.ok(code.includes('color.rgb(250, 204, 21)'));  // Lower Wick Yellow
  assert.ok(code.includes('color.rgb(168, 85, 247)'));  // Shaved High Purple
  assert.ok(code.includes('color.rgb(6, 182, 212)'));   // Shaved Low Cyan-Blue
  assert.ok(code.includes('alertcondition('));
  assert.ok(!code.includes('strategy.entry('));
});

test('reflects custom detector settings in Pine Script inputs', () => {
  const code = generatePineScript(
    {
      ...DEFAULT_DETECTOR_SETTINGS,
      mode: 'shaved',
      directionFilter: 'upper',
      wickBodyRatio: 1.45,
      mitigationRule: 'midpoint_touch',
      showMitigated: false,
      showMidpointCE: false,
      stopAtMitigation: false,
    },
    'indicator'
  );

  assert.ok(code.includes('input.string("Shaved", "Haircut Type"'));
  assert.ok(code.includes('input.string("Upper", "Candle Side"'));
  assert.ok(code.includes('input.float(1.45, "Wick / Body Ratio"'));
  assert.ok(code.includes('input.string("50% Equilibrium (CE)", "Mitigation Criteria"'));
  assert.ok(code.includes('input.bool(false, "Show Mitigated Zones"'));
  assert.ok(code.includes('input.bool(false, "50% Midpoint Line (CE)"'));
  assert.ok(code.includes('input.bool(false, "Trim Box at Mitigation"'));
});

test('generates Pine Script v5 strategy without indicator-only alertcondition calls', () => {
  const code = generatePineScript(DEFAULT_DETECTOR_SETTINGS, 'strategy');

  assert.match(code, /^\/\/@version=5/);
  assert.ok(code.includes('strategy("AurumCut'));
  assert.ok(code.includes('strategy.entry("Haircut Long", strategy.long)'));
  assert.ok(code.includes('strategy.entry("Haircut Short", strategy.short)'));
  assert.ok(code.includes('strategy.exit('));
  assert.ok(!code.includes('alertcondition('));
});

test('avoids multi-line function calls that violate Pine Script v5 4-space continuation rules', () => {
  for (const kind of ['indicator', 'strategy'] as const) {
    const lines = generatePineScript(DEFAULT_DETECTOR_SETTINGS, kind).split('\n');
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('//')) continue;
      // Every non-comment statement line must have balanced parentheses so Pine Script
      // never hits "end of line without line continuation".
      const opens = (trimmed.match(/\(/g) || []).length;
      const closes = (trimmed.match(/\)/g) || []).length;
      assert.equal(opens, closes, `Unbalanced parens in ${kind} line: ${trimmed}`);
    }
  }
});
