import React, { useEffect, useMemo, useState } from 'react';
import { Check, Code2, Copy, Download, X } from 'lucide-react';
import type { DetectorSettings } from '../types/chart';
import { generatePineScript, type PineScriptKind } from '../utils/pineScriptGenerator';

interface PineScriptModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: DetectorSettings;
}

export const PineScriptModal: React.FC<PineScriptModalProps> = ({
  isOpen,
  onClose,
  settings,
}) => {
  const [scriptKind, setScriptKind] = useState<PineScriptKind>('indicator');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const code = useMemo(
    () => generatePineScript(settings, scriptKind),
    [settings, scriptKind]
  );

  if (!isOpen) return null;

  const filename =
    scriptKind === 'indicator'
      ? 'AurumCut_Haircut_Indicator.pine'
      : 'AurumCut_Haircut_Strategy.pine';

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback for restricted clipboard contexts
      const el = document.getElementById('pine-script-code-area') as HTMLTextAreaElement | null;
      if (el) {
        el.select();
        document.execCommand('copy');
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }
    }
  };

  const handleDownload = () => {
    const blob = new Blob([code], { type: 'text/plain;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pine-script-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
    >
      <div className="w-full max-w-3xl max-h-[90vh] bg-[#131A26] border border-[#222C3D] rounded-lg flex flex-col overflow-hidden">
        <div className="px-5 py-4 border-b border-[#222C3D] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <Code2 className="w-4 h-4 text-amber-300" aria-hidden="true" />
            <h2 id="pine-script-modal-title" className="text-base font-semibold text-slate-100">
              TradingView Pine Script v5
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Pine Script modal"
            className="p-1.5 rounded text-slate-400 hover:text-slate-100 hover:bg-[#222C3D] cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-5 space-y-4 flex-1 flex flex-col min-h-0">
          <div className="flex flex-wrap items-center justify-between gap-3 shrink-0">
            <div className="inline-flex p-1 bg-[#0B0F17] rounded-md border border-[#222C3D]">
              <button
                type="button"
                onClick={() => setScriptKind('indicator')}
                className={`px-3 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                  scriptKind === 'indicator'
                    ? 'bg-[#222C3D] text-amber-300'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Indicator (Overlay + Alerts)
              </button>
              <button
                type="button"
                onClick={() => setScriptKind('strategy')}
                className={`px-3 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                  scriptKind === 'strategy'
                    ? 'bg-[#222C3D] text-amber-300'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Strategy (Backtester)
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md bg-[#1B2434] hover:bg-[#243044] border border-[#2B384F] text-xs font-medium text-slate-100 cursor-pointer whitespace-nowrap"
              >
                {copied ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                    <span className="text-emerald-300">Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Copy Script</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={handleDownload}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-[#E5A93C] hover:bg-[#EEB852] text-xs font-semibold text-[#0B0F17] cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Download .pine</span>
              </button>
            </div>
          </div>

          <p className="text-xs text-slate-300 leading-relaxed shrink-0">
            Open <strong className="text-slate-100">TradingView → Pine Editor</strong>, paste this{' '}
            <code className="font-mono text-amber-300">//@version=5</code> script (synced with your
            current sliders and Red/Yellow/Purple/Cyan colors), then click{' '}
            <strong className="text-slate-100">Save → Add to chart</strong>.
          </p>

          <textarea
            id="pine-script-code-area"
            readOnly
            value={code}
            aria-label="Generated TradingView Pine Script v5 code"
            className="w-full flex-1 min-h-[300px] p-3 rounded-md bg-[#0B0F17] border border-[#222C3D] text-xs font-mono text-slate-200 leading-relaxed focus-visible:outline-2 focus-visible:outline-amber-400 resize-none"
          />
        </div>
      </div>
    </div>
  );
};
