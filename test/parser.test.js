const assert = require('node:assert/strict');
const {
  parseUtterance,
  matchCustomer,
  makeMatchKey,
  transliterateToLatin
} = require('../public/parser.js');

const DEMO_CUSTOMERS = [
  { id: 'c1', name: 'Ramesh', balance: 250 },
  { id: 'c2', name: 'Murugan', balance: 400 },
  { id: 'c3', name: 'Lakshmi', balance: 180 },
  { id: 'c4', name: 'Abdul', balance: 320 },
  { id: 'c5', name: 'Suresh', balance: 150 }
];

const tests = [
  {
    name: '1. Tamil script credit: "ஸ்ரீராம் 100 ரூபாய் கடன்"',
    input: 'ஸ்ரீராம் 100 ரூபாய் கடன்',
    expect: { intent: 'add_credit', customerName: 'Sriram', customerMatchKey: 'sriram', amount: 100 }
  },
  {
    name: '2. Tamil quantity word ignored: "வெங்கடேஷ் டீ ஒரு சமோசா கடன் 20 ரூபாய்"',
    input: 'வெங்கடேஷ் டீ ஒரு சமோசா கடன் 20 ரூபாய்',
    expect: { intent: 'add_credit', customerName: 'Venkatesh', amount: 20, items: 'tea, samosa' }
  },
  {
    name: '3. Tamil sentence verbs stripped: "வாக்கி போண்டா வடை சமோசா நான் சாப்பிட்டு இருக்கேன்"',
    input: 'வாக்கி போண்டா வடை சமோசா நான் சாப்பிட்டு இருக்கேன்',
    expect: { items: 'bonda, vada, samosa' }
  },
  {
    name: '4. Hinglish credit with items: "Ramesh ko 250 ka udhaar, bread aur biscuit"',
    input: 'Ramesh ko 250 ka udhaar, bread aur biscuit',
    expect: { intent: 'add_credit', customerName: 'Ramesh', amount: 250, items: 'bread, biscuit' }
  },
  {
    name: '5. Hindi script spoken number: "रमेश को दो सौ पचास का उधार"',
    input: 'रमेश को दो सौ पचास का उधार',
    expect: { intent: 'add_credit', customerName: 'Ramesh', amount: 250 }
  },
  {
    name: '6. Hinglish payment: "Ramesh ne 100 diye"',
    input: 'Ramesh ne 100 diye',
    expect: { intent: 'record_payment', customerName: 'Ramesh', amount: 100 }
  },
  {
    name: '7. Tamil script payment: "ரமேஷ் 100 ரூபாய் குடுத்தாங்க"',
    input: 'ரமேஷ் 100 ரூபாய் குடுத்தாங்க',
    expect: { intent: 'record_payment', customerName: 'Ramesh', amount: 100 }
  },
  {
    name: '8. Hindi script spoken payment: "रमेश ने सौ रुपये दिए"',
    input: 'रमेश ने सौ रुपये दिए',
    expect: { intent: 'record_payment', customerName: 'Ramesh', amount: 100 }
  },
  {
    name: '9. Hinglish summary: "Aaj kisko kitna baaki hai"',
    input: 'Aaj kisko kitna baaki hai',
    expect: { intent: 'summary' }
  },
  {
    name: '10. Tamil script summary: "யார் யாருக்கு எவ்வளவு பாக்கி"',
    input: 'யார் யாருக்கு எவ்வளவு பாக்கி',
    expect: { intent: 'summary' }
  },
  {
    name: '11. Hindi script summary: "किसको कितना बाकी है"',
    input: 'किसको कितना बाकी है',
    expect: { intent: 'summary' }
  },
  {
    name: '12. Confirm yes: "haan"',
    input: 'haan',
    options: { expectingConfirmation: true },
    expect: { intent: 'confirm_yes' }
  },
  {
    name: '13. Confirm yes: "aama"',
    input: 'aama',
    options: { expectingConfirmation: true },
    expect: { intent: 'confirm_yes' }
  },
  {
    name: '14. Confirm yes: "ஆமா"',
    input: 'ஆமா',
    options: { expectingConfirmation: true },
    expect: { intent: 'confirm_yes' }
  },
  {
    name: '15. Confirm yes: "हाँ"',
    input: 'हाँ',
    options: { expectingConfirmation: true },
    expect: { intent: 'confirm_yes' }
  },
  {
    name: '16. Confirm no: "illai"',
    input: 'illai',
    options: { expectingConfirmation: true },
    expect: { intent: 'confirm_no' }
  },
  {
    name: '17. Confirm no: "இல்லை"',
    input: 'இல்லை',
    options: { expectingConfirmation: true },
    expect: { intent: 'confirm_no' }
  },
  {
    name: '18. Confirm no: "नहीं"',
    input: 'नहीं',
    options: { expectingConfirmation: true },
    expect: { intent: 'confirm_no' }
  },
  {
    name: '19. Cross-script match: "Ramesh bhai" -> Ramesh',
    input: 'Ramesh bhai ko 50 udhaar',
    expect: { intent: 'add_credit', customerName: 'Ramesh', amount: 50 }
  },
  {
    name: '20. Cross-script match: "ரமேஷ்" -> Ramesh',
    input: 'ரமேஷ் 50 கடன்',
    expect: { intent: 'add_credit', customerName: 'Ramesh', amount: 50 }
  },
  {
    name: '21. Cross-script match: "रमेश" -> Ramesh',
    input: 'रमेश को 50 उधार',
    expect: { intent: 'add_credit', customerName: 'Ramesh', amount: 50 }
  },
  {
    name: '22. Tamil dative suffix stripped: "முருகனுக்கு 150 கடன்"',
    input: 'முருகனுக்கு 150 கடன்',
    expect: { intent: 'add_credit', customerName: 'Murugan', amount: 150 }
  },
  {
    name: '23. Tamil spoken compound number: "முருகன் இருநூத்தி ஐம்பது ரூபாய் கடன்"',
    input: 'முருகன் இருநூத்தி ஐம்பது ரூபாய் கடன்',
    expect: { intent: 'add_credit', customerName: 'Murugan', amount: 250 }
  },
  {
    name: '24. Tamil thousand number: "ஸ்ரீராம் இரண்டாயிரம் ரூபாய் கடன்"',
    input: 'ஸ்ரீராம் இரண்டாயிரம் ரூபாய் கடன்',
    expect: { intent: 'add_credit', customerName: 'Sriram', amount: 2000 }
  },
  {
    name: '25. English spoken number: "Add two fifty credit for Abdul for rice"',
    input: 'Add two fifty credit for Abdul for rice',
    expect: { intent: 'add_credit', customerName: 'Abdul', amount: 250, items: 'rice' }
  },
  {
    name: '26. English spoken number: "Add five hundred credit for Suresh"',
    input: 'Add five hundred credit for Suresh',
    expect: { intent: 'add_credit', customerName: 'Suresh', amount: 500 }
  },
  {
    name: '27. Hindi spoken "dedh sau" (150) & "paune do sau" (175)',
    input: 'Lakshmi ko dedh sau udhaar',
    expect: { intent: 'add_credit', customerName: 'Lakshmi', amount: 150 }
  },
  {
    name: '28. Quantity word alone ("oru samosa") does not become ₹1 amount',
    input: 'Venkatesh oru samosa kadan',
    expect: { intent: 'add_credit', customerName: 'Venkatesh', amount: null, items: 'samosa' }
  },
  {
    name: '29. Out-of-range amount (>100000) is rejected for confirmation',
    input: 'Ramesh ko 150000 udhaar',
    expect: { intent: 'add_credit', customerName: 'Ramesh', amount: null, outOfRangeAmount: 150000 }
  },
  {
    name: '30. Ambiguous amounts trigger clarification',
    input: 'Ramesh ko 250 or 520 udhaar',
    expect: { intent: 'add_credit', customerName: 'Ramesh', amount: null, ambiguousAmount: [250, 520] }
  },
  {
    name: '31. Remind in Tamil script: "ரமேஷ் நினைவூட்டு"',
    input: 'ரமேஷ் நினைவூட்டு',
    expect: { intent: 'remind', customerName: 'Ramesh' }
  },
  {
    name: '32. Remind in Hindi script: "रमेश को याद दिलाओ"',
    input: 'रमेश को याद दिलाओ',
    expect: { intent: 'remind', customerName: 'Ramesh' }
  },
  {
    name: '33. Fuzzy spelling match: "Laxmi anna 75 diye" -> Lakshmi',
    input: 'Laxmi anna 75 diye',
    expect: { intent: 'record_payment', customerName: 'Lakshmi', amount: 75 }
  }
];

