import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Maximize2, ZoomIn, ZoomOut } from 'lucide-react';
import type { Timeframe } from '../types/chart';
import type {
  RmsBacktestSummary,
  RmsBarState,
  RmsSettings,
  RmsTrade,
} from '../utils/rmsPullbackEngine';

interface RmsPullbackCanvasProps {
  bars: RmsBarState[];
  trades: RmsTrade[];
  summary: RmsBacktestSummary;
  settings: RmsSettings;
  timeframe: Timeframe;
  onTimeframeChange: (tf: Timeframe) => void;
  scenarioLabel: string;
  selectedTradeId: string | null;
}

const RIGHT_AXIS_WIDTH = 76;
const BOTTOM_AXIS_HEIGHT = 28;
const TOP_PADDING = 18;

export const RmsPullbackCanvas: React.FC<RmsPullbackCanvasProps> = ({
  bars,
  trades,
  summary,
  settings,
  timeframe,
  onTimeframeChange,
  scenarioLabel,
  selectedTradeId,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [viewRange, setViewRange] = useState(() => ({
    start: Math.max(0, bars.length - 64),
    end: bars.length,
  }));
  const [hoverPos, setHoverPos] = useState<{ x: number; y: number } | null>(null);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [dragPan, setDragPan] = useState<{
    startX: number;
    origStart: number;
    origEnd: number;
  } | null>(null);
  const [canvasSize, setCanvasSize] = useState({ width: 820, height: 540 });

  useEffect(() => {
    setViewRange({
      start: Math.max(0, bars.length - 64),
      end: bars.length,
    });
  }, [bars.length, scenarioLabel]);

  useEffect(() => {
    if (!selectedTradeId) return;
    const t = trades.find((item) => item.id === selectedTradeId);
    if (!t) return;
    setViewRange((prev) => {
      const span = Math.max(24, prev.end - prev.start);
      if (t.entryIndex >= prev.start + 2 && t.entryIndex <= prev.end - 3) return prev;
      const newStart = Math.max(
        0,
        Math.min(bars.length - span, t.entryIndex - Math.floor(span * 0.3))
      );
      return {
        start: newStart,
        end: Math.min(bars.length, newStart + span),
      };
    });
  }, [selectedTradeId, trades, bars.length]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setCanvasSize({ width: Math.floor(rect.width), height: Math.floor(rect.height) });
      }
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const visibleBars = useMemo(
    () => bars.slice(viewRange.start, viewRange.end),
    [bars, viewRange]
  );

  const priceBounds = useMemo(() => {
    if (visibleBars.length === 0) return { min: 2640, max: 2700 };
    let min = Infinity;
    let max = -Infinity;
    for (const b of visibleBars) {
      if (b.low < min) min = b.low;
      if (b.high > max) max = b.high;
      if (settings.showHA) {
        if (b.haL < min) min = b.haL;
        if (b.haH > max) max = b.haH;
      }
      if (b.trail !== null) {
        if (b.trail < min) min = b.trail;
        if (b.trail > max) max = b.trail;
      }
      if (settings.showLevels) {
        if (b.plStop !== null) {
          min = Math.min(min, b.plStop);
          max = Math.max(max, b.plStop);
        }
        if (b.plTarget !== null) {
          min = Math.min(min, b.plTarget);
          max = Math.max(max, b.plTarget);
        }
      }
    }
    const pad = Math.max(1.5, (max - min) * 0.14);
    return { min: min - pad, max: max + pad };
  }, [visibleBars, settings.showHA, settings.showLevels]);

  const plotW = Math.max(100, canvasSize.width - RIGHT_AXIS_WIDTH);
  const plotH = Math.max(100, canvasSize.height - BOTTOM_AXIS_HEIGHT - TOP_PADDING);

  const priceToY = useCallback(
    (price: number) => {
      const span = Math.max(0.01, priceBounds.max - priceBounds.min);
      return TOP_PADDING + ((priceBounds.max - price) / span) * plotH;
    },
    [priceBounds, plotH]
  );

  const yToPrice = useCallback(
    (y: number) => {
      const span = Math.max(0.01, priceBounds.max - priceBounds.min);
      return priceBounds.max - ((y - TOP_PADDING) / plotH) * span;
    },
    [priceBounds, plotH]
  );

  const zoomBy = (factor: number) => {
    const total = bars.length;
    if (total === 0) return;
    setViewRange((prev) => {
      const curSpan = prev.end - prev.start;
      const nextSpan = Math.max(18, Math.min(total, Math.round(curSpan * factor)));
      const center = (prev.start + prev.end) / 2;
      let start = Math.round(center - nextSpan / 2);
      let end = start + nextSpan;
      if (start < 0) {
        start = 0;
        end = nextSpan;
      }
      if (end > total) {
        end = total;
        start = Math.max(0, total - nextSpan);
      }
      return { start, end };
    });
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.floor(canvasSize.width * dpr);
    canvas.height = Math.floor(canvasSize.height * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.scale(dpr, dpr);

    // Background
    ctx.fillStyle = '#0D121C';
    ctx.fillRect(0, 0, canvasSize.width, canvasSize.height);

    // Grid
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
    ctx.lineWidth = 1;
    const priceLevels = 6;
    for (let i = 0; i <= priceLevels; i++) {
      const y = TOP_PADDING + (plotH * i) / priceLevels;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(plotW, y);
      ctx.stroke();

      const p = priceBounds.max - ((priceBounds.max - priceBounds.min) * i) / priceLevels;
      ctx.fillStyle = '#64748B';
      ctx.font = '11px "JetBrains Mono", monospace';
      ctx.textAlign = 'left';
      ctx.fillText(p.toFixed(2), plotW + 8, y + 4);
    }

    const visCount = Math.max(1, visibleBars.length);
    const stepX = plotW / visCount;
    const candleW = Math.max(3, Math.min(13, stepX * 0.62));
    const idxToX = (localIdx: number) => localIdx * stepX + stepX / 2;

    const xLabelEvery = Math.max(1, Math.floor(visCount / 7));
    for (let i = 0; i < visibleBars.length; i += xLabelEvery) {
      const x = idxToX(i);
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.06)';
      ctx.beginPath();
      ctx.moveTo(x, TOP_PADDING);
      ctx.lineTo(x, TOP_PADDING + plotH);
      ctx.stroke();

      const label = visibleBars[i].time.slice(5);
      ctx.fillStyle = '#64748B';
      ctx.font = '10px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(label, x, TOP_PADDING + plotH + 17);
    }

    // Clip to plot region
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, TOP_PADDING, plotW, plotH);
    ctx.clip();

    // 1. Candles (Heikin Ashi or Standard OHLC)
    for (let i = 0; i < visibleBars.length; i++) {
      const b = visibleBars[i];
      const x = idxToX(i);

      if (settings.showHA) {
        const yHigh = priceToY(b.haH);
        const yLow = priceToY(b.haL);
        const yOpen = priceToY(b.haO);
        const yClose = priceToY(b.haC);
        const top = Math.min(yOpen, yClose);
        const bodyH = Math.max(1.5, Math.abs(yClose - yOpen));

        const trendColor = b.trend === 1 ? '#00E0A0' : '#FF3D81';
        const bodyFill = b.haWith
          ? b.trend === 1
            ? 'rgba(0, 224, 160, 0.72)'
            : 'rgba(255, 61, 129, 0.72)'
          : 'rgba(136, 146, 176, 0.30)';
        const edgeStroke = b.haWith ? trendColor : 'rgba(136, 146, 176, 0.68)';

        ctx.strokeStyle = edgeStroke;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(x, yHigh);
        ctx.lineTo(x, yLow);
        ctx.stroke();

        ctx.fillStyle = bodyFill;
        ctx.fillRect(x - candleW / 2, top, candleW, bodyH);
        ctx.strokeRect(x - candleW / 2, top, candleW, bodyH);
      } else {
        const isBull = b.close >= b.open;
        const wickColor = isBull ? '#22C55E' : '#F43F5E';
        const yHigh = priceToY(b.high);
        const yLow = priceToY(b.low);
        const yOpen = priceToY(b.open);
        const yClose = priceToY(b.close);
        const top = Math.min(yOpen, yClose);
        const bodyH = Math.max(1.5, Math.abs(yClose - yOpen));

        ctx.strokeStyle = wickColor;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(x, yHigh);
        ctx.lineTo(x, yLow);
        ctx.stroke();

        ctx.fillStyle = isBull ? '#16A34A' : '#E11D48';
        ctx.fillRect(x - candleW / 2, top, candleW, bodyH);
      }
    }

    // 2. Trade Levels (Risk & Reward fills + lines)
    if (settings.showLevels) {
      for (let i = 1; i < visibleBars.length; i++) {
        const prev = visibleBars[i - 1];
        const curr = visibleBars[i];
        if (
          curr.plEntry !== null &&
          curr.plStop !== null &&
          curr.plTarget !== null &&
          prev.plEntry !== null &&
          prev.plStop !== null &&
          prev.plTarget !== null
        ) {
          const x1 = idxToX(i - 1);
          const x2 = idxToX(i);
          const yEnt = priceToY(curr.plEntry);
          const yStp = priceToY(curr.plStop);
          const yTgt = priceToY(curr.plTarget);

          ctx.fillStyle = 'rgba(255, 61, 90, 0.12)';
          ctx.fillRect(x1, Math.min(yEnt, yStp), x2 - x1, Math.abs(yStp - yEnt));

          ctx.fillStyle = 'rgba(25, 226, 143, 0.10)';
          ctx.fillRect(x1, Math.min(yEnt, yTgt), x2 - x1, Math.abs(yTgt - yEnt));

          ctx.strokeStyle = 'rgba(226, 232, 240, 0.45)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(x1, priceToY(prev.plEntry));
          ctx.lineTo(x2, yEnt);
          ctx.stroke();

          ctx.strokeStyle = '#FF3D5A';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(x1, priceToY(prev.plStop));
          ctx.lineTo(x2, yStp);
          ctx.stroke();

          ctx.strokeStyle = '#19E28F';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(x1, priceToY(prev.plTarget));
          ctx.lineTo(x2, yTgt);
          ctx.stroke();
        }
      }
    }

    // 3. Trail Gradient Fill & Glow
    for (let i = 1; i < visibleBars.length; i++) {
      const prev = visibleBars[i - 1];
      const curr = visibleBars[i];
      if (curr.trendFlip || prev.trail === null || curr.trail === null) continue;

      const x1 = idxToX(i - 1);
      const x2 = idxToX(i);
      const yT1 = priceToY(prev.trail);
      const yT2 = priceToY(curr.trail);
      const yC1 = priceToY(prev.close);
      const yC2 = priceToY(curr.close);
      const rgb = curr.trend === 1 ? '0, 224, 160' : '255, 61, 129';

      if (settings.showGrad) {
        const erFactor = Math.min(curr.er / 0.5, 1.0);
        const alpha = 0.04 + erFactor * 0.16;
        ctx.fillStyle = `rgba(${rgb}, ${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.moveTo(x1, yT1);
        ctx.lineTo(x2, yT2);
        ctx.lineTo(x2, yC2);
        ctx.lineTo(x1, yC1);
        ctx.closePath();
        ctx.fill();
      }

      if (settings.showGlow && curr.rmsTR !== null) {
        const gw2Px = Math.abs(priceToY(curr.trail - curr.rmsTR * 0.16) - yT2);
        ctx.strokeStyle = `rgba(${rgb}, 0.12)`;
        ctx.lineWidth = Math.max(4, gw2Px * 2);
        ctx.beginPath();
        ctx.moveTo(x1, yT1);
        ctx.lineTo(x2, yT2);
        ctx.stroke();
      }
    }

    // 4. Crisp RMS Trail Line
    for (let i = 1; i < visibleBars.length; i++) {
      const prev = visibleBars[i - 1];
      const curr = visibleBars[i];
      if (curr.trendFlip || prev.trail === null || curr.trail === null) continue;
      ctx.strokeStyle = curr.trend === 1 ? '#00E0A0' : '#FF3D81';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(idxToX(i - 1), priceToY(prev.trail));
      ctx.lineTo(idxToX(i), priceToY(curr.trail));
      ctx.stroke();
    }

    // 5. Entry Signal Badges (Strong vs Normal) & Selected Trade highlight
    if (settings.showSignals) {
      for (let i = 0; i < visibleBars.length; i++) {
        const b = visibleBars[i];
        if (!b.longSig && !b.shortSig) continue;
        const x = idxToX(i);
        const isLong = b.longSig;
        const y = isLong
          ? priceToY(Math.min(b.low, b.haL)) + 16
          : priceToY(Math.max(b.high, b.haH)) - 16;
        const label = isLong
          ? b.isStrong
            ? 'LONG'
            : 'long'
          : b.isStrong
            ? 'SHORT'
            : 'short';
        const bg = isLong
          ? b.isStrong
            ? '#00E0A0'
            : 'rgba(0, 224, 160, 0.35)'
          : b.isStrong
            ? '#FF3D81'
            : 'rgba(255, 61, 129, 0.35)';
        const fg = isLong && b.isStrong ? '#061310' : '#F8FAFC';

        ctx.font = b.isStrong
          ? '700 10px "Plus Jakarta Sans", sans-serif'
          : '600 9px "Plus Jakarta Sans", sans-serif';
        const tw = ctx.measureText(label).width + 10;
        const bh = 16;
        ctx.fillStyle = bg;
        ctx.fillRect(x - tw / 2, y - bh / 2, tw, bh);
        ctx.fillStyle = fg;
        ctx.textAlign = 'center';
        ctx.fillText(label, x, y + 3.5);
      }
    }

    // Highlight selected trade from ledger
    if (selectedTradeId) {
      const tr = trades.find((item) => item.id === selectedTradeId);
      if (tr) {
        const localEntry = tr.entryIndex - viewRange.start;
        if (localEntry >= 0 && localEntry < visibleBars.length) {
          const x = idxToX(localEntry);
          const y = priceToY(tr.entryPrice);
          ctx.strokeStyle = '#FACC15';
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.arc(x, y, 8, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
    }

    ctx.restore(); // end plot clip

    // Axes lines
    ctx.strokeStyle = '#222C3D';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(plotW, TOP_PADDING);
    ctx.lineTo(plotW, TOP_PADDING + plotH);
    ctx.lineTo(0, TOP_PADDING + plotH);
    ctx.stroke();

    // Crosshair
    if (hoverPos && hoverPos.x < plotW && hoverPos.y > TOP_PADDING && hoverPos.y < TOP_PADDING + plotH) {
      ctx.save();
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
      ctx.beginPath();
      ctx.moveTo(0, hoverPos.y);
      ctx.lineTo(plotW, hoverPos.y);
      ctx.moveTo(hoverPos.x, TOP_PADDING);
      ctx.lineTo(hoverPos.x, TOP_PADDING + plotH);
      ctx.stroke();
      ctx.restore();

      const hp = yToPrice(hoverPos.y);
      ctx.fillStyle = '#E5A93C';
      ctx.fillRect(plotW + 2, hoverPos.y - 9, RIGHT_AXIS_WIDTH - 4, 18);
      ctx.fillStyle = '#0B0F17';
      ctx.font = '600 10px "JetBrains Mono", monospace';
      ctx.textAlign = 'left';
      ctx.fillText(hp.toFixed(2), plotW + 8, hoverPos.y + 3.5);
    }

    ctx.restore();
  }, [
    canvasSize,
    visibleBars,
    priceBounds,
    plotW,
    plotH,
    priceToY,
    yToPrice,
    settings,
    hoverPos,
    selectedTradeId,
    trades,
    viewRange.start,
  ]);

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    setHoverPos({ x, y });

    if (dragPan) {
      const dx = x - dragPan.startX;
      const span = dragPan.origEnd - dragPan.origStart;
      const barShift = Math.round((-dx / Math.max(1, plotW)) * span);
      let start = dragPan.origStart + barShift;
      let end = dragPan.origEnd + barShift;
      if (start < 0) {
        start = 0;
        end = span;
      }
      if (end > bars.length) {
        end = bars.length;
        start = Math.max(0, bars.length - span);
      }
      setViewRange({ start, end });
      return;
    }

    const visCount = Math.max(1, visibleBars.length);
    const localIdx = Math.floor((x / Math.max(1, plotW)) * visCount);
    if (localIdx >= 0 && localIdx < visibleBars.length && x < plotW) {
      setHoveredIdx(viewRange.start + localIdx);
    } else {
      setHoveredIdx(null);
    }
  };

  const activeBar =
    hoveredIdx !== null && bars[hoveredIdx]
      ? bars[hoveredIdx]
      : bars[bars.length - 1] ?? null;
  const lastBar = summary.lastBar;

  return (
    <div className="flex-1 flex flex-col min-w-0 min-h-0 bg-[#0D121C]">
      {/* Toolbar */}
      <div className="px-4 py-2 border-b border-[#222C3D] bg-[#0F1520] flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex items-center gap-2 text-xs">
            <span className="font-mono font-semibold text-amber-300">XAU/USD</span>
            <span className="text-slate-600" aria-hidden="true">·</span>
            <span className="text-slate-400 truncate max-w-[180px]">{scenarioLabel}</span>
          </div>

          <div
            role="group"
            aria-label="RMS chart timeframe"
            className="flex items-center gap-0.5 p-0.5 bg-[#0B0F17] border border-[#222C3D] rounded-md"
          >
            {(['15m', '1H', '4H', '1D'] as Timeframe[]).map((tf) => (
              <button
                key={tf}
                type="button"
                onClick={() => onTimeframeChange(tf)}
                className={`px-2 py-1 text-[11px] font-mono rounded transition-colors cursor-pointer ${
                  timeframe === tf
                    ? 'bg-[#222C3D] text-amber-300 font-semibold'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {tf}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <span className="hidden sm:inline-block px-2 py-1 rounded bg-[#0B0F17] border border-[#222C3D] text-[11px] font-mono text-slate-300">
            {settings.ratchetMode === 'original' ? 'Original (prevUp)' : 'Fixed Ratchet'}
          </span>
          <button
            type="button"
            onClick={() => zoomBy(0.75)}
            aria-label="Zoom in RMS chart"
            className="p-1.5 rounded-md bg-[#0B0F17] hover:bg-[#1B2434] border border-[#222C3D] text-slate-300 cursor-pointer"
          >
            <ZoomIn className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => zoomBy(1.35)}
            aria-label="Zoom out RMS chart"
            className="p-1.5 rounded-md bg-[#0B0F17] hover:bg-[#1B2434] border border-[#222C3D] text-slate-300 cursor-pointer"
          >
            <ZoomOut className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() =>
              setViewRange({
                start: Math.max(0, bars.length - 64),
                end: bars.length,
              })
            }
            aria-label="Reset RMS chart viewport"
            className="p-1.5 rounded-md bg-[#0B0F17] hover:bg-[#1B2434] border border-[#222C3D] text-slate-300 cursor-pointer"
          >
            <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Canvas Plot */}
      <div
        ref={containerRef}
        className="relative flex-1 min-h-[380px] select-none overflow-hidden"
      >
        <canvas
          ref={canvasRef}
          data-testid="rms-pullback-canvas"
          onMouseMove={handleMouseMove}
          onMouseDown={(e) =>
            setDragPan({
              startX: e.clientX - e.currentTarget.getBoundingClientRect().left,
              origStart: viewRange.start,
              origEnd: viewRange.end,
            })
          }
          onMouseUp={() => setDragPan(null)}
          onMouseLeave={() => {
            setHoverPos(null);
            setHoveredIdx(null);
            setDragPan(null);
          }}
          onWheel={(e) => {
            e.preventDefault();
            zoomBy(e.deltaY > 0 ? 1.15 : 0.85);
          }}
          className="w-full h-full block cursor-crosshair"
        />

        {/* Top-left OHLC + RMS Telemetry */}
        {activeBar && (
          <div className="pointer-events-none absolute top-2.5 left-3 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 px-2.5 py-1 rounded bg-[#0B0F17]/85 border border-[#222C3D]/80 text-[11px] font-mono tabular-nums text-slate-400">
            <span className="text-slate-300">{activeBar.time}</span>
            <span>
              C <strong className="text-slate-100">{activeBar.close.toFixed(2)}</strong>
            </span>
            {activeBar.rmsTR !== null && (
              <span>
                RMS <strong className="text-amber-300">${activeBar.rmsTR.toFixed(2)}</strong>
              </span>
            )}
            <span>
              ER{' '}
              <strong
                className={
                  activeBar.er >= settings.minER ? 'text-emerald-300' : 'text-rose-300'
                }
              >
                {activeBar.er.toFixed(2)}
              </strong>
            </span>
            <span>
              Mult <strong className="text-slate-200">{activeBar.mult.toFixed(2)}x</strong>
            </span>
          </div>
        )}

        {/* Pine Script Info Panel Overlay (Top Right inside plot) */}
        {settings.showPanel && lastBar && (
          <div className="pointer-events-none absolute top-3 right-[86px] w-[205px] rounded-md bg-[#0B0F1A]/92 border border-[#8892B0]/40 px-3 py-2 text-[11px] font-mono tabular-nums">
            <div className="flex items-center justify-between pb-1.5 mb-1.5 border-b border-[#222C3D]">
              <span className="font-semibold text-slate-200">RMS PULLBACK</span>
              <span
                className={
                  lastBar.trend === 1
                    ? 'font-semibold text-[#00E0A0]'
                    : 'font-semibold text-[#FF3D81]'
                }
              >
                {lastBar.trend === 1 ? '▲ UP' : '▼ DOWN'}
              </span>
            </div>
            <div className="space-y-1">
              <div className="flex justify-between">
                <span className="text-[#8892B0]">Trend age</span>
                <span className="text-[#E6EAFF]">
                  {lastBar.trendAge} bars
                  {lastBar.ageRank !== null ? ` · p${Math.round(lastBar.ageRank)}` : ''}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#8892B0]">Efficiency</span>
                <span className={lastBar.er >= settings.minER ? 'text-[#E6EAFF]' : 'text-[#FF3D5A]'}>
                  {lastBar.er.toFixed(2)} {lastBar.er >= settings.minER ? '· ok' : '· chop'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#8892B0]">Pullback</span>
                <span className="text-[#E6EAFF]">
                  {lastBar.pbBars} / {settings.minPb} HA bars
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#8892B0]">Position</span>
                <span className="text-[#E6EAFF]">
                  {lastBar.positionSide > 0
                    ? `LONG ${(lastBar.curR ?? 0).toFixed(1)}R`
                    : lastBar.positionSide < 0
                      ? `SHORT ${(lastBar.curR ?? 0).toFixed(1)}R`
                      : 'FLAT'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#8892B0]">Win rate</span>
                <span className="text-[#E6EAFF]">
                  {summary.closedTrades > 0
                    ? `${Math.round(summary.winRatePct)}% · ${summary.closedTrades} trades`
                    : '—'}
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Legend */}
        <div className="pointer-events-none absolute bottom-8 left-3 flex flex-wrap items-center gap-3 px-2.5 py-1 rounded bg-[#0B0F17]/85 border border-[#222C3D]/80 text-[10px] text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-[#00E0A0]/70 border border-[#00E0A0]" />
            Bull Trail / HA
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-[#FF3D81]/70 border border-[#FF3D81]" />
            Bear Trail / HA
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-[#8892B0]/35 border border-[#8892B0]" />
            Pullback HA
          </span>
        </div>
      </div>
    </div>
  );
};
