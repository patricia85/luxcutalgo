import { useEffect, useMemo, useState } from 'react';
import { CandlestickCanvas } from './components/CandlestickCanvas';
import { ControlsSidebar } from './components/ControlsSidebar';
import { ImportOhlcModal } from './components/ImportOhlcModal';
import { MatchPhotoDrawer } from './components/MatchPhotoDrawer';
import { PineScriptModal } from './components/PineScriptModal';
import { RmsPullbackView } from './components/RmsPullbackView';
import { RuleGuideView } from './components/RuleGuideView';
import { TopBar, type ActiveTab } from './components/TopBar';
import { ZoneLedgerPanel } from './components/ZoneLedgerPanel';
import type {
  Candle,
  DetectorSettings,
  HaircutZone,
  PhotoAnalysisResult,
  Timeframe,
} from './types/chart';
import {
  DEFAULT_DETECTOR_SETTINGS,
  computeZoneStats,
  detectHaircutZones,
} from './utils/haircutDetector';
import { DEFAULT_SCENARIO_LABELS, getXauUsdDataset } from './utils/xauusdData';
import type { BrokerProvider } from './utils/brokerFeed';

const STORAGE_KEY_SETTINGS = 'aurumcut.detectorSettings.v1';
const STORAGE_KEY_CUSTOM_ZONES = 'aurumcut.customZones.v1';

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('workbench');
  const [timeframe, setTimeframe] = useState<Timeframe>('1H');
  const [customCandles, setCustomCandles] = useState<Candle[] | null>(null);
  const [customScenarioLabel, setCustomScenarioLabel] = useState<string | null>(null);
  const [activeBroker, setActiveBroker] = useState<BrokerProvider | null>(null);

  const [settings, setSettings] = useState<DetectorSettings>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_SETTINGS);
      if (saved) {
        return {
          ...DEFAULT_DETECTOR_SETTINGS,
          ...JSON.parse(saved),
          mode: 'all',
          directionFilter: 'both',
          showMitigated: true,
        };
      }
    } catch {
      // ignore storage errors
    }
    return DEFAULT_DETECTOR_SETTINGS;
  });

  const [manualZones, setManualZones] = useState<HaircutZone[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_CUSTOM_ZONES);
      if (saved) return JSON.parse(saved) as HaircutZone[];
    } catch {
      // ignore storage errors
    }
    return [];
  });

  const [selectedZoneId, setSelectedZoneId] = useState<string | null>(null);
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [isPhotoDrawerOpen, setIsPhotoDrawerOpen] = useState(false);
  const [isPineScriptOpen, setIsPineScriptOpen] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_SETTINGS, JSON.stringify(settings));
    } catch {
      // ignore
    }
  }, [settings]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_CUSTOM_ZONES, JSON.stringify(manualZones));
    } catch {
      // ignore
    }
  }, [manualZones]);

  const candles = useMemo(
    () => customCandles ?? getXauUsdDataset(timeframe),
    [customCandles, timeframe]
  );

  const scenarioLabel = customScenarioLabel ?? DEFAULT_SCENARIO_LABELS[timeframe];

  const zones = useMemo(
    () => detectHaircutZones(candles, settings, manualZones),
    [candles, settings, manualZones]
  );

  const stats = useMemo(() => computeZoneStats(zones), [zones]);

  const handleTimeframeChange = async (tf: Timeframe) => {
    if (activeBroker) {
      setTimeframe(tf);
      setSelectedZoneId(null);
      try {
        const res = await fetch('/api/broker/candles', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ broker: activeBroker, timeframe: tf, count: 120 }),
        });
        if (res.ok) {
          const data = await res.json();
          setCustomCandles(data.candles);
          setCustomScenarioLabel(`XAU/USD · ${data.label}`);
          return;
        }
      } catch {
        // Fallback to built-in feed if broker fetch fails on switch
      }
    }
    setActiveBroker(null);
    setCustomCandles(null);
    setCustomScenarioLabel(null);
    setTimeframe(tf);
    setSelectedZoneId(null);
  };

  const handleCreateManualZone = (
    draft: Omit<HaircutZone, 'id' | 'mitigated' | 'mitigatedIndex' | 'mitigatedTime'>
  ) => {
    const newZone: HaircutZone = {
      ...draft,
      id: `custom-${Date.now()}`,
      mitigated: false,
      mitigatedIndex: null,
      mitigatedTime: null,
    };
    setManualZones((prev) => [newZone, ...prev]);
    setSelectedZoneId(newZone.id);
  };

  const handleDeleteCustomZone = (id: string) => {
    setManualZones((prev) => prev.filter((z) => z.id !== id));
    if (selectedZoneId === id) setSelectedZoneId(null);
  };

  const handleExportZones = () => {
    const header = 'id,label,direction,candleTime,priceLow,priceHigh,midpoint,widthDollars,wickToBodyRatio,status,mitigatedTime';
    const rows = zones.map((z) =>
      [
        z.id,
        `"${z.label}"`,
        z.direction,
        `"${z.candleTime}"`,
        z.priceLow.toFixed(2),
        z.priceHigh.toFixed(2),
        z.midpoint.toFixed(2),
        z.widthDollars.toFixed(2),
        z.wickToBodyRatio.toFixed(2),
        z.mitigated ? 'Mitigated' : 'Active',
        `"${z.mitigatedTime ?? ''}"`,
      ].join(',')
    );
    const csvContent = [header, ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `xauusd-haircut-zones-${timeframe}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleApplyPhotoAnalysis = (result: PhotoAnalysisResult) => {
    setSettings((prev) => ({
      ...prev,
      mode:
        result.detectedMode === 'wick' || result.detectedMode === 'shaved'
          ? result.detectedMode
          : 'all',
      wickBodyRatio:
        typeof result.wickBodyRatio === 'number' &&
        result.wickBodyRatio >= 0.35 &&
        result.wickBodyRatio <= 2.5
          ? result.wickBodyRatio
          : prev.wickBodyRatio,
      shavedToleranceDollars:
        typeof result.shavedToleranceDollars === 'number' &&
        result.shavedToleranceDollars >= 0.05 &&
        result.shavedToleranceDollars <= 1.2
          ? result.shavedToleranceDollars
          : prev.shavedToleranceDollars,
      showMidpointCE:
        typeof result.showMidpointCE === 'boolean'
          ? result.showMidpointCE
          : prev.showMidpointCE,
      stopAtMitigation:
        typeof result.stopAtMitigation === 'boolean'
          ? result.stopAtMitigation
          : prev.stopAtMitigation,
    }));

    if (Array.isArray(result.observedZones) && result.observedZones.length > 0) {
      const validCustom: HaircutZone[] = result.observedZones
        .filter(
          (oz) =>
            typeof oz.priceLow === 'number' &&
            typeof oz.priceHigh === 'number' &&
            Number.isFinite(oz.priceLow) &&
            Number.isFinite(oz.priceHigh) &&
            oz.priceHigh > oz.priceLow
        )
        .map((oz, idx) => {
          const low = Math.round(oz.priceLow! * 100) / 100;
          const high = Math.round(oz.priceHigh! * 100) / 100;
          const anchorIdx = Math.max(0, candles.length - 12 - idx * 3);
          return {
            id: `photo-zone-${Date.now()}-${idx}`,
            kind: 'custom',
            direction: oz.direction === 'lower' ? 'lower' : 'upper',
            candleIndex: anchorIdx,
            candleTime: candles[anchorIdx]?.time ?? 'Photo Zone',
            priceLow: low,
            priceHigh: high,
            midpoint: Math.round(((low + high) / 2) * 100) / 100,
            widthDollars: Math.round((high - low) * 100) / 100,
            wickToBodyRatio: 0,
            mitigated: false,
            mitigatedIndex: null,
            mitigatedTime: null,
            label: oz.label || 'Photo Zone',
            isManual: true,
          };
        });

      if (validCustom.length > 0) {
        setManualZones((prev) => [...validCustom, ...prev]);
      }
    }

    setActiveTab('workbench');
  };

  return (
    <div className="min-h-screen lg:h-screen bg-[#0B0F17] text-slate-100 flex flex-col lg:overflow-hidden">
      <TopBar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onOpenImportModal={() => setIsImportOpen(true)}
        onOpenMatchPhoto={() => setIsPhotoDrawerOpen(true)}
      />

      <nav
        aria-label="Mobile navigation"
        className="flex md:hidden items-center gap-4 px-4 py-2 border-b border-[#222C3D] bg-[#0F1520] overflow-x-auto shrink-0"
      >
        <button
          type="button"
          onClick={() => setActiveTab('workbench')}
          className={`text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
            activeTab === 'workbench' ? 'text-amber-300' : 'text-slate-400'
          }`}
        >
          Chart Workbench
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('ledger')}
          className={`text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
            activeTab === 'ledger' ? 'text-amber-300' : 'text-slate-400'
          }`}
        >
          Zone Ledger
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('guide')}
          className={`text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
            activeTab === 'guide' ? 'text-amber-300' : 'text-slate-400'
          }`}
        >
          Rule Guide
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('rms')}
          className={`text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
            activeTab === 'rms' ? 'text-amber-300' : 'text-slate-400'
          }`}
        >
          RMS Pullback
        </button>
        <button
          type="button"
          onClick={() => setIsImportOpen(true)}
          className="text-xs font-medium whitespace-nowrap shrink-0 text-slate-400 cursor-pointer"
        >
          Import OHLC
        </button>
      </nav>

      {activeTab === 'workbench' && (
        <main className="flex-1 flex flex-col lg:flex-row min-h-0 lg:overflow-hidden">
          <div className="order-2 lg:order-1 flex lg:flex-col shrink-0">
            <ControlsSidebar
              settings={settings}
              onChange={setSettings}
              onResetDefaults={() => setSettings(DEFAULT_DETECTOR_SETTINGS)}
              onExportZones={handleExportZones}
              onExportPineScript={() => setIsPineScriptOpen(true)}
              customZoneCount={manualZones.length}
              onClearCustomZones={() => setManualZones([])}
            />
          </div>

          <div className="order-1 lg:order-2 flex-1 flex flex-col min-w-0 min-h-[440px] lg:min-h-0">
            <CandlestickCanvas
              candles={candles}
              zones={zones}
              settings={settings}
              timeframe={timeframe}
              onTimeframeChange={handleTimeframeChange}
              scenarioLabel={scenarioLabel}
              selectedZoneId={selectedZoneId}
              onSelectZone={(z) => setSelectedZoneId(z?.id ?? null)}
              onCreateManualZone={handleCreateManualZone}
              onShowAllZones={() =>
                setSettings((prev) => ({
                  ...prev,
                  mode: 'all',
                  directionFilter: 'both',
                  showMitigated: true,
                }))
              }
            />
          </div>

          <div className="order-3 flex lg:flex-col shrink-0">
            <ZoneLedgerPanel
              zones={zones}
              stats={stats}
              selectedZoneId={selectedZoneId}
              onSelectZone={(z) => setSelectedZoneId(z.id)}
              onDeleteCustomZone={handleDeleteCustomZone}
              onResetFilters={() => setSettings(DEFAULT_DETECTOR_SETTINGS)}
            />
          </div>
        </main>
      )}

      {activeTab === 'ledger' && (
        <main className="flex-1 flex flex-col min-h-0 overflow-hidden px-4">
          <ZoneLedgerPanel
            fullWidth
            zones={zones}
            stats={stats}
            selectedZoneId={selectedZoneId}
            onSelectZone={(z) => {
              setSelectedZoneId(z.id);
              setActiveTab('workbench');
            }}
            onDeleteCustomZone={handleDeleteCustomZone}
            onResetFilters={() => setSettings(DEFAULT_DETECTOR_SETTINGS)}
          />
        </main>
      )}

      {activeTab === 'guide' && (
        <RuleGuideView
          onApplyPreset={(partial) => {
            setSettings((prev) => ({ ...prev, ...partial }));
            setActiveTab('workbench');
          }}
        />
      )}

      {activeTab === 'rms' && (
        <RmsPullbackView
          candles={candles}
          timeframe={timeframe}
          onTimeframeChange={handleTimeframeChange}
          scenarioLabel={scenarioLabel}
        />
      )}

      <ImportOhlcModal
        isOpen={isImportOpen}
        onClose={() => setIsImportOpen(false)}
        timeframe={timeframe}
        onImportCandles={(imported, label, source) => {
          setCustomCandles(imported);
          setCustomScenarioLabel(`XAU/USD · ${label}`);
          setActiveBroker(source?.broker ?? null);
          if (source?.timeframe) {
            setTimeframe(source.timeframe);
          }
          setSelectedZoneId(null);
        }}
        onRestoreBuiltIn={() => {
          setActiveBroker(null);
          setCustomCandles(null);
          setCustomScenarioLabel(null);
          setSelectedZoneId(null);
        }}
      />

      <MatchPhotoDrawer
        isOpen={isPhotoDrawerOpen}
        onClose={() => setIsPhotoDrawerOpen(false)}
        onApplyAnalysis={handleApplyPhotoAnalysis}
        onApplyPreset={(partial) => {
          setSettings((prev) => ({ ...prev, ...partial }));
          setActiveTab('workbench');
        }}
      />

      <PineScriptModal
        isOpen={isPineScriptOpen}
        onClose={() => setIsPineScriptOpen(false)}
        settings={settings}
      />
    </div>
  );
}
