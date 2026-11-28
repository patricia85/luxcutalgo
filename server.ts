import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { GoogleGenAI, Type } from '@google/genai';
import type { Timeframe } from './src/types/chart';
import {
  mapBrokerTimeframe,
  normalizeMetaApiCandles,
  normalizeOandaCandles,
  type BrokerProvider,
  type MetaApiRawCandle,
  type OandaRawCandle,
} from './src/utils/brokerFeed';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '12mb' }));

const ALLOWED_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
]);

app.post('/api/analyze-photo', async (req, res) => {
  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
      res.status(503).json({
        error:
          'GEMINI_API_KEY is not configured in Secrets. Configure it in Settings > Secrets to use automated photo analysis, or use the manual presets below.',
      });
      return;
    }

    const { imageBase64, mimeType, note } = req.body ?? {};
    if (typeof imageBase64 !== 'string' || imageBase64.trim().length < 32) {
      res.status(400).json({ error: 'A valid chart screenshot image is required.' });
      return;
    }
    const cleanMime = typeof mimeType === 'string' && ALLOWED_MIME_TYPES.has(mimeType.toLowerCase())
      ? mimeType.toLowerCase()
      : 'image/png';

    const base64Payload = imageBase64.includes(',')
      ? imageBase64.split(',')[1]
      : imageBase64;

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const userNote = typeof note === 'string' && note.trim()
      ? `Trader note about the markings: ${note.trim()}`
      : '';

    const prompt = [
      'You are an institutional XAU/USD (Spot Gold) technical chart analyst.',
      'Inspect this attached candlestick chart screenshot carefully.',
      'Identify how "hair cut" areas (wick haircut / rejection wick zones, shaved-top or shaved-bottom candles, or highlighted horizontal supply/demand boxes on candle wicks/edges) are marked on the chart.',
      'Extract both the detection parameters that reproduce these markings and any specific price-level zones visible in the photo.',
      userNote,
    ]
      .filter(Boolean)
      .join(' ');

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: {
        parts: [
          {
            inlineData: {
              mimeType: cleanMime,
              data: base64Payload,
            },
          },
          { text: prompt },
        ],
      },
      config: {
        systemInstruction:
          'Return concise, accurate technical observations strictly based on what is visibly marked in the chart image. Do not invent prices that are not readable.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            visualSummary: {
              type: Type.STRING,
              description:
                'Plain-language description of the haircut/zone markings visible on the chart screenshot.',
            },
            detectedMode: {
              type: Type.STRING,
              description:
                'Best matching mode: one of "all", "wick", or "shaved".',
            },
            wickBodyRatio: {
              type: Type.NUMBER,
              description:
                'Suggested minimum wick-to-body ratio between 0.3 and 3.0 matching the marked candles.',
            },
            shavedToleranceDollars: {
              type: Type.NUMBER,
              description:
                'Suggested shaved edge wick tolerance in USD between 0.05 and 1.50.',
            },
            showMidpointCE: {
              type: Type.BOOLEAN,
              description:
                'Whether a 50% midpoint dashed line is visible inside the marked zones.',
            },
            stopAtMitigation: {
              type: Type.BOOLEAN,
              description:
                'Whether the shaded boxes stop when subsequent candles trade through them.',
            },
            observedZones: {
              type: Type.ARRAY,
              description:
                'Up to 8 visible marked zones with readable prices if shown on the axis.',
              items: {
                type: Type.OBJECT,
                properties: {
                  label: { type: Type.STRING },
                  direction: { type: Type.STRING },
                  priceLow: { type: Type.NUMBER },
                  priceHigh: { type: Type.NUMBER },
                  notes: { type: Type.STRING },
                },
              },
            },
          },
        },
      },
    });

    const rawText = (response.text ?? '{}').trim();
    const parsed = JSON.parse(rawText);
    res.json({ analysis: parsed });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : 'Failed to analyze chart screenshot.';
    res.status(500).json({ error: message });
  }
});

const VALID_TIMEFRAMES = new Set<Timeframe>(['15m', '1H', '4H', '1D']);

function getOandaConfig() {
  const token = (process.env.OANDA_API_TOKEN ?? '').trim();
  const accountId = (process.env.OANDA_ACCOUNT_ID ?? '').trim();
  const env = process.env.OANDA_ENV === 'live' ? 'live' : 'practice';
  return {
    configured: token.length > 0,
    token,
    accountId,
    env: env as 'practice' | 'live',
    instrument: 'XAU_USD',
  };
}

function getMetaApiConfig() {
  const token = (process.env.METAAPI_TOKEN ?? '').trim();
  const accountId = (process.env.METAAPI_ACCOUNT_ID ?? '').trim();
  const rawRegion = (process.env.METAAPI_REGION ?? 'london').trim().toLowerCase();
  const region = /^[a-z0-9-]{2,24}$/.test(rawRegion) ? rawRegion : 'london';
  const rawSymbol = (process.env.METAAPI_SYMBOL ?? 'XAUUSD').trim();
  const symbol = /^[A-Za-z0-9._-]{2,24}$/.test(rawSymbol) ? rawSymbol : 'XAUUSD';
  return {
    configured: token.length > 0 && accountId.length > 0,
    token,
    accountId,
    region,
    symbol,
  };
}

