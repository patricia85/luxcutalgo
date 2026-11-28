import type {
  Candle,
  DetectorSettings,
  HaircutZone,
  ZoneStats,
} from '../types/chart';

export const DEFAULT_DETECTOR_SETTINGS: DetectorSettings = {
  mode: 'all',
  directionFilter: 'both',
  wickBodyRatio: 0.85,
  minWickDollars: 2.0,
  shavedToleranceDollars: 0.35,
  minShavedRangeDollars: 3.0,
  shavedEdgeBandDollars: 1.1,
  mitigationRule: 'full_fill',
  showMitigated: true,
  showMidpointCE: true,
  stopAtMitigation: true,
};

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function evaluateZoneMitigation(
  candles: Candle[],
  startIndex: number,
  direction: 'upper' | 'lower',
  priceLow: number,
  priceHigh: number,
  rule: DetectorSettings['mitigationRule']
): { mitigated: boolean; mitigatedIndex: number | null; mitigatedTime: string | null } {
  const midpoint = (priceLow + priceHigh) / 2;

  for (let j = startIndex + 1; j < candles.length; j++) {
    const c = candles[j];
    if (direction === 'upper') {
      const target = rule === 'full_fill' ? priceHigh : midpoint;
      if (c.high >= target) {
        return { mitigated: true, mitigatedIndex: j, mitigatedTime: c.time };
      }
    } else {
      const target = rule === 'full_fill' ? priceLow : midpoint;
      if (c.low <= target) {
        return { mitigated: true, mitigatedIndex: j, mitigatedTime: c.time };
      }
    }
  }

  return { mitigated: false, mitigatedIndex: null, mitigatedTime: null };
}

