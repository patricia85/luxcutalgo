import React, { useCallback, useEffect, useState } from 'react';
import { Link2, RefreshCw, Upload, X } from 'lucide-react';
import { parseOhlcInput } from '../utils/csvParser';
import type { BrokerProvider, BrokerStatusResponse } from '../utils/brokerFeed';
import type { Candle, Timeframe } from '../types/chart';

interface ImportOhlcModalProps {
  isOpen: boolean;
  onClose: () => void;
  timeframe: Timeframe;
  onImportCandles: (
    candles: Candle[],
    label: string,
    source?: { broker: BrokerProvider; timeframe: Timeframe }
  ) => void;
  onRestoreBuiltIn: () => void;
}

const SAMPLE_TRADINGVIEW_CSV = `time,open,high,low,close,Volume
2026-11-26 07:00,2678.40,2681.10,2677.80,2680.50,1420
2026-11-26 08:00,2680.50,2689.90,2679.60,2681.20,2910
2026-11-26 09:00,2681.20,2682.40,2675.10,2676.30,2240
2026-11-26 10:00,2676.30,2677.90,2667.40,2675.80,3150
2026-11-26 11:00,2675.80,2683.40,2675.70,2682.90,2680
2026-11-26 12:00,2682.90,2684.80,2680.10,2681.70,1740
2026-11-26 13:00,2681.70,2681.80,2673.20,2674.10,2890
2026-11-26 14:00,2674.10,2677.60,2671.90,2676.80,1960
2026-11-26 15:00,2676.80,2686.50,2676.20,2678.40,3420
2026-11-26 16:00,2678.40,2680.20,2674.50,2675.90,2110`;

