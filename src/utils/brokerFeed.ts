import type { Candle, Timeframe } from '../types/chart';

export type BrokerProvider = 'oanda' | 'metaapi';

export interface BrokerStatusResponse {
  oanda: {
    configured: boolean;
    env: 'practice' | 'live';
    instrument: string;
  };
  metaapi: {
    configured: boolean;
    region: string;
    symbol: string;
  };
}

export interface OandaRawCandle {
  complete?: boolean;
  volume?: number;
  time?: string;
  mid?: {
    o?: string | number;
    h?: string | number;
    l?: string | number;
    c?: string | number;
  };
}

export interface MetaApiRawCandle {
  time?: string;
  brokerTime?: string;
  open?: number | string;
  high?: number | string;
  low?: number | string;
  close?: number | string;
  tickVolume?: number;
  volume?: number;
}

const OANDA_GRANULARITY: Record<Timeframe, string> = {
  '15m': 'M15',
  '1H': 'H1',
  '4H': 'H4',
  '1D': 'D',
};

const METAAPI_TIMEFRAME: Record<Timeframe, string> = {
  '15m': '15m',
  '1H': '1h',
  '4H': '4h',
  '1D': '1d',
};

export function mapBrokerTimeframe(broker: BrokerProvider, tf: Timeframe): string {
  return broker === 'oanda' ? OANDA_GRANULARITY[tf] : METAAPI_TIMEFRAME[tf];
}

function formatIsoToDisplayTime(rawTime: string): { time: string; timestamp: number } {
  const ms = Date.parse(rawTime);
  if (!Number.isFinite(ms)) {
    return { time: rawTime.slice(0, 16).replace('T', ' '), timestamp: 0 };
  }
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  const time = `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(
    d.getUTCDate()
  )} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
  return { time, timestamp: Math.floor(ms / 1000) };
}

export function normalizeOandaCandles(rawCandles: OandaRawCandle[]): Candle[] {
  const out: Candle[] = [];
  for (let i = 0; i < rawCandles.length; i++) {
    const rc = rawCandles[i];
    if (!rc?.mid || !rc.time) continue;
    const open = Number(rc.mid.o);
    const high = Number(rc.mid.h);
    const low = Number(rc.mid.l);
    const close = Number(rc.mid.c);
    if (
      !Number.isFinite(open) ||
      !Number.isFinite(high) ||
      !Number.isFinite(low) ||
      !Number.isFinite(close)
    ) {
      continue;
    }
    const { time, timestamp } = formatIsoToDisplayTime(rc.time);
    out.push({
      id: out.length,
      time,
      timestamp,
      open,
      high,
      low,
      close,
      volume: typeof rc.volume === 'number' && Number.isFinite(rc.volume) ? rc.volume : 0,
    });
  }
  return out;
}

export function normalizeMetaApiCandles(rawCandles: MetaApiRawCandle[]): Candle[] {
  const out: Candle[] = [];
  for (let i = 0; i < rawCandles.length; i++) {
    const rc = rawCandles[i];
    const rawTime = rc?.time ?? rc?.brokerTime;
    if (!rawTime) continue;
    const open = Number(rc.open);
    const high = Number(rc.high);
    const low = Number(rc.low);
    const close = Number(rc.close);
    if (
      !Number.isFinite(open) ||
      !Number.isFinite(high) ||
      !Number.isFinite(low) ||
      !Number.isFinite(close)
    ) {
      continue;
    }
    const { time, timestamp } = formatIsoToDisplayTime(rawTime);
    const vol = rc.tickVolume ?? rc.volume ?? 0;
    out.push({
      id: out.length,
      time,
      timestamp,
      open,
      high,
      low,
      close,
      volume: typeof vol === 'number' && Number.isFinite(vol) ? vol : 0,
    });
  }
  return out;
}