export function detectHaircutZones(
  candles: Candle[],
  settings: DetectorSettings,
  manualZones: HaircutZone[] = []
): HaircutZone[] {
  const detected: HaircutZone[] = [];

  for (let i = 0; i < candles.length; i++) {
    const c = candles[i];
    const bodyTop = Math.max(c.open, c.close);
    const bodyBottom = Math.min(c.open, c.close);
    const body = Math.max(bodyTop - bodyBottom, 0.01);
    const totalRange = Math.max(c.high - c.low, 0.01);
    const upperWick = Math.max(0, c.high - bodyTop);
    const lowerWick = Math.max(0, bodyBottom - c.low);

    // 1. Wick Haircut Zones (Rejection / Liquidity Sweep Wicks)
    if (settings.mode === 'all' || settings.mode === 'wick') {
      const upperRatio = upperWick / body;
      if (
        (settings.directionFilter === 'both' || settings.directionFilter === 'upper') &&
        upperWick >= settings.minWickDollars &&
        upperRatio >= settings.wickBodyRatio
      ) {
        const priceLow = round2(bodyTop);
        const priceHigh = round2(c.high);
        const mit = evaluateZoneMitigation(
          candles,
          i,
          'upper',
          priceLow,
          priceHigh,
          settings.mitigationRule
        );
        detected.push({
          id: `wick-upper-${i}-${c.timestamp}`,
          kind: 'wick_upper',
          direction: 'upper',
          candleIndex: i,
          candleTime: c.time,
          priceLow,
          priceHigh,
          midpoint: round2((priceLow + priceHigh) / 2),
          widthDollars: round2(priceHigh - priceLow),
          wickToBodyRatio: round2(upperRatio),
          mitigated: mit.mitigated,
          mitigatedIndex: mit.mitigatedIndex,
          mitigatedTime: mit.mitigatedTime,
          label: 'Upper Wick Cut',
        });
      }

      const lowerRatio = lowerWick / body;
      if (
        (settings.directionFilter === 'both' || settings.directionFilter === 'lower') &&
        lowerWick >= settings.minWickDollars &&
        lowerRatio >= settings.wickBodyRatio
      ) {
        const priceLow = round2(c.low);
        const priceHigh = round2(bodyBottom);
        const mit = evaluateZoneMitigation(
          candles,
          i,
          'lower',
          priceLow,
          priceHigh,
          settings.mitigationRule
        );
        detected.push({
          id: `wick-lower-${i}-${c.timestamp}`,
          kind: 'wick_lower',
          direction: 'lower',
          candleIndex: i,
          candleTime: c.time,
          priceLow,
          priceHigh,
          midpoint: round2((priceLow + priceHigh) / 2),
          widthDollars: round2(priceHigh - priceLow),
          wickToBodyRatio: round2(lowerRatio),
          mitigated: mit.mitigated,
          mitigatedIndex: mit.mitigatedIndex,
          mitigatedTime: mit.mitigatedTime,
          label: 'Lower Wick Cut',
        });
      }
    }

    // 2. Shaved-Edge Haircut Candles (Flat-Top Bearish / Flat-Bottom Bullish institutional edge)
    if (settings.mode === 'all' || settings.mode === 'shaved') {
      const isBearish = c.close <= c.open;
      const isBullish = c.close >= c.open;
      const band = Math.max(0.2, Math.min(settings.shavedEdgeBandDollars, totalRange * 0.45));

      if (
        (settings.directionFilter === 'both' || settings.directionFilter === 'upper') &&
        isBearish &&
        totalRange >= settings.minShavedRangeDollars &&
        upperWick <= settings.shavedToleranceDollars
      ) {
        const priceHigh = round2(c.high);
        const priceLow = round2(c.high - band);
        const mit = evaluateZoneMitigation(
          candles,
          i,
          'upper',
          priceLow,
          priceHigh,
          settings.mitigationRule
        );
        detected.push({
          id: `shaved-high-${i}-${c.timestamp}`,
          kind: 'shaved_high',
          direction: 'upper',
          candleIndex: i,
          candleTime: c.time,
          priceLow,
          priceHigh,
          midpoint: round2((priceLow + priceHigh) / 2),
          widthDollars: round2(priceHigh - priceLow),
          wickToBodyRatio: round2(upperWick / body),
          mitigated: mit.mitigated,
          mitigatedIndex: mit.mitigatedIndex,
          mitigatedTime: mit.mitigatedTime,
          label: 'Shaved High',
        });
      }

      if (
        (settings.directionFilter === 'both' || settings.directionFilter === 'lower') &&
        isBullish &&
        totalRange >= settings.minShavedRangeDollars &&
        lowerWick <= settings.shavedToleranceDollars
      ) {
        const priceLow = round2(c.low);
        const priceHigh = round2(c.low + band);
        const mit = evaluateZoneMitigation(
          candles,
          i,
          'lower',
          priceLow,
          priceHigh,
          settings.mitigationRule
        );
        detected.push({
          id: `shaved-low-${i}-${c.timestamp}`,
          kind: 'shaved_low',
          direction: 'lower',
          candleIndex: i,
          candleTime: c.time,
          priceLow,
          priceHigh,
          midpoint: round2((priceLow + priceHigh) / 2),
          widthDollars: round2(priceHigh - priceLow),
          wickToBodyRatio: round2(lowerWick / body),
          mitigated: mit.mitigated,
          mitigatedIndex: mit.mitigatedIndex,
          mitigatedTime: mit.mitigatedTime,
          label: 'Shaved Low',
        });
      }
    }
  }

  // Re-evaluate mitigation for manual zones against current candles
  const evaluatedManual = manualZones
    .filter((mz) => {
      if (settings.directionFilter === 'upper') return mz.direction === 'upper';
      if (settings.directionFilter === 'lower') return mz.direction === 'lower';
      return true;
    })
    .map((mz) => {
      const idx = Math.max(0, Math.min(mz.candleIndex, Math.max(0, candles.length - 1)));
      const mit = evaluateZoneMitigation(
        candles,
        idx,
        mz.direction,
        mz.priceLow,
        mz.priceHigh,
        settings.mitigationRule
      );
      return {
        ...mz,
        mitigated: mit.mitigated,
        mitigatedIndex: mit.mitigatedIndex,
        mitigatedTime: mit.mitigatedTime,
      };
    });

  const combined = [...detected, ...evaluatedManual];
  const filtered = settings.showMitigated
    ? combined
    : combined.filter((z) => !z.mitigated);

  // Sort most recent candle first for table ergonomics
  return filtered.sort((a, b) => b.candleIndex - a.candleIndex);
}

export function computeZoneStats(zones: HaircutZone[]): ZoneStats {
  const total = zones.length;
  const active = zones.filter((z) => !z.mitigated).length;
  const mitigated = total - active;
  const upperCount = zones.filter((z) => z.direction === 'upper').length;
  const lowerCount = zones.filter((z) => z.direction === 'lower').length;
  const avgWidthDollars =
    total > 0
      ? round2(zones.reduce((sum, z) => sum + z.widthDollars, 0) / total)
      : 0;

  return {
    total,
    active,
    mitigated,
    upperCount,
    lowerCount,
    avgWidthDollars,
  };
}