export const ImportOhlcModal: React.FC<ImportOhlcModalProps> = ({
  isOpen,
  onClose,
  timeframe,
  onImportCandles,
  onRestoreBuiltIn,
}) => {
  const [sourceTab, setSourceTab] = useState<'file' | 'broker'>('file');
  const [rawText, setRawText] = useState('');
  const [datasetLabel, setDatasetLabel] = useState('Custom XAU/USD CSV');
  const [error, setError] = useState<string | null>(null);

  // Broker feed state
  const [broker, setBroker] = useState<BrokerProvider>('oanda');
  const [brokerTf, setBrokerTf] = useState<Timeframe>(timeframe);
  const [brokerStatus, setBrokerStatus] = useState<BrokerStatusResponse | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(false);
  const [fetchingBroker, setFetchingBroker] = useState(false);

  const loadBrokerStatus = useCallback(async () => {
    setLoadingStatus(true);
    try {
      const res = await fetch('/api/broker/status');
      if (res.ok) {
        const data = (await res.json()) as BrokerStatusResponse;
        setBrokerStatus(data);
      }
    } catch {
      // ignore transient network check error
    } finally {
      setLoadingStatus(false);
    }
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    setBrokerTf(timeframe);
    loadBrokerStatus();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose, timeframe, loadBrokerStatus]);

  if (!isOpen) return null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setRawText(text);
    setDatasetLabel(file.name.replace(/\.(csv|json|txt)$/i, ''));
    setError(null);
  };

  const handleSubmitFile = (e: React.FormEvent) => {
    e.preventDefault();
    const res = parseOhlcInput(rawText);
    if (res.error) {
      setError(res.error);
      return;
    }
    setError(null);
    onImportCandles(res.candles, datasetLabel.trim() || 'Imported XAU/USD');
    onClose();
  };

  const handleFetchBroker = async () => {
    setError(null);
    setFetchingBroker(true);
    try {
      const res = await fetch('/api/broker/candles', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ broker, timeframe: brokerTf, count: 120 }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not load candles from broker.');
        return;
      }
      onImportCandles(data.candles, data.label, { broker, timeframe: brokerTf });
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Network error loading broker feed.');
    } finally {
      setFetchingBroker(false);
    }
  };

  const isSelectedBrokerConfigured =
    broker === 'oanda'
      ? Boolean(brokerStatus?.oanda.configured)
      : Boolean(brokerStatus?.metaapi.configured);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-ohlc-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
    >
      <div className="w-full max-w-2xl bg-[#131A26] border border-[#222C3D] rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-[#222C3D] flex items-center justify-between">
          <h2 id="import-ohlc-title" className="text-base font-semibold text-slate-100">
            Import XAU/USD Data &amp; Direct Broker Feed
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close import modal"
            className="p-1.5 rounded text-slate-400 hover:text-slate-100 hover:bg-[#222C3D] cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Source Switcher */}
        <div className="px-5 pt-4">
          <div className="grid grid-cols-2 gap-1 p-1 bg-[#0B0F17] rounded-md border border-[#222C3D]">
            <button
              type="button"
              onClick={() => {
                setSourceTab('file');
                setError(null);
              }}
              className={`py-2 px-3 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                sourceTab === 'file'
                  ? 'bg-[#222C3D] text-amber-300'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              CSV / JSON File
            </button>
            <button
              type="button"
              onClick={() => {
                setSourceTab('broker');
                setError(null);
                loadBrokerStatus();
              }}
              className={`py-2 px-3 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                sourceTab === 'broker'
                  ? 'bg-[#222C3D] text-amber-300'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Direct Broker (OANDA / MT4·MT5)
            </button>
          </div>
        </div>

        {sourceTab === 'file' ? (
          <form onSubmit={handleSubmitFile} className="p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex-1 min-w-[200px]">
                <label htmlFor="dataset-label-input" className="block text-xs font-medium text-slate-300 mb-1">
                  Session / Dataset Name
                </label>
                <input
                  id="dataset-label-input"
                  type="text"
                  value={datasetLabel}
                  onChange={(e) => setDatasetLabel(e.target.value)}
                  className="w-full px-3 py-2 rounded-md bg-[#0B0F17] border border-[#222C3D] text-xs text-slate-100 focus-visible:outline-2 focus-visible:outline-amber-400"
                />
              </div>

              <div className="flex items-end gap-2 pt-4">
                <label className="inline-flex items-center gap-2 px-3 py-2 rounded-md bg-[#1B2434] hover:bg-[#243044] border border-[#2B384F] text-xs font-medium text-slate-100 cursor-pointer whitespace-nowrap">
                  <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Load CSV / JSON File</span>
                  <input
                    type="file"
                    accept=".csv,.json,.txt"
                    onChange={handleFileChange}
                    className="sr-only"
                  />
                </label>

                <button
                  type="button"
                  onClick={() => {
                    setRawText(SAMPLE_TRADINGVIEW_CSV);
                    setDatasetLabel('TradingView Sample XAU/USD');
                    setError(null);
                  }}
                  className="px-3 py-2 rounded-md bg-[#0B0F17] hover:bg-[#1B2434] border border-[#222C3D] text-xs font-medium text-amber-300 cursor-pointer whitespace-nowrap"
                >
                  Load Sample CSV
                </button>
              </div>
            </div>

            <div>
              <label htmlFor="ohlc-raw-textarea" className="block text-xs font-medium text-slate-300 mb-1.5">
                Paste TradingView CSV, MetaTrader CSV, or JSON OHLC Array
              </label>
              <textarea
                id="ohlc-raw-textarea"
                rows={8}
                value={rawText}
                onChange={(e) => {
                  setRawText(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="time,open,high,low,close,Volume&#10;2026-11-26 08:00,2680.50,2689.90,2679.60,2681.20,2910"
                className="w-full p-3 rounded-md bg-[#0B0F17] border border-[#222C3D] text-xs font-mono text-slate-100 placeholder:text-slate-600 focus-visible:outline-2 focus-visible:outline-amber-400"
              />
            </div>

            {error && (
              <div
                role="alert"
                className="px-3 py-2 rounded-md bg-rose-950/50 border border-rose-800/70 text-xs text-rose-200"
              >
                {error}
              </div>
            )}

            <div className="pt-2 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => {
                  onRestoreBuiltIn();
                  onClose();
                }}
                className="px-3 py-2 rounded-md text-xs font-medium text-slate-400 hover:text-slate-100 cursor-pointer"
              >
                Restore Built-in XAU/USD Feed
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-md bg-[#1B2434] hover:bg-[#243044] text-xs font-medium text-slate-200 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-md bg-[#E5A93C] hover:bg-[#EEB852] text-xs font-semibold text-[#0B0F17] cursor-pointer"
                >
                  Import &amp; Mark Haircuts
                </button>
              </div>
            </div>
          </form>
        ) : (
          <div className="p-5 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => {
                  setBroker('oanda');
                  setError(null);
                }}
                className={`p-3.5 rounded-md border text-left transition-colors cursor-pointer ${
                  broker === 'oanda'
                    ? 'bg-[#192233] border-amber-400/70'
                    : 'bg-[#0B0F17] border-[#222C3D] hover:border-slate-600'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-100">OANDA v20 REST</span>
                  <span
                    className={`text-[10px] font-mono px-1.5 py-0.5 rounded ${
                      brokerStatus?.oanda.configured
                        ? 'bg-emerald-950/60 text-emerald-300 border border-emerald-800/60'
                        : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    {brokerStatus?.oanda.configured
                      ? `Ready (${brokerStatus.oanda.env})`
                      : 'Secret Needed'}
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 mt-1.5">
                  Direct spot XAU/USD candles (<code className="font-mono text-slate-300">XAU_USD</code>) from your OANDA practice or live account.
                </p>
              </button>

              <button
                type="button"
                onClick={() => {
                  setBroker('metaapi');
                  setError(null);
                }}
                className={`p-3.5 rounded-md border text-left transition-colors cursor-pointer ${
                  broker === 'metaapi'
                    ? 'bg-[#192233] border-amber-400/70'
                    : 'bg-[#0B0F17] border-[#222C3D] hover:border-slate-600'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-100">MetaApi (MT4 / MT5)</span>
                  <span
                    className={`text-[10px] font-mono px-1.5 py-0.5 rounded ${
                      brokerStatus?.metaapi.configured
                        ? 'bg-emerald-950/60 text-emerald-300 border border-emerald-800/60'
                        : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    {brokerStatus?.metaapi.configured
                      ? `Ready (${brokerStatus.metaapi.symbol})`
                      : 'Secret Needed'}
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 mt-1.5">
                  Connects to any MetaTrader 4 or 5 broker via your MetaApi cloud account bridge.
                </p>
              </button>
            </div>

            {/* Setup Guidance (Server-Side Secrets Only) */}
            <div className="rounded-md bg-[#0B0F17] border border-[#222C3D] p-3.5 text-xs space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-slate-200">
                  {broker === 'oanda'
                    ? 'OANDA Server Secrets Configuration'
                    : 'MetaApi (MT4 / MT5) Server Secrets Configuration'}
                </span>
                <button
                  type="button"
                  onClick={loadBrokerStatus}
                  disabled={loadingStatus}
                  className="inline-flex items-center gap-1 text-[11px] text-amber-300 hover:text-amber-200 cursor-pointer"
                >
                  <RefreshCw
                    className={`w-3 h-3 ${loadingStatus ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  <span>Check Secrets</span>
                </button>
              </div>

              {broker === 'oanda' ? (
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  Add <code className="font-mono text-amber-300">OANDA_API_TOKEN</code> (and
                  optionally <code className="font-mono text-slate-200">OANDA_ENV=practice</code> or{' '}
                  <code className="font-mono text-slate-200">live</code>) in{' '}
                  <strong className="text-slate-200">Settings → Secrets</strong>. Tokens remain
                  strictly on the server.
                </p>
              ) : (
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  Add <code className="font-mono text-amber-300">METAAPI_TOKEN</code> and{' '}
                  <code className="font-mono text-amber-300">METAAPI_ACCOUNT_ID</code> (plus optional{' '}
                  <code className="font-mono text-slate-200">METAAPI_SYMBOL=XAUUSD</code> and{' '}
                  <code className="font-mono text-slate-200">METAAPI_REGION=london</code>) in{' '}
                  <strong className="text-slate-200">Settings → Secrets</strong>.
                </p>
              )}
            </div>

            {/* Timeframe Selection */}
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs font-medium text-slate-300">Timeframe to Fetch</span>
              <div className="flex items-center gap-1 p-1 bg-[#0B0F17] border border-[#222C3D] rounded-md">
                {(['15m', '1H', '4H', '1D'] as Timeframe[]).map((tf) => (
                  <button
                    key={tf}
                    type="button"
                    onClick={() => setBrokerTf(tf)}
                    className={`px-2.5 py-1 text-xs font-mono rounded transition-colors cursor-pointer ${
                      brokerTf === tf
                        ? 'bg-[#222C3D] text-amber-300 font-semibold'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {tf}
                  </button>
                ))}
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="px-3 py-2 rounded-md bg-rose-950/50 border border-rose-800/70 text-xs text-rose-200"
              >
                {error}
              </div>
            )}

            <div className="pt-2 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => {
                  onRestoreBuiltIn();
                  onClose();
                }}
                className="px-3 py-2 rounded-md text-xs font-medium text-slate-400 hover:text-slate-100 cursor-pointer"
              >
                Restore Built-in XAU/USD Feed
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-md bg-[#1B2434] hover:bg-[#243044] text-xs font-medium text-slate-200 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleFetchBroker}
                  disabled={fetchingBroker}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-[#E5A93C] hover:bg-[#EEB852] disabled:opacity-60 text-xs font-semibold text-[#0B0F17] cursor-pointer"
                >
                  <Link2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>
                    {fetchingBroker
                      ? 'Connecting...'
                      : isSelectedBrokerConfigured
                        ? 'Fetch Live Broker Candles'
                        : 'Test Broker Connection'}
                  </span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
