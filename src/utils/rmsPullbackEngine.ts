import type { Candle } from '../types/chart';

export type RmsDirectionMode = 'Both' | 'Long Only' | 'Short Only';
export type RmsRatchetMode = 'original' | 'fixed_loBand';

export interface RmsSettings {
  rmsLen: number;
  baseMult: number;
  adapt: number;
  erLen: number;
  dirMode: RmsDirectionMode;
  minPb: number;
  minER: number;
  agePct: number;
  minSample: number;
  riskPct: number;
  normScale: number;
  maxPos: number;
  stopBuf: number;
  minRisk: number;
  maxRisk: number;
  armR: number;
  tpR: number;
  showHA: boolean;
  showGrad: boolean;
  showGlow: boolean;
  showLevels: boolean;
  showSignals: boolean;
  showPanel: boolean;
  ratchetMode: RmsRatchetMode;
}

export const DEFAULT_RMS_SETTINGS: RmsSettings = {
  rmsLen: 14,
  baseMult: 2.0,
  adapt: 0.6,
  erLen: 20,
  dirMode: 'Both',
  minPb: 2,
  minER: 0.15,
  agePct: 85,
  minSample: 6,
  riskPct: 1.0,
  normScale: 0.5,
  maxPos: 90.0,
  stopBuf: 0.25,
  minRisk: 0.6,
  maxRisk: 3.0,
  armR: 1.0,
  tpR: 3.0,
  showHA: true,
  showGrad: true,
  showGlow: true,
  showLevels: true,
  showSignals: true,
  showPanel: true,
  ratchetMode: 'fixed_loBand',
};

export interface RmsBarState {
  index: number;
  time: string;
  open: number;
  high: number;
  low: number;
  close: number;
  haO: number;
  haH: number;
  haL: number;
  haC: number;
  haUp: boolean;
  haWith: boolean;
  rmsTR: number | null;
  er: number;
  mult: number;
  width: number | null;
  upBand: number | null;
  loBand: number | null;
  trend: 1 | -1;
  trendFlip: boolean;
  trail: number | null;
  trendAge: number;
  ageRank: number | null;
  pbBars: number;
  resume: boolean;
  isStrong: boolean;
  longSig: boolean;
  shortSig: boolean;
  plEntry: number | null;
  plStop: number | null;
  plTarget: number | null;
  positionSide: 1 | -1 | 0;
  curR: number | null;
  equity: number;
}

export interface RmsTrade {
  id: string;
  side: 'LONG' | 'SHORT';
  grade: 'Strong' | 'Normal';
  entryIndex: number;
  entryTime: string;
  entryPrice: number;
  exitIndex: number | null;
  exitTime: string | null;
  exitPrice: number | null;
  exitReason: 'Target' | 'Stop' | 'Trend flip' | 'Open';
  qty: number;
  stopPrice: number;
  targetPrice: number;
  rMultiple: number;
  pnlDollars: number;
  armed: boolean;
}

export interface RmsBacktestSummary {
  initialCapital: number;
  finalEquity: number;
  netProfit: number;
  netReturnPct: number;
  totalTrades: number;
  closedTrades: number;
  wins: number;
  losses: number;
  winRatePct: number;
  profitFactor: number;
  maxDrawdownPct: number;
  avgR: number;
  signalCount: number;
  lastBar: RmsBarState | null;
}

