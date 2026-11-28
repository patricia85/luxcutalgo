import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Crosshair,
  Maximize2,
  PenTool,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  Candle,
  ChartTool,
  DetectorSettings,
  HaircutZone,
  Timeframe,
} from '../types/chart';

interface CandlestickCanvasProps {
  candles: Candle[];
  zones: HaircutZone[];
  settings: DetectorSettings;
  timeframe: Timeframe;
  onTimeframeChange: (tf: Timeframe) => void;
  scenarioLabel: string;
  selectedZoneId: string | null;
  onSelectZone: (zone: HaircutZone | null) => void;
  onCreateManualZone: (zone: Omit<HaircutZone, 'id' | 'mitigated' | 'mitigatedIndex' | 'mitigatedTime'>) => void;
  onShowAllZones?: () => void;
}

interface ViewRange {
  start: number;
  end: number;
}

interface DrawDraft {
  startX: number;
  startY: number;
  currentX: number;
  currentY: number;
  startCandleIndex: number;
  startPrice: number;
  currentPrice: number;
}

const RIGHT_AXIS_WIDTH = 76;
const BOTTOM_AXIS_HEIGHT = 28;
const TOP_PADDING = 18;

export const CandlestickCanvas: React.FC<CandlestickCanvasProps> = ({
  candles,
  zones,
  settings,
  timeframe,
  onTimeframeChange,
  scenarioLabel,
  selectedZoneId,
  onSelectZone,
  onCreateManualZone,
  onShowAllZones,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [tool, setTool] = useState<ChartTool>('crosshair');
  const [viewRange, setViewRange] = useState<ViewRange>(() => ({
    start: Math.max(0, candles.length - 64),
    end: candles.length,
  }));
  const [hoverPos, setHoverPos] = useState<{ x: number; y: number } | null>(null);
  const [hoveredCandleIdx, setHoveredCandleIdx] = useState<number | null>(null);
  const [dragPan, setDragPan] = useState<{ startX: number; origStart: number; origEnd: number } | null>(null);
  const [drawDraft, setDrawDraft] = useState<DrawDraft | null>(null);
  const [canvasSize, setCanvasSize] = useState({ width: 820, height: 540 });

  // Reset viewport range when dataset changes
  useEffect(() => {
    setViewRange({
      start: Math.max(0, candles.length - 64),
      end: candles.length,
    });
  }, [candles]);

  // Focus viewport smoothly if user selects a zone outside current view
  useEffect(() => {
    if (!selectedZoneId) return;
    const z = zones.find((item) => item.id === selectedZoneId);
    if (!z) return;
    setViewRange((prev) => {
      const span = Math.max(24, prev.end - prev.start);
      if (z.candleIndex >= prev.start + 2 && z.candleIndex <= prev.end - 3) {
        return prev;
      }
      const newStart = Math.max(0, Math.min(candles.length - span, z.candleIndex - Math.floor(span * 0.25)));
      return {
        start: newStart,
        end: Math.min(candles.length, newStart + span),
      };
    });
  }, [selectedZoneId, zones, candles.length]);

  // Observe container resize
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

  const visibleCandles = useMemo(
    () => candles.slice(viewRange.start, viewRange.end),
    [candles, viewRange]
  );

  const priceBounds = useMemo(() => {
    if (visibleCandles.length === 0) {
      return { min: 2640, max: 2700 };
    }
    let min = Infinity;
    let max = -Infinity;
    for (const c of visibleCandles) {
      if (c.low < min) min = c.low;
      if (c.high > max) max = c.high;
    }
    for (const z of zones) {
      if (z.candleIndex >= viewRange.start && z.candleIndex < viewRange.end) {
        if (z.priceLow < min) min = z.priceLow;
        if (z.priceHigh > max) max = z.priceHigh;
      }
    }
    const pad = Math.max((max - min) * 0.1, 1.5);
    return { min: min - pad, max: max + pad };
  }, [visibleCandles, zones, viewRange]);

  const plotWidth = Math.max(120, canvasSize.width - RIGHT_AXIS_WIDTH);
  const plotHeight = Math.max(120, canvasSize.height - BOTTOM_AXIS_HEIGHT - TOP_PADDING);

  const priceToY = useCallback(
    (price: number) => {
      const ratio = (priceBounds.max - price) / Math.max(0.001, priceBounds.max - priceBounds.min);
      return TOP_PADDING + ratio * plotHeight;
    },
    [priceBounds, plotHeight]
  );

  const yToPrice = useCallback(
    (y: number) => {
      const ratio = (y - TOP_PADDING) / Math.max(1, plotHeight);
      return priceBounds.max - ratio * (priceBounds.max - priceBounds.min);
    },
    [priceBounds, plotHeight]
  );

  const indexToX = useCallback(
    (globalIdx: number) => {
      const count = Math.max(1, viewRange.end - viewRange.start);
      const step = plotWidth / count;
      return (globalIdx - viewRange.start + 0.5) * step;
    },
    [viewRange, plotWidth]
  );

  const xToIndex = useCallback(
    (x: number) => {
      const count = Math.max(1, viewRange.end - viewRange.start);
      const step = plotWidth / count;
      const idx = Math.floor(x / step) + viewRange.start;
      return Math.max(0, Math.min(candles.length - 1, idx));
    },
    [viewRange, plotWidth, candles.length]
  );

  // Render Canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = canvasSize.width * dpr;
    canvas.height = canvasSize.height * dpr;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.scale(dpr, dpr);

    // 1. Background
    ctx.fillStyle = '#0D121C';
    ctx.fillRect(0, 0, canvasSize.width, canvasSize.height);

    // 2. Grid lines & Right Price Axis labels
    const priceSpan = priceBounds.max - priceBounds.min;
    const rawStep = priceSpan / 7;
    const magnitude = Math.pow(10, Math.floor(Math.log10(Math.max(rawStep, 0.01))));
    const norm = rawStep / magnitude;
    const niceStep =
      norm < 1.5 ? magnitude : norm < 3 ? 2 * magnitude : norm < 7 ? 5 * magnitude : 10 * magnitude;

    const firstTick = Math.ceil(priceBounds.min / niceStep) * niceStep;
    ctx.font = '11px "JetBrains Mono", monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';

    for (let p = firstTick; p <= priceBounds.max; p += niceStep) {
      const y = Math.round(priceToY(p)) + 0.5;
      if (y < TOP_PADDING || y > TOP_PADDING + plotHeight) continue;
      ctx.strokeStyle = '#182132';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(plotWidth, y);
      ctx.stroke();

      ctx.fillStyle = '#7E8CA4';
      ctx.fillText(p.toFixed(2), plotWidth + 8, y);
    }

    // Vertical time gridlines
    const count = Math.max(1, viewRange.end - viewRange.start);
    const step = plotWidth / count;
    const labelEvery = Math.max(4, Math.ceil(95 / Math.max(step, 4)));

    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    for (let i = viewRange.start; i < viewRange.end; i++) {
      if ((i - viewRange.start) % labelEvery !== 0) continue;
      const x = Math.round(indexToX(i)) + 0.5;
      ctx.strokeStyle = '#151D2B';
      ctx.beginPath();
      ctx.moveTo(x, TOP_PADDING);
      ctx.lineTo(x, TOP_PADDING + plotHeight);
      ctx.stroke();

      const candle = candles[i];
      if (candle) {
        const shortLabel =
          candle.time.length > 10 ? candle.time.slice(5) : candle.time;
        ctx.fillStyle = '#7E8CA4';
        ctx.fillText(shortLabel, x, TOP_PADDING + plotHeight + 8);
      }
    }

    // 3. Render Haircut Zones (behind candles)
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, TOP_PADDING, plotWidth, plotHeight);
    ctx.clip();

    const drawnLabelYs: number[] = [];

    for (const z of zones) {
      const endIndex =
        settings.stopAtMitigation && z.mitigated && z.mitigatedIndex !== null
          ? z.mitigatedIndex
          : viewRange.end - 1;

      if (endIndex < viewRange.start || z.candleIndex > viewRange.end) continue;

      const x1 = Math.max(0, indexToX(z.candleIndex) - step * 0.42);
      const x2 =
        !z.mitigated || !settings.stopAtMitigation
          ? plotWidth
          : Math.min(plotWidth, indexToX(endIndex) + step * 0.42);
      const rectW = Math.max(8, x2 - x1);

      const yTop = priceToY(z.priceHigh);
      const yBot = priceToY(z.priceLow);
      const rectH = Math.max(3, yBot - yTop);

      const isSelected = z.id === selectedZoneId;
      const isShavedHigh = z.kind === 'shaved_high';
      const isShavedLow = z.kind === 'shaved_low';
      const alphaFill = z.mitigated ? 0.14 : 0.26;
      const alphaStroke = z.mitigated ? 0.6 : 0.92;

      let fillRgb = '250, 204, 21'; // lower wick yellow
      let strokeRgb = '250, 204, 21';
      if (z.isManual) {
        fillRgb = '203, 213, 225'; // manual silver-slate
        strokeRgb = '226, 232, 240';
      } else if (isShavedLow) {
        fillRgb = '6, 182, 212'; // shaved low bright cyan-blue
        strokeRgb = '34, 211, 238';
      } else if (isShavedHigh) {
        fillRgb = '168, 85, 247'; // shaved high purple
        strokeRgb = '192, 132, 252';
      } else if (z.direction === 'upper') {
        fillRgb = '239, 68, 68'; // upper wick red
        strokeRgb = '248, 113, 113';
      }

      ctx.fillStyle = `rgba(${fillRgb}, ${isSelected ? Math.min(0.48, alphaFill + 0.12) : alphaFill})`;
      ctx.fillRect(x1, yTop, rectW, rectH);

      ctx.strokeStyle = isSelected
        ? '#FBBF24'
        : `rgba(${strokeRgb}, ${alphaStroke})`;
      ctx.lineWidth = isSelected ? 1.75 : 1;
      ctx.strokeRect(x1 + 0.5, yTop + 0.5, rectW - 1, rectH - 1);

      // 50% Midpoint CE line
      if (settings.showMidpointCE && rectH >= 8) {
        const yMid = Math.round(priceToY(z.midpoint)) + 0.5;
        ctx.save();
        ctx.setLineDash([4, 4]);
        ctx.strokeStyle = `rgba(${strokeRgb}, ${z.mitigated ? 0.35 : 0.72})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x1, yMid);
        ctx.lineTo(x1 + rectW, yMid);
        ctx.stroke();
        ctx.restore();
      }

      // Zone compact tag when active or selected (with vertical collision avoidance)
      if ((!z.mitigated || isSelected) && rectW >= 48) {
        ctx.font = '10px "JetBrains Mono", monospace';
        ctx.textAlign = 'right';
        ctx.textBaseline = 'bottom';
        ctx.fillStyle = isSelected
          ? '#FDE68A'
          : `rgba(${strokeRgb}, 0.95)`;
        const shortTag =
          z.kind === 'wick_upper'
            ? 'Wick Cut'
            : z.kind === 'wick_lower'
            ? 'Wick Cut'
            : z.kind === 'shaved_high'
            ? 'Shaved High'
            : z.kind === 'shaved_low'
            ? 'Shaved Low'
            : 'Custom Cut';
        const labelX = Math.min(plotWidth - 6, x1 + rectW - 6);
        const labelY = Math.max(TOP_PADDING + 14, yTop - 2);
        const collides = drawnLabelYs.some((prevY) => Math.abs(prevY - labelY) < 14);
        if (!collides || isSelected) {
          drawnLabelYs.push(labelY);
          ctx.fillText(`${shortTag} · $${z.widthDollars.toFixed(2)}`, labelX, labelY);
        }
      }
    }

    // 4. Render Candlesticks
    const zoneOriginSet = new Set(zones.map((z) => z.candleIndex));
    const candleBodyW = Math.max(3, Math.min(18, step * 0.62));

    for (let i = viewRange.start; i < viewRange.end; i++) {
      const c = candles[i];
      if (!c) continue;
      const cx = Math.round(indexToX(i)) + 0.5;
      const isBull = c.close >= c.open;
      const yHigh = priceToY(c.high);
      const yLow = priceToY(c.low);
      const yOpen = priceToY(c.open);
      const yClose = priceToY(c.close);

      const hasZone = zoneOriginSet.has(i);
      const bullColor = '#22C55E';
      const bearColor = '#EF4444';
      const strokeColor = isBull ? bullColor : bearColor;

      // Subtle origin candle marker dot above/below candle
      if (hasZone) {
        ctx.fillStyle = '#E5A93C';
        ctx.beginPath();
        ctx.arc(cx, Math.max(TOP_PADDING + 4, yHigh - 6), 2.2, 0, Math.PI * 2);
        ctx.fill();
      }

      // Wick
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = hasZone ? 1.6 : 1.25;
      ctx.beginPath();
      ctx.moveTo(cx, yHigh);
      ctx.lineTo(cx, yLow);
      ctx.stroke();

      // Body
      const bodyTop = Math.min(yOpen, yClose);
      const bodyHeight = Math.max(1.5, Math.abs(yClose - yOpen));
      ctx.fillStyle = isBull ? '#16A34A' : '#DC2626';
      ctx.fillRect(cx - candleBodyW / 2, bodyTop, candleBodyW, bodyHeight);

      if (hasZone) {
        ctx.strokeStyle = '#FBBF24';
        ctx.lineWidth = 0.85;
        ctx.strokeRect(cx - candleBodyW / 2, bodyTop, candleBodyW, bodyHeight);
      }
    }

    // Draw draft zone preview while dragging in Draw mode
    if (drawDraft) {
      const top = Math.min(drawDraft.startY, drawDraft.currentY);
      const height = Math.max(4, Math.abs(drawDraft.currentY - drawDraft.startY));
      const left = Math.max(0, indexToX(drawDraft.startCandleIndex) - step * 0.42);
      ctx.fillStyle = 'rgba(56, 189, 248, 0.22)';
      ctx.fillRect(left, top, plotWidth - left, height);
      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(left, top, plotWidth - left, height);
    }

    ctx.restore();

    // 5. Axis Borders
    ctx.strokeStyle = '#222C3D';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(plotWidth + 0.5, 0);
    ctx.lineTo(plotWidth + 0.5, canvasSize.height);
    ctx.moveTo(0, TOP_PADDING + plotHeight + 0.5);
    ctx.lineTo(canvasSize.width, TOP_PADDING + plotHeight + 0.5);
    ctx.stroke();

    // 6. Current Last Close Tag on Price Axis
    const lastCandle = candles[candles.length - 1];
    if (lastCandle) {
      const yLast = priceToY(lastCandle.close);
      if (yLast >= TOP_PADDING && yLast <= TOP_PADDING + plotHeight) {
        ctx.fillStyle = lastCandle.close >= lastCandle.open ? '#15803D' : '#B91C1C';
        ctx.fillRect(plotWidth + 2, yLast - 10, RIGHT_AXIS_WIDTH - 6, 20);
        ctx.font = '600 11px "JetBrains Mono", monospace';
        ctx.fillStyle = '#FFFFFF';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(lastCandle.close.toFixed(2), plotWidth + 8, yLast);
      }
    }

    // 7. Crosshair & Floating Price/Time Axis Readouts
    if (hoverPos && hoverPos.x >= 0 && hoverPos.x <= plotWidth && hoverPos.y >= TOP_PADDING && hoverPos.y <= TOP_PADDING + plotHeight) {
      ctx.save();
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.55)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(hoverPos.x, TOP_PADDING);
      ctx.lineTo(hoverPos.x, TOP_PADDING + plotHeight);
      ctx.moveTo(0, hoverPos.y);
      ctx.lineTo(plotWidth, hoverPos.y);
      ctx.stroke();
      ctx.restore();

      const hoverPrice = yToPrice(hoverPos.y);
      ctx.fillStyle = '#334155';
      ctx.fillRect(plotWidth + 2, hoverPos.y - 10, RIGHT_AXIS_WIDTH - 6, 20);
      ctx.font = '500 11px "JetBrains Mono", monospace';
      ctx.fillStyle = '#F8FAFC';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(hoverPrice.toFixed(2), plotWidth + 8, hoverPos.y);
    }
  }, [
    canvasSize,
    candles,
    zones,
    settings,
    viewRange,
    priceBounds,
    plotWidth,
    plotHeight,
    priceToY,
    yToPrice,
    indexToX,
    selectedZoneId,
    hoverPos,
    drawDraft,
  ]);

  const handleZoom = (direction: 'in' | 'out') => {
    setViewRange((prev) => {
      const span = prev.end - prev.start;
      const delta = Math.max(4, Math.round(span * 0.2));
      const nextSpan =
        direction === 'in'
          ? Math.max(16, span - delta)
          : Math.min(candles.length, span + delta);
      const nextStart = Math.max(0, Math.min(candles.length - nextSpan, prev.end - nextSpan));
      return { start: nextStart, end: Math.min(candles.length, nextStart + nextSpan) };
    });
  };

  const handleResetView = () => {
    setViewRange({
      start: Math.max(0, candles.length - 64),
      end: candles.length,
    });
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    handleZoom(e.deltaY < 0 ? 'in' : 'out');
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    if (tool === 'draw_zone' && x < plotWidth && y >= TOP_PADDING && y <= TOP_PADDING + plotHeight) {
      const idx = xToIndex(x);
      const price = yToPrice(y);
      setDrawDraft({
        startX: x,
        startY: y,
        currentX: x,
        currentY: y,
        startCandleIndex: idx,
        startPrice: price,
        currentPrice: price,
      });
      return;
    }

    // Check if user clicked inside a Haircut Zone
    if (x < plotWidth) {
      const clickPrice = yToPrice(y);
      const clickIdx = xToIndex(x);
      const hit = zones.find((z) => {
        const endIdx =
          settings.stopAtMitigation && z.mitigated && z.mitigatedIndex !== null
            ? z.mitigatedIndex
            : candles.length - 1;
        return (
          clickIdx >= z.candleIndex &&
          clickIdx <= endIdx &&
          clickPrice >= z.priceLow &&
          clickPrice <= z.priceHigh
        );
      });
      if (hit) {
        onSelectZone(hit);
      }
    }

    setDragPan({
      startX: e.clientX,
      origStart: viewRange.start,
      origEnd: viewRange.end,
    });
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    setHoverPos({ x, y });

    if (x >= 0 && x <= plotWidth) {
      setHoveredCandleIdx(xToIndex(x));
    } else {
      setHoveredCandleIdx(null);
    }

    if (drawDraft) {
      setDrawDraft({
        ...drawDraft,
        currentX: x,
        currentY: Math.max(TOP_PADDING, Math.min(TOP_PADDING + plotHeight, y)),
        currentPrice: yToPrice(Math.max(TOP_PADDING, Math.min(TOP_PADDING + plotHeight, y))),
      });
      return;
    }

    if (dragPan) {
      const dx = e.clientX - dragPan.startX;
      const span = dragPan.origEnd - dragPan.origStart;
      const pxPerCandle = plotWidth / Math.max(1, span);
      const shiftCandles = Math.round(-dx / Math.max(4, pxPerCandle));
      const nextStart = Math.max(0, Math.min(candles.length - span, dragPan.origStart + shiftCandles));
      setViewRange({ start: nextStart, end: nextStart + span });
    }
  };

  const handleMouseUp = () => {
    if (drawDraft) {
      const priceLow = Math.round(Math.min(drawDraft.startPrice, drawDraft.currentPrice) * 100) / 100;
      const priceHigh = Math.round(Math.max(drawDraft.startPrice, drawDraft.currentPrice) * 100) / 100;
      if (priceHigh - priceLow >= 0.3) {
        const origin = candles[drawDraft.startCandleIndex];
        const mid = Math.round(((priceLow + priceHigh) / 2) * 100) / 100;
        const direction =
          origin && mid >= (origin.high + origin.low) / 2 ? 'upper' : 'lower';
        onCreateManualZone({
          kind: 'custom',
          direction,
          candleIndex: drawDraft.startCandleIndex,
          candleTime: origin?.time ?? 'Custom',
          priceLow,
          priceHigh,
          midpoint: mid,
          widthDollars: Math.round((priceHigh - priceLow) * 100) / 100,
          wickToBodyRatio: 0,
          label: 'Custom Cut',
          isManual: true,
        });
      }
      setDrawDraft(null);
      setTool('crosshair');
    }
    setDragPan(null);
  };

  const activeCandle =
    hoveredCandleIdx !== null
      ? candles[hoveredCandleIdx]
      : candles[candles.length - 1];

  const activeUpperWick = activeCandle
    ? activeCandle.high - Math.max(activeCandle.open, activeCandle.close)
    : 0;
  const activeLowerWick = activeCandle
    ? Math.min(activeCandle.open, activeCandle.close) - activeCandle.low
    : 0;

  return (
    <div className="flex-1 flex flex-col min-w-0 bg-[#0D121C]">
      {/* Chart Sub-Toolbar (single clean row on desktop) */}
      <div className="px-4 py-2 border-b border-[#222C3D] bg-[#0F1520] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          {/* Unboxed metadata with typographic separators */}
          <div className="flex items-center gap-2 text-xs text-slate-300 font-medium whitespace-nowrap">
            <span className="text-amber-300 font-semibold">XAU/USD</span>
            <span aria-hidden="true" className="text-slate-600">·</span>
            <span className="truncate max-w-[200px]">{scenarioLabel.replace('XAU/USD · ', '')}</span>
          </div>

          {/* Timeframe Selector */}
          <div
            role="group"
            aria-label="Chart timeframe"
            className="flex items-center gap-0.5 p-0.5 bg-[#0B0F17] rounded border border-[#222C3D]"
          >
            {(['15m', '1H', '4H', '1D'] as Timeframe[]).map((tf) => (
              <button
                key={tf}
                type="button"
                onClick={() => onTimeframeChange(tf)}
                className={`px-2.5 py-1 text-xs font-mono font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                  timeframe === tf
                    ? 'bg-[#222C3D] text-amber-300'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {tf}
              </button>
            ))}
          </div>

          {(settings.mode !== 'all' || settings.directionFilter !== 'both' || !settings.showMitigated) &&
            onShowAllZones && (
              <button
                type="button"
                onClick={onShowAllZones}
                className="px-2.5 py-1 rounded bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/50 text-[11px] font-medium text-amber-200 transition-colors cursor-pointer whitespace-nowrap"
              >
                Show All 4 Colors
              </button>
            )}
        </div>

        {/* Interactive Chart Tools */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setTool('crosshair')}
            aria-pressed={tool === 'crosshair'}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
              tool === 'crosshair'
                ? 'bg-[#222C3D] border-amber-400/60 text-amber-300'
                : 'bg-[#0B0F17] border-[#222C3D] text-slate-300 hover:text-slate-100'
            }`}
          >
            <Crosshair className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Inspect</span>
          </button>
          <button
            type="button"
            onClick={() => setTool('draw_zone')}
            aria-pressed={tool === 'draw_zone'}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
              tool === 'draw_zone'
                ? 'bg-[#222C3D] border-sky-400/70 text-sky-300'
                : 'bg-[#0B0F17] border-[#222C3D] text-slate-300 hover:text-slate-100'
            }`}
          >
            <PenTool className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Draw Haircut</span>
          </button>

          <div className="h-4 w-px bg-[#222C3D] mx-1" aria-hidden="true" />

          <button
            type="button"
            onClick={() => handleZoom('in')}
            aria-label="Zoom in chart"
            className="p-1.5 rounded bg-[#0B0F17] border border-[#222C3D] text-slate-300 hover:text-slate-100 transition-colors cursor-pointer"
          >
            <ZoomIn className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => handleZoom('out')}
            aria-label="Zoom out chart"
            className="p-1.5 rounded bg-[#0B0F17] border border-[#222C3D] text-slate-300 hover:text-slate-100 transition-colors cursor-pointer"
          >
            <ZoomOut className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={handleResetView}
            aria-label="Reset chart viewport"
            className="p-1.5 rounded bg-[#0B0F17] border border-[#222C3D] text-slate-300 hover:text-slate-100 transition-colors cursor-pointer"
          >
            <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Mode Hint Banner when Draw Haircut active */}
      {tool === 'draw_zone' && (
        <div className="px-4 py-1.5 bg-sky-950/60 border-b border-sky-800/60 text-xs text-sky-200 flex items-center justify-between">
          <span>Click and drag vertically on any candle to mark a custom XAU/USD haircut zone.</span>
          <button
            type="button"
            onClick={() => {
              setDrawDraft(null);
              setTool('crosshair');
            }}
            className="text-sky-300 hover:text-white font-medium cursor-pointer"
          >
            Cancel
          </button>
        </div>
      )}

      {/* Main Canvas Viewport */}
      <div
        ref={containerRef}
        className="relative flex-1 min-h-[380px] select-none overflow-hidden"
      >
        <canvas
          ref={canvasRef}
          data-testid="xauusd-chart-canvas"
          data-candle-count={candles.length}
          data-zone-count={zones.length}
          data-timeframe={timeframe}
          onWheel={handleWheel}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={() => {
            setHoverPos(null);
            setHoveredCandleIdx(null);
            if (dragPan) setDragPan(null);
          }}
          className={`w-full h-full block ${
            tool === 'draw_zone' ? 'cursor-crosshair' : dragPan ? 'cursor-grabbing' : 'cursor-grab'
          }`}
        />

        {/* Floating OHLC + Wick Telemetry Overlay in top-left of plot */}
        {activeCandle && (
          <div className="pointer-events-none absolute left-3 top-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 px-2.5 py-1 rounded bg-[#0B0F17]/80 border border-[#222C3D]/80 text-[11px] font-mono tabular-nums text-slate-300">
            <span className="text-slate-400">{activeCandle.time}</span>
            <span>
              O <strong className="font-medium text-slate-100">{activeCandle.open.toFixed(2)}</strong>
            </span>
            <span>
              H <strong className="font-medium text-slate-100">{activeCandle.high.toFixed(2)}</strong>
            </span>
            <span>
              L <strong className="font-medium text-slate-100">{activeCandle.low.toFixed(2)}</strong>
            </span>
            <span>
              C{' '}
              <strong
                className={`font-medium ${
                  activeCandle.close >= activeCandle.open ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {activeCandle.close.toFixed(2)}
              </strong>
            </span>
            <span className="text-rose-300">UW ${activeUpperWick.toFixed(2)}</span>
            <span className="text-amber-300">LW ${activeLowerWick.toFixed(2)}</span>
          </div>
        )}

        {/* Compact Legend Overlay inside bottom-left of plot */}
        <div className="pointer-events-none absolute left-3 bottom-9 flex flex-wrap items-center gap-3 px-2.5 py-1 rounded bg-[#0B0F17]/85 border border-[#222C3D] text-[11px] text-slate-300">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-red-500/50 border border-red-400" aria-hidden="true" />
            <span>Upper Wick</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-yellow-400/50 border border-yellow-400" aria-hidden="true" />
            <span>Lower Wick</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-purple-500/55 border border-purple-400" aria-hidden="true" />
            <span>Shaved High</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-cyan-400/55 border border-cyan-300" aria-hidden="true" />
            <span>Shaved Low</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-slate-300/45 border border-slate-200" aria-hidden="true" />
            <span>Custom Cut</span>
          </span>
        </div>
      </div>
    </div>
  );
};
