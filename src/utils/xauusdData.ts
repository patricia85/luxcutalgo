import type { Candle, Timeframe } from '../types/chart';

function formatTimestamp(unixSec: number, tf: Timeframe): string {
  const d = new Date(unixSec * 1000);
  const yyyy = d.getUTCFullYear();
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(d.getUTCDate()).padStart(2, '0');
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const min = String(d.getUTCMinutes()).padStart(2, '0');
  if (tf === '1D') {
    return `${yyyy}-${mm}-${dd}`;
  }
  return `${yyyy}-${mm}-${dd} ${hh}:${min}`;
}

function roundGold(val: number): number {
  return Math.round(val * 100) / 100;
}

/**
 * Deterministic pseudo-random generator for reproducible XAU/USD OHLC datasets.
 */
function createRng(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

interface SyntheticPatternConfig {
  startUnix: number;
  stepSec: number;
  basePrice: number;
  volatility: number;
  seed: number;
  count: number;
}

function buildXauDataset(tf: Timeframe, cfg: SyntheticPatternConfig): Candle[] {
  const rng = createRng(cfg.seed);
  const candles: Candle[] = [];
  let prevClose = cfg.basePrice;

  // Curated indices where classic XAU/USD liquidity sweeps & shaved institutional candles occur
  const upperWickSweepIndices = new Set([9, 22, 37, 51, 64, 74]);
  const lowerWickSweepIndices = new Set([14, 29, 43, 58, 69, 78]);
  const shavedLowBullIndices = new Set([16, 33, 60, 72]);
  const shavedHighBearIndices = new Set([25, 47, 66]);

  for (let i = 0; i < cfg.count; i++) {
    const timestamp = cfg.startUnix + i * cfg.stepSec;
    const open = roundGold(prevClose + (rng() - 0.5) * cfg.volatility * 0.14);

    // Macro swing wave so price trends & revisits levels naturally
    const macroWave =
      Math.sin(i * 0.14) * cfg.volatility * 0.85 +
      Math.cos(i * 0.06) * cfg.volatility * 0.55;
    let bodyMove = (rng() - 0.48) * cfg.volatility * 1.15 + macroWave * 0.18;

    let close = roundGold(open + bodyMove);
    let high = roundGold(Math.max(open, close) + rng() * cfg.volatility * 0.48);
    let low = roundGold(Math.min(open, close) - rng() * cfg.volatility * 0.48);

    // Inject crisp institutional haircut structures matching real XAU/USD session action
    if (upperWickSweepIndices.has(i)) {
      const bodySize = Math.max(cfg.volatility * 0.42, Math.abs(bodyMove) * 0.55);
      close = roundGold(open - bodySize);
      high = roundGold(open + cfg.volatility * (1.45 + rng() * 0.65));
      low = roundGold(close - cfg.volatility * 0.18);
    } else if (lowerWickSweepIndices.has(i)) {
      const bodySize = Math.max(cfg.volatility * 0.42, Math.abs(bodyMove) * 0.55);
      close = roundGold(open + bodySize);
      low = roundGold(open - cfg.volatility * (1.45 + rng() * 0.65));
      high = roundGold(close + cfg.volatility * 0.18);
    } else if (shavedLowBullIndices.has(i)) {
      const impulse = cfg.volatility * (1.15 + rng() * 0.55);
      close = roundGold(open + impulse);
      // Shaved bottom: near-zero lower wick (0.00 - 0.15 USD)
      low = roundGold(open - rng() * 0.12);
      high = roundGold(close + cfg.volatility * 0.25);
    } else if (shavedHighBearIndices.has(i)) {
      const impulse = cfg.volatility * (1.15 + rng() * 0.55);
      close = roundGold(open - impulse);
      // Shaved top: near-zero upper wick (0.00 - 0.15 USD)
      high = roundGold(open + rng() * 0.12);
      low = roundGold(close - cfg.volatility * 0.25);
    }

    // Ensure OHLC invariant holds strictly
    high = roundGold(Math.max(high, open, close));
    low = roundGold(Math.min(low, open, close));

    candles.push({
      id: i,
      timestamp,
      time: formatTimestamp(timestamp, tf),
      open,
      high,
      low,
      close,
      volume: Math.round(1400 + rng() * 4800),
    });

    prevClose = close;
  }

  return candles;
}

const DATASET_CONFIGS: Record<Timeframe, SyntheticPatternConfig> = {
  '15m': {
    startUnix: Date.UTC(2026, 10, 26, 4, 0, 0) / 1000,
    stepSec: 15 * 60,
    basePrice: 2674.2,
    volatility: 3.1,
    seed: 104729,
    count: 84,
  },
  '1H': {
    startUnix: Date.UTC(2026, 10, 23, 0, 0, 0) / 1000,
    stepSec: 60 * 60,
    basePrice: 2658.4,
    volatility: 6.4,
    seed: 229417,
    count: 84,
  },
  '4H': {
    startUnix: Date.UTC(2026, 10, 12, 0, 0, 0) / 1000,
    stepSec: 4 * 60 * 60,
    basePrice: 2632.0,
    volatility: 12.2,
    seed: 391811,
    count: 84,
  },
  '1D': {
    startUnix: Date.UTC(2026, 8, 1, 0, 0, 0) / 1000,
    stepSec: 24 * 60 * 60,
    basePrice: 2564.5,
    volatility: 21.5,
    seed: 518293,
    count: 84,
  },
};

export function getXauUsdDataset(timeframe: Timeframe): Candle[] {
  return buildXauDataset(timeframe, DATASET_CONFIGS[timeframe]);
}

export const DEFAULT_SCENARIO_LABELS: Record<Timeframe, string> = {
  '15m': 'XAU/USD · M15 NY Session Sweep',
  '1H': 'XAU/USD · H1 London-NY Liquidity',
  '4H': 'XAU/USD · H4 Structural Supply & Demand',
  '1D': 'XAU/USD · D1 Macro Spot Gold',
};