export interface RmsRunResult {
  bars: RmsBarState[];
  trades: RmsTrade[];
  summary: RmsBacktestSummary;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function pctBelow(arr: number[], v: number): number | null {
  if (arr.length === 0) return null;
  let c = 0;
  for (const x of arr) {
    if (x < v) c += 1;
  }
  return (100 * c) / arr.length;
}

const INITIAL_CAPITAL = 10000;
const COMMISSION_PCT = 0.0005; // 0.05% per side matching strategy() header
const SLIPPAGE_DOLLARS = 0.02; // 2 ticks on XAUUSD (mintick = 0.01)
const MINTICK = 0.01;

export function runRmsPullbackStrategy(
  candles: Candle[],
  settings: RmsSettings
): RmsRunResult {
  const bars: RmsBarState[] = [];
  const trades: RmsTrade[] = [];

  if (candles.length === 0) {
    return {
      bars,
      trades,
      summary: {
        initialCapital: INITIAL_CAPITAL,
        finalEquity: INITIAL_CAPITAL,
        netProfit: 0,
        netReturnPct: 0,
        totalTrades: 0,
        closedTrades: 0,
        wins: 0,
        losses: 0,
        winRatePct: 0,
        profitFactor: 0,
        maxDrawdownPct: 0,
        avgR: 0,
        signalCount: 0,
        lastBar: null,
      },
    };
  }

  let cashEquity = INITIAL_CAPITAL;
  let peakEquity = INITIAL_CAPITAL;
  let maxDrawdownPct = 0;

  // Persistent strategy state
  let upBand: number | null = null;
  let loBand: number | null = null;
  let trend: 1 | -1 = 1;
  let prevTrend: 1 | -1 = 1;
  const upAges: number[] = [];
  const dnAges: number[] = [];
  let trendAge = 1;

  let prevHaO: number | null = null;
  let prevHaC: number | null = null;
  let pbBars = 0;
  let pbExt: number | null = null;

  // Position state (simulating TradingView process_orders_on_close = false)
  let pendingEntry: {
    side: 1 | -1;
    grade: 'Strong' | 'Normal';
    qty: number;
    initStop: number;
  } | null = null;

  let openPos: {
    id: string;
    side: 1 | -1;
    grade: 'Strong' | 'Normal';
    entryIndex: number;
    entryTime: string;
    entryPrice: number;
    qty: number;
    initStop: number;
    activeStop: number;
    target: number;
    armed: boolean;
  } | null = null;

  const trList: number[] = [];
  const volList: number[] = [];
  const rngList: number[] = [];

  let signalCount = 0;

  for (let i = 0; i < candles.length; i++) {
    const c = candles[i];
    const prevC = i > 0 ? candles[i - 1] : null;

    // 1. Fill pending next-bar-open order if queued on bar i - 1
    if (pendingEntry && !openPos) {
      const fillPrice =
        pendingEntry.side === 1 ? c.open + SLIPPAGE_DOLLARS : c.open - SLIPPAGE_DOLLARS;
      const fee = fillPrice * pendingEntry.qty * COMMISSION_PCT;
      cashEquity -= fee;

      const riskD = Math.max(pendingEntry.side * (fillPrice - pendingEntry.initStop), MINTICK);
      const target = fillPrice + pendingEntry.side * riskD * settings.tpR;

      openPos = {
        id: `rms-trade-${trades.length + 1}`,
        side: pendingEntry.side,
        grade: pendingEntry.grade,
        entryIndex: i,
        entryTime: c.time,
        entryPrice: round2(fillPrice),
        qty: pendingEntry.qty,
        initStop: round2(pendingEntry.initStop),
        activeStop: round2(pendingEntry.initStop),
        target: round2(target),
        armed: false,
      };
      pendingEntry = null;
    }

    // 2. Check intrabar stop/limit exit on active position before bar close evaluation
    if (openPos) {
      let exited: { price: number; reason: 'Stop' | 'Target' } | null = null;
      if (openPos.side === 1) {
        // Conservative ordering: stop checked before target if both hit on same bar
        if (c.low <= openPos.activeStop) {
          exited = {
            price: Math.min(c.open, openPos.activeStop) - SLIPPAGE_DOLLARS,
            reason: 'Stop',
          };
        } else if (c.high >= openPos.target) {
          exited = {
            price: Math.max(c.open, openPos.target),
            reason: 'Target',
          };
        }
      } else {
        if (c.high >= openPos.activeStop) {
          exited = {
            price: Math.max(c.open, openPos.activeStop) + SLIPPAGE_DOLLARS,
            reason: 'Stop',
          };
        } else if (c.low <= openPos.target) {
          exited = {
            price: Math.min(c.open, openPos.target),
            reason: 'Target',
          };
        }
      }

      if (exited) {
        const exitPrice = round2(exited.price);
        const grossPnl = openPos.side * (exitPrice - openPos.entryPrice) * openPos.qty;
        const fee = exitPrice * openPos.qty * COMMISSION_PCT;
        const netPnl = grossPnl - fee;
        cashEquity += netPnl;
        const riskD = Math.max(openPos.side * (openPos.entryPrice - openPos.initStop), MINTICK);
        const rMult = (openPos.side * (exitPrice - openPos.entryPrice)) / riskD;

        trades.push({
          id: openPos.id,
          side: openPos.side === 1 ? 'LONG' : 'SHORT',
          grade: openPos.grade,
          entryIndex: openPos.entryIndex,
          entryTime: openPos.entryTime,
          entryPrice: openPos.entryPrice,
          exitIndex: i,
          exitTime: c.time,
          exitPrice,
          exitReason: exited.reason,
          qty: round2(openPos.qty),
          stopPrice: openPos.activeStop,
          targetPrice: openPos.target,
          rMultiple: round2(rMult),
          pnlDollars: round2(netPnl),
          armed: openPos.armed,
        });
        openPos = null;
      }
    }

    // 3. True Range + RMS TR + Kaufman Efficiency Ratio
    const tr = prevC
      ? Math.max(c.high - c.low, Math.abs(c.high - prevC.close), Math.abs(c.low - prevC.close))
      : c.high - c.low;
    trList.push(tr);
    volList.push(c.volume ?? 0);
    rngList.push(c.high - c.low);

    let rmsTR: number | null = null;
    if (trList.length >= settings.rmsLen) {
      let sqSum = 0;
      for (let k = trList.length - settings.rmsLen; k < trList.length; k++) {
        sqSum += trList[k] * trList[k];
      }
      rmsTR = Math.sqrt(sqSum / settings.rmsLen);
    }

    let er = 0;
    if (i >= settings.erLen) {
      let erTravel = 0;
      for (let k = i - settings.erLen + 1; k <= i; k++) {
        erTravel += Math.abs(candles[k].close - candles[k - 1].close);
      }
      er = erTravel > 0 ? Math.abs(c.close - candles[i - settings.erLen].close) / erTravel : 0;
    }

    const mult = settings.baseMult * (1.0 + settings.adapt * (0.5 - er));
    const width = rmsTR !== null ? rmsTR * mult : null;

    // 4. Ratcheting RMS Trail
    const src = (c.high + c.low) / 2; // hl2
    const prevUpBand: number | null = upBand;
    const prevLoBand: number | null = loBand;

    if (width !== null) {
      const rawUp: number = src + width;
      const rawLo: number = src - width;
      const prevUp: number = prevUpBand ?? rawUp;
      const prevLo: number = prevLoBand ?? rawLo;
      const prevClose: number = prevC ? prevC.close : c.close;

      upBand = rawUp < prevUp || prevClose > prevUp ? rawUp : prevUp;
      // Faithful reproduction of blitz_algo's line 88 vs fixed ratchet!
      const ratchetCondition: boolean =
        settings.ratchetMode === 'original' ? rawLo > prevUp : rawLo > prevLo;
      loBand = ratchetCondition || prevClose < prevLo ? rawLo : prevLo;

      if (trend === -1 && upBand !== null && c.close > upBand) {
        trend = 1;
      } else if (trend === 1 && loBand !== null && c.close < loBand) {
        trend = -1;
      }
    }

    const trendFlip = i > 0 && trend !== prevTrend;
    const trail = trend === 1 ? loBand : upBand;

    // 5. Trend Age vs History
    if (trendFlip) {
      const finished = prevTrend === 1 ? upAges : dnAges;
      finished.push(trendAge);
      if (finished.length > 200) finished.shift();
      trendAge = 1;
    } else if (i > 0) {
      trendAge += 1;
    }
    const curAges = trend === 1 ? upAges : dnAges;
    const ageRank = pctBelow(curAges, trendAge);

    // 6. Heikin Ashi + Pullback Tracking
    const haC: number = (c.open + c.high + c.low + c.close) / 4;
    const haO: number =
      prevHaO === null || prevHaC === null
        ? (c.open + c.close) / 2
        : (prevHaO + prevHaC) / 2;
    const haH = Math.max(c.high, haO, haC);
    const haL = Math.min(c.low, haO, haC);
    prevHaO = haO;
    prevHaC = haC;

    const haUp = haC >= haO;
    const haWith = trend === 1 ? haUp : !haUp;

    let pbLevel: number | null = null;
    let resume = false;

    if (trendFlip) {
      pbBars = 0;
      pbExt = null;
    } else if (!haWith) {
      pbBars += 1;
      pbExt =
        trend === 1
          ? Math.min(pbExt ?? c.low, c.low)
          : Math.max(pbExt ?? c.high, c.high);
    } else {
      if (pbBars >= settings.minPb) {
        resume = true;
        pbLevel =
          trend === 1
            ? Math.min(pbExt ?? c.low, c.low)
            : Math.max(pbExt ?? c.high, c.high);
      }
      pbBars = 0;
      pbExt = null;
    }

    // 7. Signal Grade
    const lookback = Math.min(20, volList.length);
    let volSum = 0;
    let rngSum = 0;
    for (let k = volList.length - lookback; k < volList.length; k++) {
      volSum += volList[k];
      rngSum += rngList[k];
    }
    const volMA = volSum / lookback;
    const rngMA = rngSum / lookback;
    const hasVol = volMA > 0;
    const isStrong = hasVol ? (c.volume ?? 0) >= volMA : c.high - c.low >= rngMA;

    // 8. Entry Logic
    const flat = openPos === null && pendingEntry === null;
    const qualityOK = width !== null && er >= settings.minER;
    const ageOK =
      curAges.length < settings.minSample || (ageRank !== null && ageRank <= settings.agePct);

    let longSig = false;
    let shortSig = false;

    if (resume && pbLevel !== null && rmsTR !== null && flat && qualityOK && ageOK) {
      const stopL: number = pbLevel - rmsTR * settings.stopBuf;
      const stopS: number = pbLevel + rmsTR * settings.stopBuf;
      const riskL: number = c.close - stopL;
      const riskS: number = stopS - c.close;

      const riskOKL =
        riskL >= rmsTR * settings.minRisk && riskL <= rmsTR * settings.maxRisk;
      const riskOKS =
        riskS >= rmsTR * settings.minRisk && riskS <= rmsTR * settings.maxRisk;

      longSig = trend === 1 && settings.dirMode !== 'Short Only' && riskOKL;
      shortSig = trend === -1 && settings.dirMode !== 'Long Only' && riskOKS;

      const curEquity = cashEquity;
      const riskCash =
        ((curEquity * settings.riskPct) / 100) * (isStrong ? 1.0 : settings.normScale);
      const maxQty = ((curEquity * settings.maxPos) / 100) / Math.max(c.close, MINTICK);

      if (longSig) {
        signalCount += 1;
        pendingEntry = {
          side: 1,
          grade: isStrong ? 'Strong' : 'Normal',
          qty: Math.max(0.01, Math.min(riskCash / Math.max(riskL, MINTICK), maxQty)),
          initStop: stopL,
        };
      } else if (shortSig) {
        signalCount += 1;
        pendingEntry = {
          side: -1,
          grade: isStrong ? 'Strong' : 'Normal',
          qty: Math.max(0.01, Math.min(riskCash / Math.max(riskS, MINTICK), maxQty)),
          initStop: stopS,
        };
      }
    }

    // 9. Trade Management (trend flip close + trailing arm update at bar close)
    let plEntry: number | null = null;
    let plStop: number | null = null;
    let plTarget: number | null = null;
    let curR: number | null = null;

    if (openPos) {
      if (trend !== openPos.side) {
        const exitPrice = round2(
          openPos.side === 1 ? c.close - SLIPPAGE_DOLLARS : c.close + SLIPPAGE_DOLLARS
        );
        const grossPnl = openPos.side * (exitPrice - openPos.entryPrice) * openPos.qty;
        const fee = exitPrice * openPos.qty * COMMISSION_PCT;
        const netPnl = grossPnl - fee;
        cashEquity += netPnl;
        const riskD = Math.max(openPos.side * (openPos.entryPrice - openPos.initStop), MINTICK);
        const rMult = (openPos.side * (exitPrice - openPos.entryPrice)) / riskD;

        trades.push({
          id: openPos.id,
          side: openPos.side === 1 ? 'LONG' : 'SHORT',
          grade: openPos.grade,
          entryIndex: openPos.entryIndex,
          entryTime: openPos.entryTime,
          entryPrice: openPos.entryPrice,
          exitIndex: i,
          exitTime: c.time,
          exitPrice,
          exitReason: 'Trend flip',
          qty: round2(openPos.qty),
          stopPrice: openPos.activeStop,
          targetPrice: openPos.target,
          rMultiple: round2(rMult),
          pnlDollars: round2(netPnl),
          armed: openPos.armed,
        });
        openPos = null;
      } else {
        const riskD = Math.max(openPos.side * (openPos.entryPrice - openPos.initStop), MINTICK);
        const armLvl = openPos.entryPrice + openPos.side * riskD * settings.armR;
        if (!openPos.armed) {
          openPos.armed = openPos.side === 1 ? c.high >= armLvl : c.low <= armLvl;
        }
        if (openPos.armed && trail !== null) {
          openPos.activeStop = round2(
            openPos.side === 1
              ? Math.max(openPos.entryPrice, trail)
              : Math.min(openPos.entryPrice, trail)
          );
        }
        plEntry = openPos.entryPrice;
        plStop = openPos.activeStop;
        plTarget = openPos.target;
        curR = (openPos.side * (c.close - openPos.entryPrice)) / riskD;
      }
    } else if (pendingEntry) {
      const riskD = Math.max(pendingEntry.side * (c.close - pendingEntry.initStop), MINTICK);
      plEntry = round2(c.close);
      plStop = round2(pendingEntry.initStop);
      plTarget = round2(c.close + pendingEntry.side * riskD * settings.tpR);
    }

    const floatingPnl = openPos
      ? openPos.side * (c.close - openPos.entryPrice) * openPos.qty
      : 0;
    const mtmEquity = cashEquity + floatingPnl;
    if (mtmEquity > peakEquity) peakEquity = mtmEquity;
    const dd = peakEquity > 0 ? ((peakEquity - mtmEquity) / peakEquity) * 100 : 0;
    if (dd > maxDrawdownPct) maxDrawdownPct = dd;

    bars.push({
      index: i,
      time: c.time,
      open: c.open,
      high: c.high,
      low: c.low,
      close: c.close,
      haO,
      haH,
      haL,
      haC,
      haUp,
      haWith,
      rmsTR,
      er,
      mult,
      width,
      upBand,
      loBand,
      trend,
      trendFlip,
      trail,
      trendAge,
      ageRank,
      pbBars,
      resume,
      isStrong,
      longSig,
      shortSig,
      plEntry,
      plStop,
      plTarget,
      positionSide: openPos ? openPos.side : 0,
      curR,
      equity: round2(mtmEquity),
    });

    prevTrend = trend;
  }

  // Record any open trade for ledger visibility
  const allTrades = [...trades];
  if (openPos && bars.length > 0) {
    const lastClose = candles[candles.length - 1].close;
    const riskD = Math.max(openPos.side * (openPos.entryPrice - openPos.initStop), MINTICK);
    const openPnl = openPos.side * (lastClose - openPos.entryPrice) * openPos.qty;
    const openR = (openPos.side * (lastClose - openPos.entryPrice)) / riskD;
    allTrades.push({
      id: openPos.id,
      side: openPos.side === 1 ? 'LONG' : 'SHORT',
      grade: openPos.grade,
      entryIndex: openPos.entryIndex,
      entryTime: openPos.entryTime,
      entryPrice: openPos.entryPrice,
      exitIndex: null,
      exitTime: null,
      exitPrice: null,
      exitReason: 'Open',
      qty: round2(openPos.qty),
      stopPrice: openPos.activeStop,
      targetPrice: openPos.target,
      rMultiple: round2(openR),
      pnlDollars: round2(openPnl),
      armed: openPos.armed,
    });
  }

  const closedTrades = trades.length;
  const wins = trades.filter((t) => t.pnlDollars > 0).length;
  const losses = closedTrades - wins;
  const grossWin = trades
    .filter((t) => t.pnlDollars > 0)
    .reduce((s, t) => s + t.pnlDollars, 0);
  const grossLoss = Math.abs(
    trades.filter((t) => t.pnlDollars < 0).reduce((s, t) => s + t.pnlDollars, 0)
  );
  const finalEquity = bars[bars.length - 1]?.equity ?? INITIAL_CAPITAL;
  const netProfit = round2(finalEquity - INITIAL_CAPITAL);

  return {
    bars,
    trades: allTrades.reverse(),
    summary: {
      initialCapital: INITIAL_CAPITAL,
      finalEquity,
      netProfit,
      netReturnPct: round2((netProfit / INITIAL_CAPITAL) * 100),
      totalTrades: allTrades.length,
      closedTrades,
      wins,
      losses,
      winRatePct: closedTrades > 0 ? round2((wins / closedTrades) * 100) : 0,
      profitFactor:
        grossLoss > 0 ? round2(grossWin / grossLoss) : grossWin > 0 ? 99.9 : 0,
      maxDrawdownPct: round2(maxDrawdownPct),
      avgR:
        closedTrades > 0
          ? round2(trades.reduce((s, t) => s + t.rMultiple, 0) / closedTrades)
          : 0,
      signalCount,
      lastBar: bars[bars.length - 1] ?? null,
    },
  };
}
