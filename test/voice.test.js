const assert = require('node:assert/strict');
const express = require('express');
const { analyzeVoiceAudio } = require('../server/provider');
const { configureVoiceRoute } = require('../server');

function makeMockFetch(payloadObj, status = 200) {
  return async () => ({
    ok: status >= 200 && status < 300,
    status,
    json: async () => ({
      candidates: [
        {
          content: {
            parts: [{ text: JSON.stringify(payloadObj) }]
          }
        }
      ]
    })
  });
}

const CASES = [
  {
    name: '1. Tamil credit ("ஸ்ரீராம் 100 ரூபாய் கடன்")',
    mock: {
      language: 'ta',
      transcript: 'ஸ்ரீராம் 100 ரூபாய் கடன்',
      intent: 'add_credit',
      customer_name_latin: 'Sriram',
      amount: 100,
      items: [],
      confidence: 0.94,
      clarification_needed: ''
    },
    expect: { language: 'ta', intent: 'add_credit', customer_name_latin: 'Sriram', amount: 100 }
  },
  {
    name: '2. Tamil quantity ignored ("வெங்கடேஷ் டீ ஒரு சமோசா கடன் 20 ரூபாய்")',
    mock: {
      language: 'ta',
      transcript: 'வெங்கடேஷ் டீ ஒரு சமோசா கடன் 20 ரூபாய்',
      intent: 'add_credit',
      customer_name_latin: 'Venkatesh',
      amount: 20,
      items: ['tea', 'samosa'],
      confidence: 0.91,
      clarification_needed: ''
    },
    expect: { language: 'ta', customer_name_latin: 'Venkatesh', amount: 20, items: ['tea', 'samosa'] }
  },
  {
    name: '3. Tamil "oru samosa" alone -> quantity, not amount ₹1',
    mock: {
      language: 'ta',
      transcript: 'வெங்கடேஷ் ஒரு சமோசா கடன்',
      intent: 'add_credit',
      customer_name_latin: 'Venkatesh',
      amount: null,
      items: ['samosa'],
      confidence: 0.52,
      clarification_needed: 'வெங்கடேஷ் எவ்வளவு ரூபாய்?'
    },
    expect: { amount: null, items: ['samosa'], confidence: 0.52 }
  },
  {
    name: '4. Hindi credit ("रमेश को दो सौ पचास का उधार ब्रेड और बिस्कुट")',
    mock: {
      language: 'hi',
      transcript: 'रमेश को दो सौ पचास का उधार ब्रेड और बिस्कुट',
      intent: 'add_credit',
      customer_name_latin: 'Ramesh',
      amount: 250,
      items: ['bread', 'biscuit'],
      confidence: 0.95,
      clarification_needed: ''
    },
    expect: { language: 'hi', intent: 'add_credit', customer_name_latin: 'Ramesh', amount: 250 }
  },
  {
    name: '5. Hindi payment ("रमेश ने सौ रुपये दिए")',
    mock: {
      language: 'hi',
      transcript: 'रमेश ने सौ रुपये दिए',
      intent: 'record_payment',
      customer_name_latin: 'Ramesh',
      amount: 100,
      items: [],
      confidence: 0.93,
      clarification_needed: ''
    },
    expect: { language: 'hi', intent: 'record_payment', amount: 100 }
  },
  {
    name: '6. Telugu credit ("రాజుకు 150 రూపాయల బాకీ, పాలు మరియు బ్రెడ్")',
    mock: {
      language: 'te',
      transcript: 'రాజుకు 150 రూపాయల బాకీ, పాలు మరియు బ్రెడ్',
      intent: 'add_credit',
      customer_name_latin: 'Raju',
      amount: 150,
      items: ['milk', 'bread'],
      confidence: 0.9,
      clarification_needed: ''
    },
    expect: { language: 'te', intent: 'add_credit', customer_name_latin: 'Raju', amount: 150 }
  },
  {
    name: '7. Telugu payment ("లక్ష్మి 200 రూపాయలు ఇచ్చారు")',
    mock: {
      language: 'te',
      transcript: 'లక్ష్మి 200 రూపాయలు ఇచ్చారు',
      intent: 'record_payment',
      customer_name_latin: 'Lakshmi',
      amount: 200,
      items: [],
      confidence: 0.89,
      clarification_needed: ''
    },
    expect: { language: 'te', intent: 'record_payment', customer_name_latin: 'Lakshmi', amount: 200 }
  },
  {
    name: '8. Bengali credit ("রহিমকে ৩০০ টাকা বাকি, চাল আর ডাল")',
    mock: {
      language: 'bn',
      transcript: 'রহিমকে ৩০০ টাকা বাকি, চাল আর ডাল',
      intent: 'add_credit',
      customer_name_latin: 'Rahim',
      amount: 300,
      items: ['rice', 'dal'],
      confidence: 0.88,
      clarification_needed: ''
    },
    expect: { language: 'bn', intent: 'add_credit', customer_name_latin: 'Rahim', amount: 300 }
  },
  {
    name: '9. Bengali summary ("আজ কার কত বাকি আছে?")',
    mock: {
      language: 'bn',
      transcript: 'আজ কার কত বাকি আছে?',
      intent: 'summary',
      customer_name_latin: null,
      amount: null,
      items: [],
      confidence: 0.92,
      clarification_needed: ''
    },
    expect: { language: 'bn', intent: 'summary' }
  },
  {
    name: '10. English credit ("Add 250 credit for Suresh for rice and oil")',
    mock: {
      language: 'en',
      transcript: 'Add 250 credit for Suresh for rice and oil',
      intent: 'add_credit',
      customer_name_latin: 'Suresh',
      amount: 250,
      items: ['rice', 'oil'],
      confidence: 0.96,
      clarification_needed: ''
    },
    expect: { language: 'en', intent: 'add_credit', customer_name_latin: 'Suresh', amount: 250 }
  },
  {
    name: '11. Mixed-language sentence ("Murugan-ku two fifty kadan, bread aur milk")',
    mock: {
      language: 'mixed',
      transcript: 'Murugan-ku two fifty kadan, bread aur milk',
      intent: 'add_credit',
      customer_name_latin: 'Murugan',
      amount: 250,
      items: ['bread', 'milk'],
      confidence: 0.87,
      clarification_needed: ''
    },
    expect: { language: 'mixed', intent: 'add_credit', customer_name_latin: 'Murugan', amount: 250 }
  },
  {
    name: '12. Conflicting amount asks clarification instead of guessing',
    mock: {
      language: 'en',
      transcript: 'Ramesh 250 or 520 credit',
      intent: 'add_credit',
      customer_name_latin: 'Ramesh',
      amount: null,
      items: [],
      confidence: 0.45,
      clarification_needed: 'Did you say 250 or 520?'
    },
    expect: { amount: null, confidence: 0.45, clarification_needed: 'Did you say 250 or 520?' }
  },
  {
    name: '13. Unclear customer name asks clarification',
    mock: {
      language: 'hi',
      transcript: 'रवेश को 100 रुपये उधार',
      intent: 'add_credit',
      customer_name_latin: null,
      amount: 100,
      items: [],
      confidence: 0.5,
      clarification_needed: 'क्या आपका मतलब Ramesh या Suresh है?'
    },
    expect: { customer_name_latin: null, confidence: 0.5 }
  },
  {
    name: '14. Spoken confirmation yes ("aama")',
    mock: {
      language: 'ta',
      transcript: 'ஆமா',
      intent: 'confirm_yes',
      customer_name_latin: null,
      amount: null,
      items: [],
      confidence: 0.98,
      clarification_needed: ''
    },
    expect: { language: 'ta', intent: 'confirm_yes' }
  }
];

