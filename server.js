/**
 * Bol Khata - Minimal Express server
 * Serves /public and exposes /api/health, /api/voice (Gemini multimodal audio), and /api/parse.
 * Boots cleanly with zero configuration or API keys.
 */

const express = require('express');
const path = require('path');
const { analyzeVoiceAudio } = require('./server/provider');

const app = express();

// Configuration from environment variables
const PORT = Number(process.env.PORT) || 8080;
const GEMINI_API_KEY = (process.env.GEMINI_API_KEY || '').trim();
const GEMINI_MODEL = (process.env.GEMINI_MODEL || 'gemini-2.5-flash').trim();
const LLM_API_KEY = (process.env.LLM_API_KEY || '').trim();
const LLM_MODEL = (process.env.LLM_MODEL || 'gpt-4o-mini').trim();

const MAX_AUDIO_BYTES = 5 * 1024 * 1024; // 5 MB upload limit
const RATE_LIMIT_WINDOW_MS = 60 * 1000;
const RATE_LIMIT_MAX = 30;
const ipHits = new Map();

function checkRateLimit(ip) {
  const now = Date.now();
  const list = ipHits.get(ip) || [];
  const recent = list.filter((ts) => now - ts < RATE_LIMIT_WINDOW_MS);
  if (recent.length >= RATE_LIMIT_MAX) {
    ipHits.set(ip, recent);
    return false;
  }
  recent.push(now);
  ipHits.set(ip, recent);
  return true;
}

// Allow up to 7mb JSON so 5MB base64-encoded audio fits cleanly before exact byte check
app.use(express.json({ limit: '7mb' }));
app.use(express.static(path.join(__dirname, 'public')));

/**
 * Isolated text-LLM extraction helper for /api/parse.
 */
async function callLLM(text, lang) {
  const systemPrompt = [
    'You parse voice transcripts for an Indian small-shop credit ledger (udhaar khata).',
    'Supported intents: add_credit, record_payment, summary, confirm_yes, confirm_no, remind, unknown.',
    'Return ONLY valid JSON with keys:',
    '{"intent": string, "customerName": string|null, "amount": number|null, "items": string|null}.',
    'Strip honorifics like bhai, anna, akka, ji from customerName. Convert spoken Hindi/Tamil/English numbers to digits.'
  ].join(' ');

  const response = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${LLM_API_KEY}`
    },
    body: JSON.stringify({
      model: LLM_MODEL,
      temperature: 0,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: `Language: ${lang || 'en-IN'}\nTranscript: ${text}` }
      ]
    })
  });

  if (!response.ok) {
    throw new Error(`LLM HTTP ${response.status}`);
  }

  const data = await response.json();
  const content = data?.choices?.[0]?.message?.content;
  if (!content) {
    throw new Error('Empty LLM response');
  }

  return JSON.parse(content);
}

/**
 * Create the Express app with optional dependency injection (for unit testing).
 */
function configureVoiceRoute(targetApp, deps = {}) {
  const voiceFn = deps.analyzeVoiceAudio || analyzeVoiceAudio;
  const getGeminiKey = deps.getGeminiKey || (() => GEMINI_API_KEY);
  const getGeminiModel = deps.getGeminiModel || (() => GEMINI_MODEL);

  targetApp.post('/api/voice', async (req, res) => {
    const apiKey = getGeminiKey();
    if (!apiKey) {
      return res.status(200).json({ error: 'key not set' });
    }

    const clientIp = req.ip || req.socket?.remoteAddress || 'unknown';
    if (!checkRateLimit(clientIp)) {
      return res.status(429).json({ error: 'rate limit' });
    }

    const audioBase64 = typeof req.body?.audioBase64 === 'string' ? req.body.audioBase64.trim() : '';
    const mimeType = typeof req.body?.mimeType === 'string' ? req.body.mimeType.trim() : 'audio/webm';
    const customers = Array.isArray(req.body?.customers) ? req.body.customers : [];

    if (!audioBase64) {
      return res.status(400).json({ error: 'empty audio' });
    }

    const byteLength = Buffer.byteLength(audioBase64, 'base64');
    if (byteLength > MAX_AUDIO_BYTES) {
      return res.status(413).json({ error: 'audio too large' });
    }

    try {
      const result = await voiceFn({
        audioBase64,
        mimeType,
        customers,
        apiKey,
        model: getGeminiModel(),
        timeoutMs: 8000
      });
      return res.status(200).json({ ok: true, result });
    } catch (err) {
      console.error('Cloud voice fallback:', err.message);
      return res.status(200).json({ error: 'unavailable' });
    }
  });
}

// Health check endpoint
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    llm: Boolean(LLM_API_KEY),
    voiceCloud: Boolean(GEMINI_API_KEY)
  });
});

configureVoiceRoute(app);

// Optional text LLM parsing endpoint
app.post('/api/parse', async (req, res) => {
  if (!LLM_API_KEY) {
    return res.status(200).json({ error: 'key not set' });
  }

  const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
  const lang = typeof req.body?.lang === 'string' ? req.body.lang.trim() : 'en-IN';

  if (!text) {
    return res.status(200).json({ error: 'empty text' });
  }

  try {
    const parsed = await callLLM(text, lang);
    return res.status(200).json({ ok: true, parsed });
  } catch (err) {
    console.error('LLM parse fallback:', err.message);
    return res.status(200).json({ error: 'llm unavailable' });
  }
});

// Fallback to index.html for root or unknown non-API paths
app.get('*', (_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(
      `Bol Khata running at http://localhost:${PORT} (Smart voice: ${GEMINI_API_KEY ? 'ON' : 'key not set'})`
    );
  });
}

module.exports = { app, configureVoiceRoute, checkRateLimit };
