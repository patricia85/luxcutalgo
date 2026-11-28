import React, { useEffect, useState } from 'react';
import { Check, ImagePlus, Loader2, Sparkles, X } from 'lucide-react';
import type { DetectorSettings, PhotoAnalysisResult } from '../types/chart';

interface MatchPhotoDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onApplyAnalysis: (result: PhotoAnalysisResult) => void;
  onApplyPreset: (partial: Partial<DetectorSettings>, label: string) => void;
}

export const MatchPhotoDrawer: React.FC<MatchPhotoDrawerProps> = ({
  isOpen,
  onClose,
  onApplyAnalysis,
  onApplyPreset,
}) => {
  const [imageDataUrl, setImageDataUrl] = useState<string | null>(null);
  const [mimeType, setMimeType] = useState<string>('image/png');
  const [note, setNote] = useState('');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<PhotoAnalysisResult | null>(null);
  const [appliedNotice, setAppliedNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleFileSelect = (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setAnalysis(null);
    setAppliedNotice(null);
    setMimeType(file.type || 'image/png');
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setImageDataUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleAnalyze = async () => {
    if (!imageDataUrl) {
      setError('Upload a XAU/USD chart screenshot first.');
      return;
    }
    setIsAnalyzing(true);
    setError(null);
    setAppliedNotice(null);

    try {
      const resp = await fetch('/api/analyze-photo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: imageDataUrl,
          mimeType,
          note,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        setError(data?.error || 'Photo analysis request failed.');
        return;
      }
      setAnalysis(data.analysis as PhotoAnalysisResult);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Network error analyzing photo.');
    } finally {
      setIsAnalyzing(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="match-photo-title"
      className="fixed inset-0 z-50 flex justify-end bg-black/65"
    >
      <div className="w-full max-w-lg h-full bg-[#131A26] border-l border-[#222C3D] flex flex-col overflow-hidden">
        <div className="px-5 py-4 border-b border-[#222C3D] flex items-center justify-between">
          <div>
            <h2 id="match-photo-title" className="text-base font-semibold text-slate-100">
              Match Chart Reference Photo
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Drop your XAU/USD screenshot to extract its haircut zone style and levels.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close reference photo drawer"
            className="p-1.5 rounded text-slate-400 hover:text-slate-100 hover:bg-[#222C3D] cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Upload Dropzone */}
          <label className="block border border-dashed border-[#33435E] hover:border-amber-400/70 rounded-lg bg-[#0B0F17] p-5 text-center cursor-pointer transition-colors">
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={(e) => handleFileSelect(e.target.files?.[0])}
              className="sr-only"
            />
            {imageDataUrl ? (
              <div className="space-y-3">
                <img
                  src={imageDataUrl}
                  alt="Uploaded XAU/USD reference chart preview"
                  referrerPolicy="no-referrer"
                  className="max-h-56 mx-auto rounded border border-[#222C3D] object-contain"
                />
                <span className="inline-block text-xs text-amber-300 font-medium">
                  Click to replace screenshot
                </span>
              </div>
            ) : (
              <div className="py-4 space-y-2">
                <ImagePlus className="w-7 h-7 text-slate-400 mx-auto" aria-hidden="true" />
                <p className="text-xs font-medium text-slate-200">
                  Select or drop a XAU/USD chart photo (PNG, JPG, WebP)
                </p>
                <p className="text-[11px] text-slate-400">
                  Ideal for screenshots with marked wicks, shaved candles, or shaded supply/demand bands.
                </p>
              </div>
            )}
          </label>

          {/* Optional Note */}
          <div>
            <label htmlFor="photo-note-input" className="block text-xs font-medium text-slate-300 mb-1.5">
              Optional Marking Note
            </label>
            <input
              id="photo-note-input"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g., Mark only unmitigated upper & lower wick haircut boxes"
              className="w-full px-3 py-2 rounded-md bg-[#0B0F17] border border-[#222C3D] text-xs text-slate-100 placeholder:text-slate-500 focus-visible:outline-2 focus-visible:outline-amber-400"
            />
          </div>

          <button
            type="button"
            disabled={!imageDataUrl || isAnalyzing}
            onClick={handleAnalyze}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-md bg-[#E5A93C] hover:bg-[#EEB852] disabled:opacity-45 disabled:cursor-not-allowed text-xs font-semibold text-[#0B0F17] transition-colors cursor-pointer"
          >
            {isAnalyzing ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                <span>Inspecting Photo Markings...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" aria-hidden="true" />
                <span>Analyze Photo Markings</span>
              </>
            )}
          </button>

          {error && (
            <div
              role="alert"
              className="px-3.5 py-2.5 rounded-md bg-rose-950/50 border border-rose-800/70 text-xs text-rose-200 leading-relaxed"
            >
              {error}
            </div>
          )}

          {analysis && (
            <div className="p-4 rounded-lg bg-[#0B0F17] border border-[#222C3D] space-y-3">
              <div className="text-xs font-semibold text-amber-300">Extracted Photo Rule</div>
              <p className="text-xs text-slate-200 leading-relaxed">{analysis.visualSummary}</p>

              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#222C3D] text-[11px] font-mono tabular-nums text-slate-300">
                <div>Mode: {analysis.detectedMode}</div>
                <div>Wick/Body: {Number(analysis.wickBodyRatio ?? 0.85).toFixed(2)}x</div>
                <div>Shaved Tol: ${Number(analysis.shavedToleranceDollars ?? 0.35).toFixed(2)}</div>
                <div>50% CE Line: {analysis.showMidpointCE ? 'Yes' : 'No'}</div>
              </div>

              {Array.isArray(analysis.observedZones) && analysis.observedZones.length > 0 && (
                <div className="pt-2 border-t border-[#222C3D] space-y-1.5">
                  <div className="text-[11px] font-medium text-slate-400">
                    Observed Price Levels ({analysis.observedZones.length})
                  </div>
                  {analysis.observedZones.map((oz, idx) => (
                    <div
                      key={`${oz.label}-${idx}`}
                      className="flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-200"
                    >
                      <span>{oz.label}</span>
                      <span>
                        {oz.priceLow !== undefined && oz.priceHigh !== undefined
                          ? `$${Number(oz.priceLow).toFixed(2)} – $${Number(oz.priceHigh).toFixed(2)}`
                          : oz.direction}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              <button
                type="button"
                onClick={() => {
                  onApplyAnalysis(analysis);
                  setAppliedNotice('Applied photo rule & observed zones to XAU/USD chart.');
                }}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-md bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Apply Settings & Zones to Chart</span>
              </button>
            </div>
          )}

          {/* Direct Style Presets (always available without API) */}
          <div className="pt-4 border-t border-[#222C3D] space-y-2.5">
            <div className="text-xs font-semibold text-slate-200">
              Quick Haircut Style Presets
            </div>
            <p className="text-[11px] text-slate-400">
              Match common TradingView XAU/USD haircut templates in one click:
            </p>
            <div className="grid grid-cols-1 gap-2">
              <button
                type="button"
                onClick={() => {
                  onApplyPreset(
                    {
                      mode: 'wick',
                      directionFilter: 'both',
                      wickBodyRatio: 1.0,
                      minWickDollars: 2.5,
                      showMidpointCE: true,
                      stopAtMitigation: true,
                      showMitigated: false,
                    },
                    'Active Wick Haircuts Only'
                  );
                  setAppliedNotice('Applied "Active Wick Haircuts Only" preset.');
                }}
                className="text-left px-3 py-2.5 rounded-md bg-[#0B0F17] hover:bg-[#192232] border border-[#222C3D] transition-colors cursor-pointer"
              >
                <div className="text-xs font-medium text-slate-100">Active Wick Haircuts Only (With 50% CE)</div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  Hides filled zones and marks unmitigated upper/lower rejection wicks ≥ 1.0x body.
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  onApplyPreset(
                    {
                      mode: 'shaved',
                      directionFilter: 'both',
                      shavedToleranceDollars: 0.25,
                      minShavedRangeDollars: 3.0,
                      stopAtMitigation: true,
                      showMitigated: true,
                    },
                    'Shaved Open/Close Institutional Edges'
                  );
                  setAppliedNotice('Applied "Shaved Open/Close Institutional Edges" preset.');
                }}
                className="text-left px-3 py-2.5 rounded-md bg-[#0B0F17] hover:bg-[#192232] border border-[#222C3D] transition-colors cursor-pointer"
              >
                <div className="text-xs font-medium text-slate-100">Shaved Open/Close Institutional Edges</div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  Marks flat-top bearish and flat-bottom bullish candles with ≤ $0.25 residual wick.
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  onApplyPreset(
                    {
                      mode: 'all',
                      directionFilter: 'both',
                      wickBodyRatio: 0.75,
                      minWickDollars: 1.5,
                      shavedToleranceDollars: 0.35,
                      mitigationRule: 'midpoint_touch',
                      showMidpointCE: true,
                      stopAtMitigation: true,
                      showMitigated: true,
                    },
                    'Full XAU/USD Liquidity & Shaved Map'
                  );
                  setAppliedNotice('Applied "Full XAU/USD Liquidity & Shaved Map" preset.');
                }}
                className="text-left px-3 py-2.5 rounded-md bg-[#0B0F17] hover:bg-[#192232] border border-[#222C3D] transition-colors cursor-pointer"
              >
                <div className="text-xs font-medium text-slate-100">Full XAU/USD Liquidity & Shaved Map</div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  Combines wick haircuts + shaved edges with 50% CE mitigation tracking.
                </div>
              </button>
            </div>

            {appliedNotice && (
              <div className="px-3 py-2 rounded bg-emerald-950/50 border border-emerald-800/70 text-xs text-emerald-200">
                {appliedNotice}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