async function run() {
  let passed = 0;
  let failed = 0;

  for (const tc of CASES) {
    try {
      const res = await analyzeVoiceAudio({
        audioBase64: Buffer.from('fake-webm-audio').toString('base64'),
        mimeType: 'audio/webm',
        customers: ['Ramesh', 'Murugan', 'Lakshmi', 'Abdul', 'Suresh'],
        apiKey: 'fake-test-key',
        model: 'gemini-2.5-flash',
        fetchImpl: makeMockFetch(tc.mock)
      });

      for (const [k, v] of Object.entries(tc.expect)) {
        assert.deepEqual(res[k], v, `Mismatch on "${k}": got ${JSON.stringify(res[k])}, expected ${JSON.stringify(v)}`);
      }
      passed += 1;
      console.log(`PASS: ${tc.name}`);
    } catch (err) {
      failed += 1;
      console.error(`FAIL: ${tc.name}\n  ${err.message}`);
    }
  }

  // Test Express /api/voice route: key not set + unavailable + valid mocked response
  try {
    const testApp = express();
    testApp.use(express.json());
    let keyVal = '';
    let shouldFail = false;

    configureVoiceRoute(testApp, {
      getGeminiKey: () => keyVal,
      analyzeVoiceAudio: async () => {
        if (shouldFail) throw new Error('timeout');
        return CASES[0].mock;
      }
    });

    const srv = testApp.listen(0);
    const port = srv.address().port;

    // Case A: key missing -> HTTP 200 { error: "key not set" }
    const r1 = await fetch(`http://127.0.0.1:${port}/api/voice`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ audioBase64: 'YWJj', mimeType: 'audio/webm' })
    });
    assert.equal(r1.status, 200);
    assert.deepEqual(await r1.json(), { error: 'key not set' });

    // Case B: key set + provider fails -> HTTP 200 { error: "unavailable" }
    keyVal = 'fake-key';
    shouldFail = true;
    const r2 = await fetch(`http://127.0.0.1:${port}/api/voice`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ audioBase64: 'YWJj', mimeType: 'audio/webm' })
    });
    assert.equal(r2.status, 200);
    assert.deepEqual(await r2.json(), { error: 'unavailable' });

    // Case C: key set + provider succeeds -> HTTP 200 { ok: true, result }
    shouldFail = false;
    const r3 = await fetch(`http://127.0.0.1:${port}/api/voice`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ audioBase64: 'YWJj', mimeType: 'audio/webm', customers: ['Sriram'] })
    });
    assert.equal(r3.status, 200);
    const d3 = await r3.json();
    assert.equal(d3.ok, true);
    assert.equal(d3.result.customer_name_latin, 'Sriram');

    if (typeof srv.closeAllConnections === 'function') {
      srv.closeAllConnections();
    }
    await new Promise((resolve) => srv.close(resolve));
    passed += 1;
    console.log('PASS: 15. /api/voice handles missing key, provider failure, and success');
  } catch (err) {
    failed += 1;
    console.error(`FAIL: 15. /api/voice route checks\n  ${err.message}`);
  }

  console.log(`\nVoice Tests — Total: ${passed + failed}, Passed: ${passed}, Failed: ${failed}`);
  process.exitCode = failed > 0 ? 1 : 0;
}

run();
