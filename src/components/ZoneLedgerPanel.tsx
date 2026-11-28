import React, { useMemo, useState } from 'react';
import { Search, Trash2 } from 'lucide-react';
import type { HaircutZone, ZoneStats } from '../types/chart';

interface ZoneLedgerPanelProps {
  zones: HaircutZone[];
  stats: ZoneStats;
  selectedZoneId: string | null;
  onSelectZone: (zone: HaircutZone) => void;
  onDeleteCustomZone: (id: string) => void;
  onResetFilters: () => void;
  fullWidth?: boolean;
}

type StatusFilter = 'all' | 'active' | 'mitigated';

export const ZoneLedgerPanel: React.FC<ZoneLedgerPanelProps> = ({
  zones,
  stats,
  selectedZoneId,
  onSelectZone,
  onDeleteCustomZone,
  onResetFilters,
  fullWidth = false,
}) => {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [query, setQuery] = useState('');

  const filteredZones = useMemo(() => {
    const q = query.trim().toLowerCase();
    return zones.filter((z) => {
      if (statusFilter === 'active' && z.mitigated) return false;
      if (statusFilter === 'mitigated' && !z.mitigated) return false;
      if (!q) return true;
      return (
        z.label.toLowerCase().includes(q) ||
        z.candleTime.toLowerCase().includes(q) ||
        z.priceLow.toFixed(2).includes(q) ||
        z.priceHigh.toFixed(2).includes(q)
      );
    });
  }, [zones, statusFilter, query]);

  return (
    <section
      aria-label="Marked haircut zones ledger"
      className={`${
        fullWidth ? 'flex-1 max-w-6xl mx-auto w-full my-6 rounded-lg border border-[#222C3D]' : 'w-full lg:w-[340px] shrink-0 border-t lg:border-t-0 lg:border-l border-[#222C3D]'
      } bg-[#131A26] flex flex-col overflow-hidden`}
    >
      {/* 4-column summary strip with hairline dividers */}
      <div className="grid grid-cols-4 divide-x divide-[#222C3D] border-b border-[#222C3D] bg-[#0F1520]">
        <div className="p-3">
          <div className="text-[11px] text-slate-400">Marked</div>
          <div className="text-base font-semibold font-mono tabular-nums text-slate-100 mt-0.5">
            {stats.total}
          </div>
        </div>
        <div className="p-3">
          <div className="text-[11px] text-slate-400">Active</div>
          <div className="text-base font-semibold font-mono tabular-nums text-amber-300 mt-0.5">
            {stats.active}
          </div>
        </div>
        <div className="p-3">
          <div className="text-[11px] text-slate-400">Mitigated</div>
          <div className="text-base font-semibold font-mono tabular-nums text-slate-300 mt-0.5">
            {stats.mitigated}
          </div>
        </div>
        <div className="p-3">
          <div className="text-[11px] text-slate-400">Avg Span</div>
          <div className="text-base font-semibold font-mono tabular-nums text-slate-100 mt-0.5">
            ${stats.avgWidthDollars.toFixed(1)}
          </div>
        </div>
      </div>

      {/* Filter & search controls */}
      <div className="p-3 border-b border-[#222C3D] space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-100">Haircut Zones</h2>
          <div className="flex items-center gap-1 p-0.5 bg-[#0B0F17] rounded border border-[#222C3D]">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'active', label: 'Active' },
                { id: 'mitigated', label: 'Filled' },
              ] as { id: StatusFilter; label: string }[]
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`px-2 py-1 text-[11px] font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                  statusFilter === tab.id
                    ? 'bg-[#222C3D] text-slate-50'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="relative">
          <Search
            className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by price, time, or type..."
            aria-label="Filter haircut zones"
            className="w-full pl-8 pr-3 py-1.5 text-xs bg-[#0B0F17] border border-[#222C3D] rounded-md text-slate-100 placeholder:text-slate-500 focus-visible:outline-2 focus-visible:outline-amber-400"
          />
        </div>
      </div>

      {/* Zone rows */}
      <div className="flex-1 overflow-y-auto divide-y divide-[#1C2536]">
        {filteredZones.length === 0 ? (
          <div className="p-8 text-center">
            <p className="text-sm font-medium text-slate-200">No haircut zones match</p>
            <p className="text-xs text-slate-400 mt-1.5">
              Adjust your wick ratio, shaved tolerance, or status filter to view zones on XAU/USD.
            </p>
            <button
              type="button"
              onClick={() => {
                setStatusFilter('all');
                setQuery('');
                onResetFilters();
              }}
              className="mt-4 px-3.5 py-2 rounded-md bg-[#222C3D] hover:bg-[#2C394E] text-xs font-medium text-slate-100 transition-colors cursor-pointer"
            >
              Reset Thresholds
            </button>
          </div>
        ) : (
          filteredZones.map((zone) => {
            const isSelected = zone.id === selectedZoneId;
            const typeTextColor = zone.isManual
              ? 'text-slate-200'
              : zone.kind === 'shaved_low'
              ? 'text-cyan-300'
              : zone.kind === 'shaved_high'
              ? 'text-purple-300'
              : zone.direction === 'upper'
              ? 'text-red-400'
              : 'text-yellow-300';

            return (
              <div
                key={zone.id}
                className={`flex items-center justify-between gap-2 px-3 py-2.5 transition-colors ${
                  isSelected
                    ? 'bg-amber-500/12'
                    : 'hover:bg-[#182130]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelectZone(zone)}
                  className="flex-1 text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-400 rounded-sm"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className={`text-xs font-semibold ${typeTextColor}`}>
                      {zone.label}
                    </span>
                    <span
                      className={`text-[11px] font-medium ${
                        zone.mitigated ? 'text-slate-400' : 'text-emerald-400'
                      }`}
                    >
                      {zone.mitigated ? 'Mitigated' : 'Active'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 mt-1 text-[11px] font-mono tabular-nums text-slate-300">
                    <span>
                      ${zone.priceLow.toFixed(2)} – ${zone.priceHigh.toFixed(2)}
                    </span>
                    <span className="text-slate-400">${zone.widthDollars.toFixed(2)}</span>
                  </div>
                  <div className="flex items-center gap-2 mt-0.5 text-[11px] text-slate-400 font-mono tabular-nums">
                    <span>{zone.candleTime}</span>
                    {!zone.isManual && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>W/B {zone.wickToBodyRatio.toFixed(2)}x</span>
                      </>
                    )}
                  </div>
                </button>

                {zone.isManual && (
                  <button
                    type="button"
                    onClick={() => onDeleteCustomZone(zone.id)}
                    aria-label={`Delete custom zone ${zone.priceLow.toFixed(2)} to ${zone.priceHigh.toFixed(2)}`}
                    className="p-1.5 rounded text-slate-400 hover:text-rose-300 hover:bg-rose-950/40 transition-colors cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
            );
          })
        )}
      </div>
    </section>
  );
};
