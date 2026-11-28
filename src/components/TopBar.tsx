import React from 'react';
import { ImagePlus } from 'lucide-react';

export type ActiveTab = 'workbench' | 'ledger' | 'guide' | 'rms';

interface TopBarProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  onOpenImportModal: () => void;
  onOpenMatchPhoto: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  activeTab,
  onSelectTab,
  onOpenImportModal,
  onOpenMatchPhoto,
}) => {
  return (
    <header className="h-14 px-5 border-b border-[#222C3D] bg-[#0B0F17] flex items-center justify-between gap-8 shrink-0">
      {/* Zone 1: Single text element wordmark */}
      <button
        type="button"
        onClick={() => onSelectTab('workbench')}
        className="font-display text-lg font-bold tracking-tight text-slate-50 hover:text-amber-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 rounded-sm"
      >
        AurumCut
      </button>

      {/* Zone 2: 4 concise single-line nav links */}
      <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-7">
        <button
          type="button"
          onClick={() => onSelectTab('workbench')}
          className={`text-sm font-medium py-4 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-400 ${
            activeTab === 'workbench'
              ? 'border-amber-400 text-slate-50'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          Chart Workbench
        </button>
        <button
          type="button"
          onClick={() => onSelectTab('ledger')}
          className={`text-sm font-medium py-4 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-400 ${
            activeTab === 'ledger'
              ? 'border-amber-400 text-slate-50'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          Zone Ledger
        </button>
        <button
          type="button"
          onClick={() => onSelectTab('guide')}
          className={`text-sm font-medium py-4 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-400 ${
            activeTab === 'guide'
              ? 'border-amber-400 text-slate-50'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          Rule Guide
        </button>
        <button
          type="button"
          onClick={() => onSelectTab('rms')}
          className={`text-sm font-medium py-4 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-400 ${
            activeTab === 'rms'
              ? 'border-amber-400 text-slate-50'
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          RMS Pullback
        </button>
        <button
          type="button"
          onClick={onOpenImportModal}
          className="text-sm font-medium py-4 border-b-2 border-transparent text-slate-400 hover:text-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-400"
        >
          Import OHLC
        </button>
      </nav>

      {/* Zone 3: 1 primary CTA */}
      <div className="flex items-center shrink-0">
        <button
          type="button"
          onClick={onOpenMatchPhoto}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-[#E5A93C] hover:bg-[#EEB852] text-[#0B0F17] text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300"
        >
          <ImagePlus className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Match Photo</span>
        </button>
      </div>
    </header>
  );
};
