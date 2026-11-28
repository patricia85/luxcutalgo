import React from 'react';
import { ArrowRight } from 'lucide-react';
import type { DetectorSettings } from '../types/chart';

interface RuleGuideViewProps {
  onApplyPreset: (partial: Partial<DetectorSettings>) => void;
}

export const RuleGuideView: React.FC<RuleGuideViewProps> = ({ onApplyPreset }) => {
  return (
    <main className="flex-1 overflow-y-auto px-6 py-8">
      <div className="max-w-5xl mx-auto space-y-8">
        <div className="border-b border-[#222C3D] pb-6">
          <h1 className="font-display text-2xl font-bold text-slate-50 tracking-tight text-balance">
            XAU/USD Candle Haircut Structures
          </h1>
          <p className="text-sm text-slate-300 mt-2 max-w-2xl leading-relaxed">
            Gold price action produces two primary haircut signatures on candlestick charts:
            extended rejection wicks that get trimmed on retests, and shaved open/close edges
            where institutional orderflow leaves zero residual shadow.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Card 1: Upper Wick Haircut */}
          <article className="bg-[#131A26] border border-[#222C3D] rounded-lg p-5 flex flex-col justify-between gap-4">
            <div className="flex items-start gap-4">
              <svg
                width="68"
                height="96"
                viewBox="0 0 68 96"
                className="shrink-0 bg-[#0B0F17] rounded border border-[#222C3D]"
                aria-hidden="true"
              >
                <rect x="34" y="14" width="30" height="38" fill="rgba(239,68,68,0.3)" stroke="#F87171" strokeWidth="1" />
                <line x1="34" y1="33" x2="64" y2="33" stroke="#F87171" strokeDasharray="3 3" strokeWidth="1" />
                <line x1="34" y1="14" x2="34" y2="82" stroke="#EF4444" strokeWidth="2" />
                <rect x="25" y="52" width="18" height="22" fill="#DC2626" />
              </svg>
              <div>
                <h2 className="text-base font-semibold text-slate-100">
                  01. Upper Wick Haircut
                </h2>
                <p className="text-xs text-slate-300 mt-1.5 leading-relaxed">
                  Marks the upper rejection shadow from <span className="font-mono text-slate-100">max(Open, Close)</span> to{' '}
                  <span className="font-mono text-slate-100">High</span> when the upper wick exceeds your Wick/Body threshold.
                  Remains active until a subsequent candle trades through the extreme.
                </p>
              </div>
            </div>
            <div className="pt-3 border-t border-[#222C3D] flex items-center justify-between">
              <span className="text-xs font-mono text-slate-400">Supply · Liquidity Sweep</span>
              <button
                type="button"
                onClick={() =>
                  onApplyPreset({
                    mode: 'wick',
                    directionFilter: 'upper',
                    wickBodyRatio: 0.9,
                    showMidpointCE: true,
                  })
                }
                className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-300 hover:text-amber-200 cursor-pointer"
              >
                <span>Highlight on Chart</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </article>

          {/* Card 2: Lower Wick Haircut */}
          <article className="bg-[#131A26] border border-[#222C3D] rounded-lg p-5 flex flex-col justify-between gap-4">
            <div className="flex items-start gap-4">
              <svg
                width="68"
                height="96"
                viewBox="0 0 68 96"
                className="shrink-0 bg-[#0B0F17] rounded border border-[#222C3D]"
                aria-hidden="true"
              >
                <rect x="34" y="44" width="30" height="38" fill="rgba(250,204,21,0.3)" stroke="#FACC15" strokeWidth="1" />
                <line x1="34" y1="63" x2="64" y2="63" stroke="#FACC15" strokeDasharray="3 3" strokeWidth="1" />
                <line x1="34" y1="14" x2="34" y2="82" stroke="#22C55E" strokeWidth="2" />
                <rect x="25" y="22" width="18" height="22" fill="#16A34A" />
              </svg>
              <div>
                <h2 className="text-base font-semibold text-slate-100">
                  02. Lower Wick Haircut
                </h2>
                <p className="text-xs text-slate-300 mt-1.5 leading-relaxed">
                  Marks the lower stop-hunt wick from <span className="font-mono text-slate-100">Low</span> to{' '}
                  <span className="font-mono text-slate-100">min(Open, Close)</span>.
                  Gold frequently retests the 50% Consequent Encroachment (CE) before continuing higher.
                </p>
              </div>
            </div>
            <div className="pt-3 border-t border-[#222C3D] flex items-center justify-between">
              <span className="text-xs font-mono text-slate-400">Demand · Stop Sweep</span>
              <button
                type="button"
                onClick={() =>
                  onApplyPreset({
                    mode: 'wick',
                    directionFilter: 'lower',
                    wickBodyRatio: 0.9,
                    showMidpointCE: true,
                  })
                }
                className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-300 hover:text-amber-200 cursor-pointer"
              >
                <span>Highlight on Chart</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </article>

          {/* Card 3: Shaved High */}
          <article className="bg-[#131A26] border border-[#222C3D] rounded-lg p-5 flex flex-col justify-between gap-4">
            <div className="flex items-start gap-4">
              <svg
                width="68"
                height="96"
                viewBox="0 0 68 96"
                className="shrink-0 bg-[#0B0F17] rounded border border-[#222C3D]"
                aria-hidden="true"
              >
                <rect x="34" y="20" width="30" height="10" fill="rgba(168,85,247,0.35)" stroke="#C084FC" strokeWidth="1" />
                <line x1="34" y1="20" x2="34" y2="80" stroke="#EF4444" strokeWidth="2" />
                <rect x="25" y="20" width="18" height="44" fill="#DC2626" />
              </svg>
              <div>
                <h2 className="text-base font-semibold text-slate-100">
                  03. Shaved High (Flat-Top Bearish)
                </h2>
                <p className="text-xs text-slate-300 mt-1.5 leading-relaxed">
                  Bearish impulse candles whose upper wick is within your shaved tolerance (default{' '}
                  <span className="font-mono text-slate-100">≤ $0.35</span>). Signals immediate aggressive selling
                  from the open with an unmitigated ceiling.
                </p>
              </div>
            </div>
            <div className="pt-3 border-t border-[#222C3D] flex items-center justify-between">
              <span className="text-xs font-mono text-slate-400">Bearish Haircut Edge</span>
              <button
                type="button"
                onClick={() =>
                  onApplyPreset({
                    mode: 'shaved',
                    directionFilter: 'upper',
                    shavedToleranceDollars: 0.35,
                  })
                }
                className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-300 hover:text-amber-200 cursor-pointer"
              >
                <span>Highlight on Chart</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </article>

          {/* Card 4: Shaved Low */}
          <article className="bg-[#131A26] border border-[#222C3D] rounded-lg p-5 flex flex-col justify-between gap-4">
            <div className="flex items-start gap-4">
              <svg
                width="68"
                height="96"
                viewBox="0 0 68 96"
                className="shrink-0 bg-[#0B0F17] rounded border border-[#222C3D]"
                aria-hidden="true"
              >
                <rect x="34" y="64" width="30" height="10" fill="rgba(6,182,212,0.35)" stroke="#22D3EE" strokeWidth="1" />
                <line x1="34" y1="16" x2="34" y2="74" stroke="#22C55E" strokeWidth="2" />
                <rect x="25" y="30" width="18" height="44" fill="#16A34A" />
              </svg>
              <div>
                <h2 className="text-base font-semibold text-slate-100">
                  04. Shaved Low (Flat-Bottom Bullish)
                </h2>
                <p className="text-xs text-slate-300 mt-1.5 leading-relaxed">
                  Bullish expansion candles whose lower wick is flat or shaved (
                  <span className="font-mono text-slate-100">≤ $0.35</span>). Marks clean institutional buying
                  initiation levels on M15–H4 Gold charts.
                </p>
              </div>
            </div>
            <div className="pt-3 border-t border-[#222C3D] flex items-center justify-between">
              <span className="text-xs font-mono text-slate-400">Bullish Haircut Edge</span>
              <button
                type="button"
                onClick={() =>
                  onApplyPreset({
                    mode: 'shaved',
                    directionFilter: 'lower',
                    shavedToleranceDollars: 0.35,
                  })
                }
                className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-300 hover:text-amber-200 cursor-pointer"
              >
                <span>Highlight on Chart</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </article>
        </div>
      </div>
    </main>
  );
};
