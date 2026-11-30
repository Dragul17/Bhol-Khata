# Bol Khata

A voice-first credit ledger (udhaar khata) for small shop owners in India, built for **Build for Bharat (Scaler x Wispr Flow), Round 2** (Theme: *Livelihoods and small business*).

## The Problem

Small shop owners (kirana stores, bakeries, tea stalls, vegetable vendors, medical shops, tailors) still write credit in paper notebooks while customers wait in line. Typing on a phone is too slow when both hands are busy packing goods or making change. Speaking lets the owner record credit, log payments, and check pending balances hands-free.

## What It Does

- **Any Indian language, auto-detected:** Tap the mic and speak in Hindi, Tamil, Telugu, Kannada, Malayalam, Bengali, Marathi, Gujarati, Punjabi, Odia, English, or a mix in one sentence. No manual language switching is required.
- **Add credit (with editable confirm card):** Say `"Ramesh ko 250 ka udhaar, bread aur biscuit"` or `"ஸ்ரீராம் 100 ரூபாய் கடன்"`. Bol Khata shows **Heard**, **I understood**, and an editable confirm card (tap name or use the number pad for amount), speaks `"Ramesh, 250 rupees, bread, biscuit. Correct?"` in the detected language, and waits for `"Yes"` / `"Haan"` / `"Aama"` or a tap on **Yes, save**.
- **Record a payment:** Say `"Ramesh ne 100 diye"`, `"ரமேஷ் 100 ரூபாய் குடுத்தாங்க"`, or `"Ramesh paid 100"`. After confirmation, the balance updates and an 8-second **Undo** toast appears.
- **Pending summary & reminders:** Say `"Aaj kisko kitna baaki hai?"` or `"Who owes me money?"` to filter and hear pending balances biggest-first, or `"Ramesh ko yaad dilao"` to prepare a `wa.me` WhatsApp reminder link.
- **Last entries & customer controls:** Pre-loads 5 sample customers (`Ramesh`, `Murugan`, `Lakshmi`, `Abdul`, `Suresh`) with **Edit / Delete**, **Last entries** delete, search (>8 customers), **Reset demo data**, and a typing box.

## Quick Start

```bash
docker compose up --build
```

Then open `http://localhost:8080` in Google Chrome.

- **No `.env` file needed:** Boots cleanly with no API keys (`Smart voice: key not set (basic mode)`).
- **Microphone requirement:** Browser mic access requires `localhost` or `HTTPS`.
- **Without Docker:** Run `npm install && npm start` (requires Node.js 18+).

## Configuration

| Variable | Default | Purpose |
| --- | --- | --- |
| `GEMINI_API_KEY` | *(empty)* | Optional Google Gemini API key for universal Indian-language audio understanding via `POST /api/voice`. |
| `GEMINI_MODEL` | `gemini-2.5-flash` | Gemini model used by `server/provider.js`. |
| `LLM_API_KEY` | *(empty)* | Optional OpenAI-compatible API key for text-only `POST /api/parse`. |
| `LLM_MODEL` | `gpt-4o-mini` | Model name sent by `/api/parse` when `LLM_API_KEY` is set. |
| `PORT` | `8080` | Port used by the Express server. |

**Fallback behavior:** When `GEMINI_API_KEY` is missing, `/api/voice` returns `{"error":"key not set"}` with HTTP 200 and the UI runs in free basic mode using the browser Web Speech API and the built-in rule-based parser (`public/parser.js`). If `GEMINI_API_KEY` is set and the cloud call fails, times out (8s), or returns confidence below `0.6`, the app falls back silently to Web Speech + `public/parser.js` or asks for clarification.

## Browser Support

- **Google Chrome:** Recommended for `MediaRecorder` audio capture, `SpeechRecognition`, and `speechSynthesis`.
- **Other browsers:** If `MediaRecorder` is unavailable, Bol Khata falls back to Web Speech or the typing box. If a `speechSynthesis` voice is missing for a regional language, the reply is shown as text only instead of speaking in the wrong accent.

## Languages and Accents

- Cloud mode (`POST /api/voice` via `server/provider.js`) transcribes and understands audio across 11+ Indian languages and mixed sentences, matching spoken names against existing Latin customer names.
- Offline mode (`public/parser.js`) supports Hindi, Tamil (script and romanised), and English, transliterates names across scripts, ignores quantity words before items (`"oru samosa"`), strips verbs from item lists, and asks instead of guessing when amounts or names are unclear.
- Replies are generated in one script per language across `en`, `hi`, `ta`, `te`, `kn`, `ml`, `bn`, `mr`, `gu`, and `pa` (with an optional **Reply** language selector defaulting to `Auto (detected)`).

## Third-Party Dependencies and Risks

- **Google Gemini API (`server/provider.js`):** Optional cloud multimodal speech-to-JSON provider (`GEMINI_API_KEY`). Carries per-request API cost, internet/latency dependency, and external availability risk; guarded by an 8s timeout, 30 req/min/IP rate limit, 5 MB upload cap, and automatic fallback to basic mode. Isolated in one function so it can be swapped (for example to Sarvam AI).
- **Web Speech API:** Free browser fallback with no key required, but depends on Chrome and degrades in noisy shops or strong accents.
- **Express (`^4.21.2`):** Serves `/public` and `/api/*`.
- **WhatsApp `wa.me` links:** Opens WhatsApp with pre-filled reminder text; does not send messages automatically.

## Project Structure

```text
.
├── Dockerfile            # Container image definition (Node 22 Alpine)
├── docker-compose.yml    # Single-command startup on port 8080 with no .env
├── .env.example          # Example environment variables (placeholders only)
├── .gitignore            # Ignores .env and node_modules
├── package.json          # Express dependency and start/test scripts
├── server.js             # Express server (/api/health, /api/voice, /api/parse)
├── server/
│   └── provider.js       # Isolated Gemini audio provider + response schema
├── public/
│   ├── index.html        # Mobile-first UI, confirm card, number pad, ledger
│   ├── style.css         # High-contrast warm theme + live volume meter
│   ├── app.js            # MediaRecorder, Web Speech fallback, 10-language TTS
│   └── parser.js         # Cross-script rule-based parser (Browser + Node)
└── test/
    ├── parser.test.js    # 35 rule-based parser & transliteration tests
    └── voice.test.js     # 15 mocked cloud voice & /api/voice tests
```

## Running the Tests

```bash
npm test
```

Runs `test/parser.test.js` (35 cases) and `test/voice.test.js` (15 mocked cloud voice and `/api/voice` route cases across Tamil, Hindi, Telugu, Bengali, and English).

## Known Limitations and Next Steps

- **Local storage only:** Ledger entries live in browser `localStorage` with no login, database, or multi-device sync.
- **No automated WhatsApp sending or customer phone book:** `wa.me` links require picking the contact manually.
- **Next steps:** Add customer phone numbers and UPI payment links, cloud backup/sync, offline PWA caching, and regional TTS voice packs.

## Live Demo and Video

- **Live demo:** add link here
- **YouTube demo:** add link here

## Team

- **Team name:** add team name here
- **Members:** add member names here
