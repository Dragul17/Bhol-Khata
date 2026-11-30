/**
 * Isolated Cloud Voice Provider (Google Gemini multimodal audio -> structured JSON).
 * Swap analyzeVoiceAudio() to change providers (for example to Sarvam AI) without
 * touching server routes or frontend code.
 */

const VALID_LANGUAGES = new Set([
  'ta', 'hi', 'te', 'kn', 'ml', 'bn', 'mr', 'gu', 'pa', 'or', 'en', 'mixed'
]);

const VALID_INTENTS = new Set([
  'add_credit', 'record_payment', 'summary', 'remind', 'confirm_yes', 'confirm_no', 'unknown'
]);

const VOICE_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    language: {
      type: 'STRING',
      enum: ['ta', 'hi', 'te', 'kn', 'ml', 'bn', 'mr', 'gu', 'pa', 'or', 'en', 'mixed']
    },
    transcript: { type: 'STRING' },
    intent: {
      type: 'STRING',
      enum: ['add_credit', 'record_payment', 'summary', 'remind', 'confirm_yes', 'confirm_no', 'unknown']
    },
    customer_name_latin: { type: 'STRING', nullable: true },
    amount: { type: 'NUMBER', nullable: true },
    items: {
      type: 'ARRAY',
      items: { type: 'STRING' }
    },
    confidence: { type: 'NUMBER' },
    clarification_needed: { type: 'STRING' }
  },
  required: [
    'language',
    'transcript',
    'intent',
    'customer_name_latin',
    'amount',
    'items',
    'confidence',
    'clarification_needed'
  ]
};

/**
 * Validate and normalize the structured JSON returned by the provider.
 */
function normalizeProviderResult(raw) {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Invalid provider payload');
  }

  const language = VALID_LANGUAGES.has(raw.language) ? raw.language : 'en';
  const intent = VALID_INTENTS.has(raw.intent) ? raw.intent : 'unknown';
  const transcript = typeof raw.transcript === 'string' ? raw.transcript.trim() : '';

  let customerName = typeof raw.customer_name_latin === 'string'
    ? raw.customer_name_latin.trim()
    : '';
  if (!customerName) customerName = null;

  let amount = null;
  if (typeof raw.amount === 'number' && Number.isFinite(raw.amount)) {
    const rounded = Math.round(raw.amount);
    if (rounded >= 1 && rounded <= 100000) {
      amount = rounded;
    }
  }

  const items = Array.isArray(raw.items)
    ? raw.items
        .filter((x) => typeof x === 'string')
        .map((x) => x.trim())
        .filter(Boolean)
        .slice(0, 5)
    : [];

  let confidence = typeof raw.confidence === 'number' && Number.isFinite(raw.confidence)
    ? Math.max(0, Math.min(1, raw.confidence))
    : 0;

  const clarificationNeeded = typeof raw.clarification_needed === 'string'
    ? raw.clarification_needed.trim()
    : '';

  return {
    language,
    transcript,
    intent,
    customer_name_latin: customerName,
    amount,
    items,
    confidence,
    clarification_needed: clarificationNeeded
  };
}

/**
 * Build the Gemini system prompt for Indian shopkeeper voice ledger parsing.
 */
function buildSystemPrompt(customers) {
  const names = Array.isArray(customers)
    ? customers.filter((n) => typeof n === 'string' && n.trim()).slice(0, 100)
    : [];

  return [
    'You are a voice assistant for Bol Khata, a small-shop credit ledger (udhaar khata) in India.',
    'The speaker may use any Indian language (Tamil, Hindi, Telugu, Kannada, Malayalam, Bengali, Marathi, Gujarati, Punjabi, Odia, English) or mix languages in one sentence.',
    'Transcribe the audio accurately in its original script, detect the primary language code, and extract the ledger decision.',
    'Return ONLY valid JSON matching the schema.',
    'Strict rules:',
    '1. Match spoken customer names (in any script or accent) against the existing customer list when possible, and output customer_name_latin in clean Title Case Latin letters with honorifics (bhai, anna, akka, ji, sir, garu, da, di) removed.',
    '2. Quantity words before items such as "oru", "ek", "one", "oka", "ondu" (e.g. "oru samosa", "ek chai") are item quantities, NOT rupee amounts.',
    '3. items must contain short nouns only (e.g. ["tea", "samosa"]), never full sentences or verbs.',
    '4. If two amounts conflict, the amount is missing/out of range (<1 or >100000), or the customer name is unclear between two customers, set clarification_needed to a short polite question in the detected language instead of guessing, and lower confidence below 0.6.',
    '5. For short confirmations ("haan", "aama", "yes", "sari", "avunu", "ho", "hae"), use confirm_yes; for ("nahi", "illai", "no", "kadhu", "naa"), use confirm_no.',
    names.length > 0 ? `Existing customers: ${names.join(', ')}` : 'Existing customers: none yet.'
  ].join('\n');
}

/**
 * Isolated provider call (Google Gemini API).
 * Replace this single function to swap speech/LLM providers (e.g., Sarvam AI).
 */
async function analyzeVoiceAudio({
  audioBase64,
  mimeType = 'audio/webm',
  customers = [],
  apiKey,
  model = 'gemini-2.5-flash',
  timeoutMs = 8000,
  fetchImpl = globalThis.fetch
}) {
  if (!apiKey) {
    throw new Error('key not set');
  }
  if (!audioBase64) {
    throw new Error('empty audio');
  }

  const cleanMime = (mimeType || 'audio/webm').split(';')[0].trim() || 'audio/webm';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetchImpl(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: buildSystemPrompt(customers) }]
        },
        contents: [
          {
            role: 'user',
            parts: [
              {
                inlineData: {
                  mimeType: cleanMime,
                  data: audioBase64
                }
              },
              {
                text: 'Transcribe this shopkeeper voice recording and return the structured JSON decision.'
              }
            ]
          }
        ],
        generationConfig: {
          temperature: 0,
          responseMimeType: 'application/json',
          responseSchema: VOICE_RESPONSE_SCHEMA
        }
      })
    });

    if (!response.ok) {
      throw new Error(`Provider HTTP ${response.status}`);
    }

    const data = await response.json();
    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) {
      throw new Error('Empty provider response');
    }

    const parsed = JSON.parse(rawText);
    return normalizeProviderResult(parsed);
  } finally {
    clearTimeout(timer);
  }
}

module.exports = {
  analyzeVoiceAudio,
  normalizeProviderResult,
  buildSystemPrompt,
  VOICE_RESPONSE_SCHEMA
};
