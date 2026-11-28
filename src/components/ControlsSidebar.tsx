import React from 'react';
import { Code2, Download, RotateCcw, Trash2 } from 'lucide-react';
import type {
  DetectorSettings,
  DirectionFilter,
  HaircutDetectionMode,
  MitigationRule,
} from '../types/chart';

interface ControlsSidebarProps {
  settings: DetectorSettings;
  onChange: (next: DetectorSettings) => void;
  onResetDefaults: () => void;
  onExportZones: () => void;
  onExportPineScript: () => void;
  customZoneCount: number;
  onClearCustomZones: () => void;
}

export const ControlsSidebar: React.FC<ControlsSidebarProps> = ({
  settings,
  onChange,
  onResetDefaults,
  onExportZones,
  onExportPineScript,
  customZoneCount,
  onClearCustomZones,
}) => {
  const update = <K extends keyof DetectorSettings>(key: K, value: DetectorSettings[K]) => {
    onChange({ ...settings, [key]: value });
  };

  return (
    <aside
      aria-label="Haircut detection parameters"
      className="w-full lg:w-[272px] shrink-0 bg-[#131A26] border-b lg:border-b-0 lg:border-r border-[#222C3D] flex flex-col overflow-y-auto"
    >
      <div className="p-4 border-b border-[#222C3D] flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-slate-100">Detection Rules</h2>
        <button
          type="button"
          onClick={onResetDefaults}
          aria-label="Reset detection rules to defaults"
          className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-amber-300 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-amber-400 rounded-sm px-1.5 py-1"
        >
          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Reset</span>
        </button>
      </div>

      <div className="p-4 space-y-5 flex-1">
        {/* Haircut Mode */}
        <div>
          <span className="block text-xs font-medium text-slate-300 mb-2">
            Haircut Type
          </span>
          <div className="grid grid-cols-3 gap-1 p-1 bg-[#0B0F17] rounded-md border border-[#222C3D]">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'wick', label: 'Wicks' },
                { id: 'shaved', label: 'Shaved' },
              ] as { id: HaircutDetectionMode; label: string }[]
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => update('mode', opt.id)}
                className={`py-1.5 px-2 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                  settings.mode === opt.id
                    ? 'bg-[#222C3D] text-amber-300'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Direction Filter */}
        <div>
          <span className="block text-xs font-medium text-slate-300 mb-2">
            Candle Side
          </span>
          <div className="grid grid-cols-3 gap-1 p-1 bg-[#0B0F17] rounded-md border border-[#222C3D]">
            {(
              [
                { id: 'both', label: 'Both' },
                { id: 'upper', label: 'Upper' },
                { id: 'lower', label: 'Lower' },
              ] as { id: DirectionFilter; label: string }[]
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => update('directionFilter', opt.id)}
                className={`py-1.5 px-2 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                  settings.directionFilter === opt.id
                    ? 'bg-[#222C3D] text-slate-50'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Wick-to-Body Ratio */}
        <div className="pt-1 border-t border-[#222C3D]">
          <div className="flex items-center justify-between text-xs mb-1.5 mt-3">
            <label htmlFor="wick-ratio-slider" className="text-slate-300 font-medium">
              Wick / Body Ratio
            </label>
            <span className="font-mono tabular-nums text-amber-300">
              {settings.wickBodyRatio.toFixed(2)}x
            </span>
          </div>
          <input
            id="wick-ratio-slider"
            type="range"
            min={0.35}
            max={2.5}
            step={0.05}
            value={settings.wickBodyRatio}
            onChange={(e) => update('wickBodyRatio', Number(e.target.value))}
            className="w-full accent-[#E5A93C] cursor-pointer"
          />
          <p className="text-[11px] text-slate-400 mt-1">
            Marks shadows exceeding {settings.wickBodyRatio.toFixed(2)}x the candle body.
          </p>
        </div>

        {/* Min Wick USD */}
        <div>
          <div className="flex items-center justify-between text-xs mb-1.5">
            <label htmlFor="min-wick-slider" className="text-slate-300 font-medium">
              Min Wick Span
            </label>
            <span className="font-mono tabular-nums text-slate-200">
              ${settings.minWickDollars.toFixed(2)}
            </span>
          </div>
          <input
            id="min-wick-slider"
            type="range"
            min={0.5}
            max={12.0}
            step={0.5}
            value={settings.minWickDollars}
            onChange={(e) => update('minWickDollars', Number(e.target.value))}
            className="w-full accent-[#E5A93C] cursor-pointer"
          />
        </div>

        {/* Shaved Edge Tolerance */}
        <div>
          <div className="flex items-center justify-between text-xs mb-1.5">
            <label htmlFor="shaved-tol-slider" className="text-slate-300 font-medium">
              Shaved Tolerance
            </label>
            <span className="font-mono tabular-nums text-slate-200">
              ${settings.shavedToleranceDollars.toFixed(2)}
            </span>
          </div>
          <input
            id="shaved-tol-slider"
            type="range"
            min={0.05}
            max={1.2}
            step={0.05}
            value={settings.shavedToleranceDollars}
            onChange={(e) => update('shavedToleranceDollars', Number(e.target.value))}
            className="w-full accent-[#E5A93C] cursor-pointer"
          />
          <p className="text-[11px] text-slate-400 mt-1">
            Max residual wick on flat-open/close institutional candles.
          </p>
        </div>

        {/* Mitigation Rule */}
        <div className="pt-3 border-t border-[#222C3D]">
          <label
            htmlFor="mitigation-rule-select"
            className="block text-xs font-medium text-slate-300 mb-1.5"
          >
            Mitigation Criteria
          </label>
          <select
            id="mitigation-rule-select"
            value={settings.mitigationRule}
            onChange={(e) => update('mitigationRule', e.target.value as MitigationRule)}
            className="w-full px-3 py-2 rounded-md bg-[#0B0F17] border border-[#222C3D] text-xs text-slate-100 focus-visible:outline-2 focus-visible:outline-amber-400 cursor-pointer"
          >
            <option value="full_fill">Full Wick Fill (Extreme Touch)</option>
            <option value="midpoint_touch">50% Equilibrium (CE Touch)</option>
          </select>
        </div>

        {/* Display Checkboxes */}
        <div className="space-y-2.5 pt-2">
          <label className="flex items-center justify-between gap-3 text-xs text-slate-300 cursor-pointer">
            <span>Show Mitigated Zones</span>
            <input
              type="checkbox"
              checked={settings.showMitigated}
              onChange={(e) => update('showMitigated', e.target.checked)}
              className="w-4 h-4 accent-[#E5A93C] rounded cursor-pointer"
            />
          </label>
          <label className="flex items-center justify-between gap-3 text-xs text-slate-300 cursor-pointer">
            <span>50% Midpoint Line (CE)</span>
            <input
              type="checkbox"
              checked={settings.showMidpointCE}
              onChange={(e) => update('showMidpointCE', e.target.checked)}
              className="w-4 h-4 accent-[#E5A93C] rounded cursor-pointer"
            />
          </label>
          <label className="flex items-center justify-between gap-3 text-xs text-slate-300 cursor-pointer">
            <span>Trim Box at Mitigation</span>
            <input
              type="checkbox"
              checked={settings.stopAtMitigation}
              onChange={(e) => update('stopAtMitigation', e.target.checked)}
              className="w-4 h-4 accent-[#E5A93C] rounded cursor-pointer"
            />
          </label>
        </div>
      </div>

      <div className="p-4 border-t border-[#222C3D] space-y-2">
        <button
          type="button"
          onClick={onExportZones}
          className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-md bg-[#1B2434] hover:bg-[#243044] border border-[#2B384F] text-xs font-medium text-slate-100 transition-colors cursor-pointer whitespace-nowrap"
        >
          <Download className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Export Marked Zones</span>
        </button>

        <button
          type="button"
          onClick={onExportPineScript}
          className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-md bg-[#0B0F17] hover:bg-[#1B2434] border border-[#2B384F] text-xs font-medium text-amber-300 transition-colors cursor-pointer whitespace-nowrap"
        >
          <Code2 className="w-3.5 h-3.5" aria-hidden="true" />
          <span>TradingView Pine Script</span>
        </button>

        {customZoneCount > 0 && (
          <button
            type="button"
            onClick={onClearCustomZones}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-md bg-transparent hover:bg-red-950/40 border border-red-900/50 text-xs font-medium text-red-300 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Clear {customZoneCount} Custom Zone{customZoneCount > 1 ? 's' : ''}</span>
          </button>
        )}
      </div>
    </aside>
  );
};