app.get('/api/broker/status', (_req, res) => {
  const oanda = getOandaConfig();
  const metaapi = getMetaApiConfig();
  res.json({
    oanda: {
      configured: oanda.configured,
      env: oanda.env,
      instrument: oanda.instrument,
    },
    metaapi: {
      configured: metaapi.configured,
      region: metaapi.region,
      symbol: metaapi.symbol,
    },
  });
});

app.post('/api/broker/candles', async (req, res) => {
  try {
    const body = req.body ?? {};
    const broker = body.broker as BrokerProvider;
    const timeframe = body.timeframe as Timeframe;
    const rawCount = Number(body.count ?? 120);
    const count = Number.isFinite(rawCount)
      ? Math.max(20, Math.min(250, Math.round(rawCount)))
      : 120;

    if (broker !== 'oanda' && broker !== 'metaapi') {
      res.status(400).json({ error: 'Invalid broker provider. Choose "oanda" or "metaapi".' });
      return;
    }
    if (!VALID_TIMEFRAMES.has(timeframe)) {
      res.status(400).json({ error: 'Invalid timeframe. Expected 15m, 1H, 4H, or 1D.' });
      return;
    }

    if (broker === 'oanda') {
      const cfg = getOandaConfig();
      if (!cfg.configured) {
        res.status(503).json({
          error:
            'OANDA_API_TOKEN is not configured yet. Add OANDA_API_TOKEN (and optionally OANDA_ENV=practice|live) in Settings > Secrets, then retry.',
        });
        return;
      }

      const host =
        cfg.env === 'live' ? 'api-fxtrade.oanda.com' : 'api-fxpractice.oanda.com';
      const granularity = mapBrokerTimeframe('oanda', timeframe);
      const url = `https://${host}/v3/instruments/${cfg.instrument}/candles?granularity=${granularity}&count=${count}&price=M`;

      const upstream = await fetch(url, {
        headers: {
          Authorization: `Bearer ${cfg.token}`,
          'Accept-Datetime-Format': 'RFC3339',
        },
        signal: AbortSignal.timeout(12000),
      });

      if (!upstream.ok) {
        const errText = await upstream.text().catch(() => '');
        res.status(502).json({
          error: `OANDA returned HTTP ${upstream.status}${errText ? `: ${errText.slice(0, 180)}` : ''}`,
        });
        return;
      }

      const payload = (await upstream.json()) as { candles?: OandaRawCandle[] };
      const candles = normalizeOandaCandles(
        Array.isArray(payload.candles) ? payload.candles : []
      );
      if (candles.length < 2) {
        res.status(502).json({ error: 'OANDA returned fewer than 2 valid XAU/USD candles.' });
        return;
      }

      res.json({
        broker: 'oanda',
        timeframe,
        label: `OANDA ${cfg.env === 'live' ? 'Live' : 'Practice'} ${timeframe}`,
        candles,
      });
      return;
    }

    // MetaApi MT4 / MT5 Cloud Bridge
    const cfg = getMetaApiConfig();
    if (!cfg.configured) {
      res.status(503).json({
        error:
          'METAAPI_TOKEN and METAAPI_ACCOUNT_ID are not configured yet. Add them in Settings > Secrets, then retry.',
      });
      return;
    }

    const tfParam = mapBrokerTimeframe('metaapi', timeframe);
    const url = `https://mt-market-data-client-api-v1.${cfg.region}.agiliumtrade.ai/users/current/accounts/${encodeURIComponent(
      cfg.accountId
    )}/historical-market-data/symbols/${encodeURIComponent(
      cfg.symbol
    )}/timeframes/${tfParam}/candles?limit=${count}`;

    const upstream = await fetch(url, {
      headers: {
        'auth-token': cfg.token,
      },
      signal: AbortSignal.timeout(12000),
    });

    if (!upstream.ok) {
      const errText = await upstream.text().catch(() => '');
      res.status(502).json({
        error: `MetaApi returned HTTP ${upstream.status}${errText ? `: ${errText.slice(0, 180)}` : ''}`,
      });
      return;
    }

    const payload = (await upstream.json()) as MetaApiRawCandle[];
    const candles = normalizeMetaApiCandles(Array.isArray(payload) ? payload : []);
    if (candles.length < 2) {
      res.status(502).json({
        error: `MetaApi returned fewer than 2 valid candles for symbol ${cfg.symbol}.`,
      });
      return;
    }

    res.json({
      broker: 'metaapi',
      timeframe,
      label: `MT4/MT5 (${cfg.symbol}) ${timeframe}`,
      candles,
    });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : 'Failed to fetch candles from broker.';
    res.status(500).json({ error: message });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AurumCut server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
