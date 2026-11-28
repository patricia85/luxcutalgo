export type Timeframe = '15m' | '1H' | '4H' | '1D';

export type HaircutDetectionMode = 'all' | 'wick' | 'shaved';

export type DirectionFilter = 'both' | 'upper' | 'lower';

export type MitigationRule = 'full_fill' | 'midpoint_touch';

export type HaircutKind =
  | 'wick_upper'
  | 'wick_lower'
  | 'shaved_high'
  | 'shaved_low'
  | 'custom';

export type ChartTool = 'crosshair' | 'draw_zone';

export interface Candle {
  id: number;
  time: string; // ISO string or readable YYYY-MM-DD HH:mm
  timestamp: number; // Unix seconds
  open: number;
  high: number;
  low: number;
  close: number;
  volume?: number;
}

export interface DetectorSettings {
  mode: HaircutDetectionMode;
  directionFilter: DirectionFilter;
  wickBodyRatio: number; // e.g., 0.85 means wick >= 0.85 * body
  minWickDollars: number; // minimum wick height in USD for XAU/USD (e.g., 1.8)
  shavedToleranceDollars: number; // max wick in USD to qualify as shaved edge (e.g., 0.35)
  minShavedRangeDollars: number; // min candle total range to qualify as meaningful shaved candle
  shavedEdgeBandDollars: number; // visual height of shaded shaved-edge zone
  mitigationRule: MitigationRule;
  showMitigated: boolean;
  showMidpointCE: boolean;
  stopAtMitigation: boolean;
}

export interface HaircutZone {
  id: string;
  kind: HaircutKind;
  direction: 'upper' | 'lower';
  candleIndex: number;
  candleTime: string;
  priceLow: number;
  priceHigh: number;
  midpoint: number;
  widthDollars: number;
  wickToBodyRatio: number;
  mitigated: boolean;
  mitigatedIndex: number | null;
  mitigatedTime: string | null;
  label: string;
  isManual?: boolean;
}

export interface ZoneStats {
  total: number;
  active: number;
  mitigated: number;
  upperCount: number;
  lowerCount: number;
  avgWidthDollars: number;
}

export interface ObservedPhotoZone {
  label: string;
  direction: 'upper' | 'lower' | string;
  priceLow?: number;
  priceHigh?: number;
  notes?: string;
}

export interface PhotoAnalysisResult {
  visualSummary: string;
  detectedMode: HaircutDetectionMode;
  wickBodyRatio: number;
  shavedToleranceDollars: number;
  showMidpointCE: boolean;
  stopAtMitigation: boolean;
  observedZones: ObservedPhotoZone[];
}
