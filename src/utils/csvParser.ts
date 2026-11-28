import type { Candle } from '../types/chart';

export interface ParseResult {
  candles: Candle[];
  error?: string;
}

function parseTimestampValue(raw: string, fallbackIndex: number): { timestamp: number; label: string } {
  const trimmed = raw.trim().replace(/^"|"$/g, '');
  if (/^\d{10}$/.test(trimmed)) {
    const ts = Number(trimmed);
    return {
      timestamp: ts,
      label: new Date(ts * 1000).toISOString().slice(0, 16).replace('T', ' '),
    };
  }
  if (/^\d{13}$/.test(trimmed)) {
    const ts = Math.floor(Number(trimmed) / 1000);
    return {
      timestamp: ts,
      label: new Date(ts * 1000).toISOString().slice(0, 16).replace('T', ' '),
    };
  }
  const parsedMs = Date.parse(trimmed);
  if (!Number.isNaN(parsedMs)) {
    const ts = Math.floor(parsedMs / 1000);
    return {
      timestamp: ts,
      label: trimmed.length <= 16 ? trimmed : new Date(ts * 1000).toISOString().slice(0, 16).replace('T', ' '),
    };
  }
  const fallbackTs = 1764000000 + fallbackIndex * 3600;
  return {
    timestamp: fallbackTs,
    label: trimmed || `Bar ${fallbackIndex + 1}`,
  };
}

/**
 * Parses TradingView CSV, MetaTrader CSV, or JSON array of OHLC candles.
 */
export function parseOhlcInput(rawInput: string): ParseResult {
  const input = rawInput.trim();
  if (!input) {
    return { candles: [], error: 'Please paste OHLC CSV or JSON data before importing.' };
  }

  // Try JSON array first
  if (input.startsWith('[') || input.startsWith('{')) {
    try {
      const parsed = JSON.parse(input);
      const list = Array.isArray(parsed) ? parsed : parsed?.candles;
      if (!Array.isArray(list) || list.length === 0) {
        return { candles: [], error: 'JSON must be a non-empty array of OHLC objects.' };
      }
      const candles: Candle[] = [];
      for (let i = 0; i < list.length; i++) {
        const item = list[i];
        const open = Number(item.open ?? item.o);
        const high = Number(item.high ?? item.h);
        const low = Number(item.low ?? item.l);
        const close = Number(item.close ?? item.c);
        if ([open, high, low, close].some((v) => !Number.isFinite(v))) {
          return { candles: [], error: `Invalid OHLC numeric values at item ${i + 1}.` };
        }
        const timeInfo = parseTimestampValue(String(item.time ?? item.date ?? item.timestamp ?? ''), i);
        candles.push({
          id: i,
          timestamp: timeInfo.timestamp,
          time: timeInfo.label,
          open,
          high: Math.max(high, open, close),
          low: Math.min(low, open, close),
          close,
          volume: Number.isFinite(Number(item.volume ?? item.v)) ? Number(item.volume ?? item.v) : undefined,
        });
      }
      return { candles };
    } catch {
      return { candles: [], error: 'Malformed JSON input. Check syntax and try again.' };
    }
  }

  // Parse CSV / TSV
  const lines = input
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length < 2) {
    return {
      candles: [],
      error: 'CSV input requires a header or at least 2 OHLC rows.',
    };
  }

  const delimiter = lines[0].includes('\t') ? '\t' : lines[0].includes(';') ? ';' : ',';
  const firstCols = lines[0].split(delimiter).map((c) => c.trim().toLowerCase().replace(/^"|"$/g, ''));

  const hasHeader = firstCols.some((c) =>
    ['open', 'high', 'low', 'close', 'time', 'date', '<open>'].includes(c)
  );

  let idxTime = 0;
  let idxOpen = 1;
  let idxHigh = 2;
  let idxLow = 3;
  let idxClose = 4;
  let idxVol = 5;
  let startRow = 0;

  if (hasHeader) {
    startRow = 1;
    const findCol = (names: string[]) =>
      firstCols.findIndex((c) => names.includes(c.replace(/[<>]/g, '')));
    const t = findCol(['time', 'date', 'datetime', 'timestamp']);
    const o = findCol(['open', 'o']);
    const h = findCol(['high', 'h']);
    const l = findCol(['low', 'l']);
    const c = findCol(['close', 'c']);
    const v = findCol(['volume', 'vol', 'tickvol', 'v']);

    if (o === -1 || h === -1 || l === -1 || c === -1) {
      return {
        candles: [],
        error: 'CSV header must contain open, high, low, and close columns.',
      };
    }
    idxTime = t !== -1 ? t : 0;
    idxOpen = o;
    idxHigh = h;
    idxLow = l;
    idxClose = c;
    idxVol = v;
  }

  const candles: Candle[] = [];
  for (let r = startRow; r < lines.length; r++) {
    const cols = lines[r].split(delimiter).map((c) => c.trim().replace(/^"|"$/g, ''));
    const open = Number(cols[idxOpen]);
    const high = Number(cols[idxHigh]);
    const low = Number(cols[idxLow]);
    const close = Number(cols[idxClose]);

    if ([open, high, low, close].some((v) => !Number.isFinite(v))) {
      return {
        candles: [],
        error: `Invalid numeric OHLC value on CSV line ${r + 1}.`,
      };
    }

    const timeInfo = parseTimestampValue(cols[idxTime] ?? '', candles.length);
    const volVal = idxVol >= 0 && cols[idxVol] !== undefined ? Number(cols[idxVol]) : undefined;

    candles.push({
      id: candles.length,
      timestamp: timeInfo.timestamp,
      time: timeInfo.label,
      open,
      high: Math.max(high, open, close),
      low: Math.min(low, open, close),
      close,
      volume: volVal !== undefined && Number.isFinite(volVal) ? volVal : undefined,
    });
  }

  if (candles.length < 3) {
    return {
      candles: [],
      error: 'Import at least 3 candles to evaluate haircut zones.',
    };
  }

  return { candles };
}