let passed = 0;
let failed = 0;

for (const tc of tests) {
  try {
    const res = parseUtterance(tc.input, {
      customers: DEMO_CUSTOMERS,
      ...(tc.options || {})
    });

    for (const [key, expectedVal] of Object.entries(tc.expect)) {
      assert.deepEqual(
        res[key],
        expectedVal,
        `Mismatch on "${key}" for input "${tc.input}": got ${JSON.stringify(res[key])}, expected ${JSON.stringify(expectedVal)}`
      );
    }
    passed += 1;
    console.log(`PASS: ${tc.name}`);
  } catch (err) {
    failed += 1;
    console.error(`FAIL: ${tc.name}\n  ${err.message}`);
  }
}

// Direct tests for cross-script transliteration, match keys & ambiguous customer matching
try {
  assert.equal(makeMatchKey('ஸ்ரீராம்'), 'sriram');
  assert.equal(makeMatchKey('வெங்கடேஷ்'), makeMatchKey('Venkatesh'));
  assert.equal(makeMatchKey('ரமேஷ்'), makeMatchKey('Ramesh'));
  assert.equal(makeMatchKey('रमेश'), makeMatchKey('Ramesh'));
  assert.equal(transliterateToLatin('முருகன்'), 'murugan');
  passed += 1;
  console.log('PASS: 34. Cross-script transliteration & match keys');
} catch (err) {
  failed += 1;
  console.error(`FAIL: 34. Cross-script transliteration\n  ${err.message}`);
}

try {
  const twoSimilar = [
    { id: '1', name: 'Ramesh', balance: 100 },
    { id: '2', name: 'Rajesh', balance: 200 }
  ];
  const m = matchCustomer('Ravesh', twoSimilar);
  assert.equal(m.match, null);
  assert.equal(m.ambiguous.length, 2);
  passed += 1;
  console.log('PASS: 35. Ambiguous customer match detects two similar names');
} catch (err) {
  failed += 1;
  console.error(`FAIL: 35. Ambiguous customer match\n  ${err.message}`);
}

console.log(`\nTotal: ${passed + failed}, Passed: ${passed}, Failed: ${failed}`);
process.exit(failed > 0 ? 1 : 0);
