import React, { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Info, RotateCcw } from 'lucide-react';
import type { Candle, Timeframe } from '../types/chart';
import {
  DEFAULT_RMS_SETTINGS,
  runRmsPullbackStrategy,
  type RmsDirectionMode,
  type RmsSettings,
} from '../utils/rmsPullbackEngine';
import { RmsPullbackCanvas } from './RmsPullbackCanvas';

interface RmsPullbackViewProps {
  candles: Candle[];
  timeframe: Timeframe;
  onTimeframeChange: (tf: Timeframe) => void;
  scenarioLabel: string;
}

export const RmsPullbackView: React.FC<RmsPullbackViewProps> = ({
  candles,
  timeframe,
  onTimeframeChange,
  scenarioLabel,
}) => {
  const [settings, setSettings] = useState<RmsSettings>(DEFAULT_RMS_SETTINGS);
  const [rightTab, setRightTab] = useState<'audit' | 'trades'>('audit');
  const [selectedTradeId, setSelectedTradeId] = useState<string | null>(null);

  const update = <K extends keyof RmsSettings>(key: K, value: RmsSettings[K]) => {
    setSettings((prev) => ({ ...prev, [key]: value }));
  };

  const result = useMemo(
    () => runRmsPullbackStrategy(candles, settings),
    [candles, settings]
  );

  // Separate evaluation benchmark: Original script (`rawLo > prevUp`) vs Fixed (`rawLo > prevLo`)
  const originalComparison = useMemo(
    () =>
      runRmsPullbackStrategy(candles, {
        ...settings,
        ratchetMode: 'original',
      }),
    [candles, settings]
  );
  const fixedComparison = useMemo(
    () =>
      runRmsPullbackStrategy(candles, {
        ...settings,
        ratchetMode: 'fixed_loBand',
      }),
    [candles, settings]
  );

  const { summary, trades } = result;

  return (
    <main className="flex-1 flex flex-col lg:flex-row min-h-0 lg:overflow-hidden">
      {/* Left Parameters Sidebar */}
      <aside
        aria-label="RMS Pullback strategy parameters"
        className="order-2 lg:order-1 w-full lg:w-[272px] shrink-0 bg-[#131A26] border-b lg:border-b-0 lg:border-r border-[#222C3D] flex flex-col overflow-y-auto"
      >
        <div className="p-4 border-b border-[#222C3D] flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-100">RMS Parameters</h2>
          <button
            type="button"
            onClick={() => setSettings(DEFAULT_RMS_SETTINGS)}
            className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-amber-300 transition-colors cursor-pointer whitespace-nowrap px-1.5 py-1"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Reset</span>
          </button>
        </div>

        <div className="p-4 space-y-4 flex-1">
          {/* Trail Ratchet Audit Mode */}
          <div>
            <span className="block text-xs font-medium text-slate-300 mb-1.5">
              Band Ratchet Mode
            </span>
            <div className="grid grid-cols-2 gap-1 p-1 bg-[#0B0F17] rounded-md border border-[#222C3D]">
              <button
                type="button"
                onClick={() => update('ratchetMode', 'fixed_loBand')}
                className={`py-1.5 px-2 text-[11px] font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                  settings.ratchetMode === 'fixed_loBand'
                    ? 'bg-[#222C3D] text-emerald-300'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Fixed (prevLo)
              </button>
              <button
                type="button"
                onClick={() => update('ratchetMode', 'original')}
                className={`py-1.5 px-2 text-[11px] font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                  settings.ratchetMode === 'original'
                    ? 'bg-[#222C3D] text-amber-300'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Original (prevUp)
              </button>
            </div>
          </div>

          {/* Direction */}
          <div>
            <span className="block text-xs font-medium text-slate-300 mb-1.5">
              Direction
            </span>
            <div className="grid grid-cols-3 gap-1 p-1 bg-[#0B0F17] rounded-md border border-[#222C3D]">
              {(['Both', 'Long Only', 'Short Only'] as RmsDirectionMode[]).map((dir) => (
                <button
                  key={dir}
                  type="button"
                  onClick={() => update('dirMode', dir)}
                  className={`py-1.5 px-1.5 text-[11px] font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                    settings.dirMode === dir
                      ? 'bg-[#222C3D] text-slate-50'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {dir === 'Long Only' ? 'Long' : dir === 'Short Only' ? 'Short' : 'Both'}
                </button>
              ))}
            </div>
          </div>

          {/* Sliders */}
          <div className="pt-2 border-t border-[#222C3D] space-y-3">
            <div>
              <div className="flex justify-between text-xs mb-1">
                <label htmlFor="rms-len" className="text-slate-300">RMS TR Length</label>
                <span className="font-mono text-amber-300">{settings.rmsLen}</span>
              </div>
              <input
                id="rms-len"
                type="range"
                min={5}
                max={30}
                step={1}
                value={settings.rmsLen}
                onChange={(e) => update('rmsLen', Number(e.target.value))}
                className="w-full accent-[#E5A93C] cursor-pointer"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <label htmlFor="rms-mult" className="text-slate-300">Base Multiplier</label>
                <span className="font-mono text-slate-200">{settings.baseMult.toFixed(1)}x</span>
              </div>
              <input
                id="rms-mult"
                type="range"
                min={0.8}
                max={4.0}
                step={0.1}
                value={settings.baseMult}
                onChange={(e) => update('baseMult', Number(e.target.value))}
                className="w-full accent-[#E5A93C] cursor-pointer"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <label htmlFor="rms-adapt" className="text-slate-300">ER Adaptation</label>
                <span className="font-mono text-slate-200">{settings.adapt.toFixed(1)}</span>
              </div>
              <input
                id="rms-adapt"
                type="range"
                min={0}
                max={1}
                step={0.1}
                value={settings.adapt}
                onChange={(e) => update('adapt', Number(e.target.value))}
                className="w-full accent-[#E5A93C] cursor-pointer"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <label htmlFor="rms-min-er" className="text-slate-300">Min Efficiency</label>
                <span className="font-mono text-slate-200">{settings.minER.toFixed(2)}</span>
              </div>
              <input
                id="rms-min-er"
                type="range"
                min={0}
                max={0.5}
                step={0.01}
                value={settings.minER}
                onChange={(e) => update('minER', Number(e.target.value))}
                className="w-full accent-[#E5A93C] cursor-pointer"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <label htmlFor="rms-min-pb" className="text-slate-300">Min HA Pullback</label>
                <span className="font-mono text-slate-200">{settings.minPb} bars</span>
              </div>
              <input
                id="rms-min-pb"
                type="range"
                min={1}
                max={6}
                step={1}
                value={settings.minPb}
                onChange={(e) => update('minPb', Number(e.target.value))}
                className="w-full accent-[#E5A93C] cursor-pointer"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <label htmlFor="rms-tp-r" className="text-slate-300">Target (R)</label>
                <span className="font-mono text-emerald-300">{settings.tpR.toFixed(2)}R</span>
              </div>
              <input
                id="rms-tp-r"
                type="range"
                min={1.0}
                max={6.0}
                step={0.25}
                value={settings.tpR}
                onChange={(e) => update('tpR', Number(e.target.value))}
                className="w-full accent-[#E5A93C] cursor-pointer"
              />
            </div>
          </div>

          {/* Display Toggles */}
          <div className="pt-2 border-t border-[#222C3D] space-y-2">
            <label className="flex items-center justify-between text-xs text-slate-300 cursor-pointer">
              <span>Heikin Ashi Overlay</span>
              <input
                type="checkbox"
                checked={settings.showHA}
                onChange={(e) => update('showHA', e.target.checked)}
                className="w-4 h-4 accent-[#E5A93C] rounded cursor-pointer"
              />
            </label>
            <label className="flex items-center justify-between text-xs text-slate-300 cursor-pointer">
              <span>Trail Gradient & Glow</span>
              <input
                type="checkbox"
                checked={settings.showGrad}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setSettings((prev) => ({
                    ...prev,
                    showGrad: checked,
                    showGlow: checked,
                  }));
                }}
                className="w-4 h-4 accent-[#E5A93C] rounded cursor-pointer"
              />
            </label>
            <label className="flex items-center justify-between text-xs text-slate-300 cursor-pointer">
              <span>Trade Levels (SL / TP)</span>
              <input
                type="checkbox"
                checked={settings.showLevels}
                onChange={(e) => update('showLevels', e.target.checked)}
                className="w-4 h-4 accent-[#E5A93C] rounded cursor-pointer"
              />
            </label>
            <label className="flex items-center justify-between text-xs text-slate-300 cursor-pointer">
              <span>Info Panel Overlay</span>
              <input
                type="checkbox"
                checked={settings.showPanel}
                onChange={(e) => update('showPanel', e.target.checked)}
                className="w-4 h-4 accent-[#E5A93C] rounded cursor-pointer"
              />
            </label>
          </div>
        </div>
      </aside>

      {/* Center Chart */}
      <div className="order-1 lg:order-2 flex-1 flex flex-col min-w-0 min-h-[440px] lg:min-h-0">
        <RmsPullbackCanvas
          bars={result.bars}
          trades={trades}
          summary={summary}
          settings={settings}
          timeframe={timeframe}
          onTimeframeChange={onTimeframeChange}
          scenarioLabel={scenarioLabel}
          selectedTradeId={selectedTradeId}
        />
      </div>

      {/* Right Script Audit & Trades Panel */}
      <section
        aria-label="RMS Pullback evaluation and trade ledger"
        className="order-3 w-full lg:w-[340px] shrink-0 bg-[#131A26] border-t lg:border-t-0 lg:border-l border-[#222C3D] flex flex-col overflow-hidden"
      >
        {/* KPI Strip */}
        <div className="grid grid-cols-4 border-b border-[#222C3D] bg-[#0F1520]">
          <div className="p-2.5 border-r border-[#222C3D]">
            <div className="text-[10px] text-slate-400">Net Return</div>
            <div
              className={`text-xs font-mono font-semibold tabular-nums mt-0.5 ${
                summary.netReturnPct >= 0 ? 'text-emerald-300' : 'text-rose-300'
              }`}
            >
              {summary.netReturnPct >= 0 ? '+' : ''}
              {summary.netReturnPct.toFixed(2)}%
            </div>
          </div>
          <div className="p-2.5 border-r border-[#222C3D]">
            <div className="text-[10px] text-slate-400">Win Rate</div>
            <div className="text-xs font-mono font-semibold tabular-nums text-slate-100 mt-0.5">
              {summary.closedTrades > 0 ? `${summary.winRatePct.toFixed(0)}%` : '—'}
            </div>
          </div>
          <div className="p-2.5 border-r border-[#222C3D]">
            <div className="text-[10px] text-slate-400">Profit Fac</div>
            <div className="text-xs font-mono font-semibold tabular-nums text-amber-300 mt-0.5">
              {summary.profitFactor.toFixed(2)}
            </div>
          </div>
          <div className="p-2.5">
            <div className="text-[10px] text-slate-400">Max DD</div>
            <div className="text-xs font-mono font-semibold tabular-nums text-rose-300 mt-0.5">
              {summary.maxDrawdownPct.toFixed(2)}%
            </div>
          </div>
        </div>

        {/* Sub-tabs: Script Audit vs Trades */}
        <div className="px-3 py-2 border-b border-[#222C3D] flex items-center gap-2">
          <button
            type="button"
            onClick={() => setRightTab('audit')}
            className={`flex-1 py-1.5 px-2 text-xs font-medium rounded transition-colors cursor-pointer ${
              rightTab === 'audit'
                ? 'bg-[#222C3D] text-amber-300'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Script Audit
          </button>
          <button
            type="button"
            onClick={() => setRightTab('trades')}
            className={`flex-1 py-1.5 px-2 text-xs font-medium rounded transition-colors cursor-pointer ${
              rightTab === 'trades'
                ? 'bg-[#222C3D] text-amber-300'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Trades ({trades.length})
          </button>
        </div>

        {rightTab === 'audit' ? (
          <div className="flex-1 overflow-y-auto p-3.5 space-y-3 text-xs">
            {/* Live Original vs Fixed Comparison */}
            <div className="rounded-md bg-[#0B0F17] border border-[#222C3D] p-3">
              <div className="text-[11px] font-semibold text-slate-200 mb-2">
                Live Backtest Comparison ({timeframe})
              </div>
              <div className="grid grid-cols-3 gap-2 text-[11px] font-mono tabular-nums border-b border-[#222C3D] pb-1.5 mb-1.5 text-slate-400">
                <span>Mode</span>
                <span className="text-right">Return</span>
                <span className="text-right">Trades</span>
              </div>
              <div className="grid grid-cols-3 gap-2 text-[11px] font-mono tabular-nums py-1">
                <span className="text-amber-300">Original</span>
                <span
                  className={`text-right ${
                    originalComparison.summary.netReturnPct >= 0
                      ? 'text-emerald-300'
                      : 'text-rose-300'
                  }`}
                >
                  {originalComparison.summary.netReturnPct >= 0 ? '+' : ''}
                  {originalComparison.summary.netReturnPct.toFixed(2)}%
                </span>
                <span className="text-right text-slate-300">
                  {originalComparison.summary.totalTrades}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2 text-[11px] font-mono tabular-nums py-1">
                <span className="text-emerald-300">Fixed loBand</span>
                <span
                  className={`text-right ${
                    fixedComparison.summary.netReturnPct >= 0
                      ? 'text-emerald-300'
                      : 'text-rose-300'
                  }`}
                >
                  {fixedComparison.summary.netReturnPct >= 0 ? '+' : ''}
                  {fixedComparison.summary.netReturnPct.toFixed(2)}%
                </span>
                <span className="text-right text-slate-300">
                  {fixedComparison.summary.totalTrades}
                </span>
              </div>
            </div>

            {/* Bug 1 */}
            <div className="rounded-md bg-rose-950/25 border border-rose-800/50 p-3 space-y-1.5">
              <div className="flex items-center gap-1.5 font-semibold text-rose-300">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Bug: Bull Trail Typo (prevUp vs prevLo)</span>
              </div>
              <p className="text-slate-300 leading-relaxed">
                Line 88 checks{' '}
                <code className="font-mono text-rose-200">rawLo &gt; prevUp</code> instead of{' '}
                <code className="font-mono text-emerald-200">rawLo &gt; prevLo</code>. Since the
                lower band is almost always below the upper band, <code className="font-mono">loBand</code>{' '}
                fails to ratchet upward during uptrends unless <code className="font-mono">close[1] &lt; prevLo</code>.
              </p>
            </div>

            {/* Caution 2 */}
            <div className="rounded-md bg-amber-950/25 border border-amber-800/50 p-3 space-y-1.5">
              <div className="flex items-center gap-1.5 font-semibold text-amber-300">
                <Info className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Sizing &amp; Fill Timing Drift</span>
              </div>
              <p className="text-slate-300 leading-relaxed">
                With <code className="font-mono">process_orders_on_close = false</code>, entries fill at
                next-bar open while <code className="font-mono">riskL</code>/<code className="font-mono">riskS</code>{' '}
                and initial <code className="font-mono">strategy.exit</code> levels assume signal-bar{' '}
                <code className="font-mono">close</code>. Gaps alter true R-risk slightly.
              </p>
            </div>

            {/* Caution 3 */}
            <div className="rounded-md bg-[#0B0F17] border border-[#222C3D] p-3 space-y-1.5">
              <div className="flex items-center gap-1.5 font-semibold text-slate-200">
                <Info className="w-3.5 h-3.5 text-cyan-300 shrink-0" aria-hidden="true" />
                <span>Age Guard Cold-Start</span>
              </div>
              <p className="text-slate-400 leading-relaxed">
                The 85th-percentile age guard stays inactive until{' '}
                <code className="font-mono">minSample = 6</code> same-direction trends finish, so early
                windows on short histories bypass trend-exhaustion filtering.
              </p>
            </div>

            {/* Strengths */}
            <div className="rounded-md bg-emerald-950/20 border border-emerald-800/40 p-3 space-y-1.5">
              <div className="flex items-center gap-1.5 font-semibold text-emerald-300">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Architecture Strengths</span>
              </div>
              <p className="text-slate-300 leading-relaxed">
                Root-mean-square True Range reacts faster to spike volatility than ATR; Kaufman ER
                dynamically widens bands in chop (1.3x) and tightens in clean trends (0.7x); and
                1.0R trailing arming protects winners cleanly.
              </p>
            </div>
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto divide-y divide-[#222C3D]">
            {trades.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-400">
                No trades triggered under the current filters on this feed. Try lowering Min
                Efficiency or switching timeframe.
              </div>
            ) : (
              trades.map((tr) => (
                <button
                  key={tr.id}
                  type="button"
                  onClick={() => setSelectedTradeId(tr.id)}
                  className={`w-full text-left px-3.5 py-2.5 transition-colors cursor-pointer ${
                    selectedTradeId === tr.id
                      ? 'bg-[#1D2738]'
                      : 'hover:bg-[#182030]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span
                      className={`font-semibold ${
                        tr.side === 'LONG' ? 'text-[#00E0A0]' : 'text-[#FF3D81]'
                      }`}
                    >
                      {tr.side} · {tr.grade}
                    </span>
                    <span
                      className={`font-mono font-semibold tabular-nums ${
                        tr.pnlDollars >= 0 ? 'text-emerald-300' : 'text-rose-300'
                      }`}
                    >
                      {tr.pnlDollars >= 0 ? '+' : ''}${tr.pnlDollars.toFixed(2)} (
                      {tr.rMultiple >= 0 ? '+' : ''}
                      {tr.rMultiple.toFixed(2)}R)
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[11px] font-mono text-slate-300 mt-1">
                    <span>
                      ${tr.entryPrice.toFixed(2)} →{' '}
                      {tr.exitPrice !== null ? `$${tr.exitPrice.toFixed(2)}` : 'Open'}
                    </span>
                    <span className="text-slate-400">{tr.exitReason}</span>
                  </div>
                  <div className="text-[10px] font-mono text-slate-500 mt-0.5">
                    {tr.entryTime}
                    {tr.exitTime ? ` → ${tr.exitTime}` : ''}
                  </div>
                </button>
              ))
            )}
          </div>
        )}
      </section>
    </main>
  );
};
