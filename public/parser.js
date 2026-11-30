/**
 * Bol Khata - Rule-based multilingual voice parser (Hindi, Tamil, English + Tanglish/Hinglish)
 * Supports native Devanagari & Tamil scripts, cross-script transliteration, spoken numbers up to 99,999,
 * quantity-vs-amount separation, and noun-only item extraction.
 * Runs both in the browser (window.BolKhataParser) and in Node.js (module.exports).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.BolKhataParser = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // Honorifics ignored when matching or displaying customer names
  const HONORIFICS = new Set([
    'bhai', 'bhaiya', 'bhaiyya', 'anna', 'annaa', 'akka', 'ji',
    'sir', 'madam', 'maam', 'saab', 'sahab', 'garu', 'avargal',
    'amma', 'appa', 'uncle', 'aunty', 'chacha', 'kaka', 'dada',
    'भाई', 'भैया', 'जी', 'अन्ना', 'सर',
    'அண்ணா', 'அண்ணன்', 'அக்கா', 'ஜி', 'சார்', 'அவர்கள்'
  ]);

  // Quantity words: when directly preceding an item noun, never treat as a rupee amount
  const QUANTITY_WORDS = new Set([
    'one', 'ek', 'oru', 'एक', 'ஒரு'
  ]);

  // Known shop items mapped to clean short nouns
  const ITEM_ALIASES = {
    // English & Hinglish/Tanglish
    tea: 'tea', chai: 'tea', coffee: 'coffee', kaapi: 'coffee',
    milk: 'milk', doodh: 'milk', paal: 'milk',
    bread: 'bread', roti: 'roti', bun: 'bun', cake: 'cake', puffs: 'puffs',
    biscuit: 'biscuit', biscuits: 'biscuit', rusk: 'rusk',
    samosa: 'samosa', vada: 'vada', vadai: 'vada', bonda: 'bonda', bajji: 'bajji',
    idli: 'idli', dosa: 'dosa', dosai: 'dosa', poori: 'poori', pongal: 'pongal', parotta: 'parotta',
    egg: 'egg', eggs: 'eggs', anda: 'eggs', muttai: 'eggs',
    rice: 'rice', chawal: 'rice', arisi: 'rice',
    sugar: 'sugar', cheeni: 'sugar', shakkar: 'sugar', sakkarai: 'sugar',
    oil: 'oil', tel: 'oil', ennai: 'oil',
    dal: 'dal', paruppu: 'dal', atta: 'atta', maavu: 'atta',
    salt: 'salt', namak: 'salt', uppu: 'salt',
    soap: 'soap', sabun: 'soap', water: 'water', paani: 'water',
    onion: 'onion', pyaaz: 'onion', tomato: 'tomato', potato: 'potato', aloo: 'potato',
    masala: 'masala', cigarette: 'cigarette', pan: 'paan', paan: 'paan',
    banana: 'banana', apple: 'apple', chocolate: 'chocolate', juice: 'juice', curd: 'curd',

    // Tamil script
    'டீ': 'tea', 'தேநீர்': 'tea', 'காபி': 'coffee', 'பால்': 'milk',
    'பிரெட்': 'bread', 'ரொட்டி': 'bread', 'பன்': 'bun', 'கேக்': 'cake', 'பப்ஸ்': 'puffs',
    'பிஸ்கட்': 'biscuit', 'பிஸ்கெட்': 'biscuit', 'ரஸ்க்': 'rusk',
    'சமோசா': 'samosa', 'வடை': 'vada', 'போண்டா': 'bonda', 'பஜ்ஜி': 'bajji',
    'இட்லி': 'idli', 'தோசை': 'dosa', 'பூரி': 'poori', 'பொங்கல்': 'pongal', 'புரோட்டா': 'parotta',
    'முட்டை': 'eggs', 'அரிசி': 'rice', 'சர்க்கரை': 'sugar', 'சீனி': 'sugar',
    'எண்ணெய்': 'oil', 'பருப்பு': 'dal', 'மாவு': 'atta', 'உப்பு': 'salt',
    'சோப்பு': 'soap', 'தண்ணீர்': 'water', 'வெங்காயம்': 'onion', 'தக்காளி': 'tomato',
    'உருளைக்கிழங்கு': 'potato', 'மசாலா': 'masala', 'பழம்': 'fruit', 'வாழைப்பழம்': 'banana',
    'தயிர்': 'curd', 'ஜூஸ்': 'juice', 'சாக்லேட்': 'chocolate',

    // Hindi Devanagari
    'चाय': 'tea', 'कॉफी': 'coffee', 'दूध': 'milk',
    'ब्रेड': 'bread', 'रोटी': 'roti', 'बन': 'bun', 'केक': 'cake',
    'बिस्कुट': 'biscuit', 'बिस्किट': 'biscuit', 'रस्क': 'rusk',
    'समोसा': 'samosa', 'वड़ा': 'vada', 'बोंडा': 'bonda', 'भजिया': 'bajji', 'पकोड़ा': 'pakora',
    'इडली': 'idli', 'डोसा': 'dosa', 'पूरी': 'poori',
    'अंडा': 'eggs', 'अंडे': 'eggs', 'चावल': 'rice', 'चीनी': 'sugar', 'शक्कर': 'sugar',
    'तेल': 'oil', 'दाल': 'dal', 'आटा': 'atta', 'नमक': 'salt',
    'साबुन': 'soap', 'पानी': 'water', 'प्याज': 'onion', 'टमाटर': 'tomato',
    'आलू': 'potato', 'मसाला': 'masala', 'केला': 'banana', 'दही': 'curd', 'चॉकलेट': 'chocolate'
  };

  // Currency words used to recognize amounts cleanly
  const CURRENCY_WORDS = new Set([
    '₹', 'rs', 'inr', 'rupee', 'rupees', 'rupaye', 'rupaya', 'rupai', 'rubai', 'bucks',
    'रुपये', 'रुपया', 'रुपए', 'ரூபாய்', 'ரூபா', 'ரூ'
  ]);

  // Intent keywords (both Roman & native scripts)
  const INTENT_KEYWORDS = new Set([
    'udhaar', 'udhar', 'udhari', 'kadan', 'credit', 'add', 'likh', 'likho', 'ezhuthu', 'chadhana',
    'ஒதார்', 'உதார்', 'கடன்', 'கடனா', 'கடன', 'எழுது', 'எழுதுங்க',
    'उधार', 'उधारी', 'क्रेडिट', 'लिखो', 'लिख',
    'diye', 'diya', 'paid', 'pay', 'payment', 'received', 'jama', 'mila', 'aaya', 'wapas', 'vasool', 'settled',
    'kuduthaanga', 'kuduthaan', 'kudutha', 'kudutthar', 'koduthaanga', 'koduthaan', 'kodutha',
    'குடுத்தாங்க', 'கொடுத்தார்', 'கொடுத்தாங்க', 'கொடுத்தான்', 'செலுத்தினார்', 'குடுத்தார்',
    'दिए', 'दिये', 'दिया', 'जमा',
    'baaki', 'baki', 'pending', 'owes', 'owe', 'summary', 'hisaab', 'hisab', 'kisko', 'kitna', 'kitne',
    'yaar', 'yaaru', 'evvalavu', 'evlo',
    'பாக்கி', 'யார்', 'யாருக்கு', 'எவ்வளவு', 'बाकी', 'किसको', 'कितना',
    'yaad', 'dilao', 'dila', 'remind', 'reminder', 'nyabagam', 'நினைவூட்டு', 'நியாபகம்', 'याद', 'दिलाओ',
    'haan', 'ha', 'han', 'yes', 'ok', 'okay', 'correct', 'sari', 'aama', 'aam', 'theek', 'thik',
    'ஆமா', 'ஆம்', 'சரி', 'हाँ', 'हां', 'ठीक',
    'nahi', 'nahin', 'no', 'illai', 'illa', 'cancel', 'galat', 'wrong', 'vendam',
    'இல்லை', 'இல்ல', 'வேண்டாம்', 'नहीं'
  ]);

  // Pronouns, verbs, particles & filler words that must NEVER become customer names or items
  const FILLER_AND_VERBS = new Set([
    // English
    'i', 'me', 'my', 'we', 'our', 'you', 'your', 'he', 'she', 'they', 'it', 'this', 'that',
    'a', 'an', 'the', 'and', 'or', 'for', 'to', 'from', 'of', 'in', 'on', 'at', 'by', 'with',
    'today', 'yesterday', 'now', 'please', 'pls', 'record', 'save', 'put', 'give', 'gave',
    'ate', 'eat', 'eating', 'had', 'have', 'has', 'bought', 'buy', 'buying', 'took', 'take', 'taken',
    'got', 'get', 'want', 'wanted', 'need', 'needed', 'is', 'am', 'are', 'was', 'were', 'been',
    'bill', 'amount', 'balance', 'account', 'khata', 'money', 'who', 'total', 'list', 'back', 'just', 'only',

    // Hindi (Roman + Devanagari)
    'aaj', 'kal', 'abhi', 'ko', 'ka', 'ki', 'ke', 'ne', 'se', 'me', 'mein', 'par', 'pe', 'aur', 'bhi',
    'main', 'maine', 'hum', 'tum', 'aap', 'mera', 'meri', 'mere', 'tera', 'uska', 'apna',
    'liye', 'de', 'karo', 'kar', 'hai', 'hain', 'hu', 'hun', 'ho', 'tha', 'the', 'thi',
    'khaya', 'khaye', 'khayi', 'liya', 'liye', 'gaya', 'gayi', 'raha', 'rahi', 'dena', 'lena',
    'आज', 'कल', 'अभी', 'को', 'का', 'की', 'के', 'ने', 'से', 'में', 'पर', 'और', 'भी', 'लिए',
    'मैं', 'मैंने', 'हम', 'तुम', 'आप', 'यह', 'वह', 'हूँ', 'हूं', 'है', 'हैं', 'था', 'थे', 'थी',
    'खाया', 'खाये', 'खाई', 'लिया', 'लिए', 'ली', 'गया', 'गई', 'रहा', 'रही', 'करो', 'करना',

    // Tamil (Roman + Tamil script)
    'ku', 'kku', 'ukku', 'oda', 'la', 'na', 'enna', 'ippo', 'innaiku', 'nethu', 'apram', 'matrum', 'mattum',
    'naan', 'nan', 'nee', 'avan', 'aval', 'avar', 'enakku', 'unakku', 'vaakki',
    'saapittu', 'saapten', 'saapttaen', 'irukken', 'irukku', 'irukiren', 'vaanginen', 'vaangi', 'kuduthen', 'podu',
    'நான்', 'நா', 'நீ', 'அவன்', 'அவள்', 'அவர்', 'எனக்கு', 'உனக்கு', 'இப்போ', 'இன்னைக்கு', 'நேத்து',
    'வாக்கி', 'சாப்பிட்டு', 'சாப்பிட்டேன்', 'சாப்பிட்ட', 'இருக்கேன்', 'இருக்கு', 'இருக்கிறேன்',
    'வாங்கினேன்', 'வாங்கி', 'குடுத்தேன்', 'கொடுத்தேன்', 'போட்டேன்', 'சொன்னேன்',
    'கணக்கு', 'மொத்தம்', 'மட்டும்', 'அப்புறம்', 'மற்றும்', 'க்கு', 'உக்கு', 'ல', 'லெ', 'ஆ', 'ஓட'
  ]);

  // Spoken number dictionaries across English, Hindi (roman + Devanagari) and Tamil (roman + Tamil script)
  const NUMBER_WORDS = {
    // English
    zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5,
    six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
    eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15,
    sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
    twenty: 20, thirty: 30, forty: 40, fifty: 50,
    sixty: 60, seventy: 70, eighty: 80, ninety: 90,
    hundred: 100, thousand: 1000,

    // Hindi (Romanised)
    ek: 1, do: 2, teen: 3, tin: 3, chaar: 4, char: 4, paanch: 5, panch: 5,
    chhe: 6, che: 6, cheh: 6, saat: 7, sat: 7, aath: 8, ath: 8, nau: 9,
    das: 10, dus: 10, gyarah: 11, barah: 12, terah: 13, chaudah: 14, pandrah: 15,
    solah: 16, satrah: 17, atharah: 18, unnis: 19,
    bees: 20, bis: 20, ikkees: 21, bais: 22, teis: 23, chaubis: 24,
    pachees: 25, pachis: 25, pachchees: 25, chhabbees: 26, sattais: 27, atthais: 28, untis: 29,
    tees: 30, tis: 30, iktees: 31, battees: 32, tentees: 33, chautees: 34, pantees: 35, paintis: 35,
    chaalis: 40, chalis: 40, paintalis: 45,
    pachaas: 50, pachas: 50, pachpan: 55,
    saath: 60, sath: 60, painsath: 65,
    sattar: 70, pachhattar: 75,
    assi: 80, pichasi: 85,
    nabbe: 90, pichanve: 95, ninyanve: 99,
    sau: 100, so: 100, hazaar: 1000, hazar: 1000,
    dedh: 1.5, dhai: 2.5, sava: 1.25, paune: 0.75,

    // Hindi (Devanagari)
    'एक': 1, 'दो': 2, 'तीन': 3, 'चार': 4, 'पांच': 5, 'पाँच': 5,
    'छह': 6, 'छः': 6, 'सात': 7, 'आठ': 8, 'नौ': 9, 'दस': 10,
    'ग्यारह': 11, 'बारह': 12, 'तेरह': 13, 'चौदह': 14, 'पंद्रह': 15,
    'सोलह': 16, 'सत्रह': 17, 'अठारह': 18, 'उन्नीस': 19,
    'बीस': 20, 'इक्कीस': 21, 'बाईस': 22, 'तेईस': 23, 'चौबीस': 24, 'पच्चीस': 25,
    'तीस': 30, 'पैंतीस': 35, 'चालीस': 40, 'पैंतालीस': 45,
    'पचास': 50, 'पचपन': 55, 'साठ': 60, 'पैंसठ': 65,
    'सत्तर': 70, 'पचहत्तर': 75, 'अस्सी': 80, 'पचासी': 85, 'नब्बे': 90, 'निन्यानवे': 99,
    'सौ': 100, 'हजार': 1000, 'हज़ार': 1000, 'डेढ़': 1.5, 'ढाई': 2.5, 'सवा': 1.25, 'पौने': 0.75,

    // Tamil (Romanised)
    onnu: 1, ondru: 1, oru: 1,
    rendu: 2, irandu: 2, iru: 2,
    moonu: 3, moondru: 3, munu: 3,
    naalu: 4, naangu: 4, nalu: 4,
    anju: 5, aindhu: 5, ainthu: 5,
    aaru: 6, aru: 6,
    ezhu: 7, elu: 7,
    ettu: 8,
    ombadhu: 9, onbadhu: 9, onpathu: 9,
    paththu: 10, pathu: 10,
    padhinonnu: 11, pannendu: 12, padhinaaru: 16,
    irupadhu: 20, irubadhu: 20, iruvathu: 20, irupathu: 20, irupathi: 20,
    muppadhu: 30, muppathu: 30, muppathi: 30,
    naarpadhu: 40, naappadhu: 40, nappathu: 40, naappathi: 40,
    ambadhu: 50, aimbadhu: 50, aimpathu: 50, ampathu: 50, aimbathi: 50, ambathi: 50,
    arubadhu: 60, aruvathu: 60, aruvathi: 60,
    ezhubadhu: 70, eluvathu: 70, eluvathi: 70,
    embadhu: 80, enbathu: 80, enbathi: 80,
    thonnooru: 90, thonnoori: 90,
    nooru: 100, noori: 100, noothi: 100, nootru: 100,
    irunooru: 200, iranooru: 200, irunoothi: 200,
    munnooru: 300, munnoothi: 300,
    naanooru: 400, naanoothi: 400,
    ainooru: 500, ainoothi: 500,
    aranooru: 600, arunooru: 600,
    ezhunooru: 700, elunooru: 700,
    ennooru: 800,
    thollayiram: 900,
    aayiram: 1000, ayiram: 1000, aayirathi: 1000,
    rendaayiram: 2000, moonaayiram: 3000, naalaayiram: 4000, anjaayiram: 5000,

    // Tamil (Script)
    'ஒன்று': 1, 'ஒண்ணு': 1, 'ஒரு': 1,
    'இரண்டு': 2, 'ரெண்டு': 2,
    'மூன்று': 3, 'மூணு': 3,
    'நான்கு': 4, 'நாலு': 4,
    'ஐந்து': 5, 'அஞ்சு': 5,
    'ஆறு': 6, 'ஏழு': 7, 'எட்டு': 8, 'ஒன்பது': 9, 'பத்து': 10,
    'பதினொன்று': 11, 'பன்னிரண்டு': 12, 'பதிமூன்று': 13, 'பதினான்கு': 14, 'பதினைந்து': 15,
    'பதினாறு': 16, 'பதினேழு': 17, 'பதினெட்டு': 18, 'பத்தொன்பது': 19,
    'இருபது': 20, 'இருபத்தி': 20, 'இருபத்தைந்து': 25,
    'முப்பது': 30, 'முப்பத்தி': 30, 'முப்பத்தைந்து': 35,
    'நாற்பது': 40, 'நாற்பத்தி': 40, 'நாற்பத்தைந்து': 45,
    'ஐம்பது': 50, 'ஐம்பத்தி': 50, 'அம்பது': 50, 'அம்பத்தி': 50, 'ஐம்பத்தைந்து': 55, 'அம்பத்தைந்து': 55,
    'அறுபது': 60, 'அறுபத்தி': 60,
    'எழுபது': 70, 'எழுபத்தி': 70,
    'எண்பது': 80, 'எண்பத்தி': 80,
    'தொண்ணூறு': 90, 'தொண்ணூற்றி': 90,
    'நூறு': 100, 'நூற்றி': 100, 'நூத்தி': 100, 'நூற்று': 100,
    'இருநூறு': 200, 'இருநூற்றி': 200, 'இருநூத்தி': 200, 'இருநூற்று': 200,
    'முன்னூறு': 300, 'முந்நூறு': 300, 'முன்னூற்றி': 300, 'முந்நூற்றி': 300, 'முன்னூத்தி': 300, 'முந்நூத்தி': 300,
    'நானூறு': 400, 'நானூற்றி': 400, 'நானூத்தி': 400,
    'ஐநூறு': 500, 'ஐந்நூறு': 500, 'ஐநூற்றி': 500, 'ஐந்நூற்றி': 500, 'ஐநூத்தி': 500, 'ஐந்நூத்தி': 500,
    'ஆறுநூறு': 600, 'அறுநூறு': 600, 'அறுநூற்றி': 600, 'ஆறுநூத்தி': 600,
    'ஏழுநூறு': 700, 'எழுநூறு': 700, 'எழுநூற்றி': 700, 'ஏழுநூத்தி': 700,
    'எண்ணூறு': 800, 'எண்நூறு': 800, 'எண்ணூற்றி': 800, 'எண்ணூத்தி': 800,
    'தொள்ளாயிரம்': 900, 'தொள்ளாயிரத்தி': 900,
    'ஆயிரம்': 1000, 'ஆயிரத்தி': 1000, 'ஆயிரத்து': 1000,
    'இரண்டாயிரம்': 2000, 'ரெண்டாயிரம்': 2000, 'இரண்டாயிரத்தி': 2000,
    'மூவாயிரம்': 3000, 'மூணாயிரம்': 3000,
    'நாலாயிரம்': 4000, 'ஐயாயிரம்': 5000, 'அஞ்சாயிரம்': 5000,
    'ஆறாயிரம்': 6000, 'ஏழாயிரம்': 7000, 'எட்டாயிரம்': 8000, 'ஒன்பதாயிரம்': 9000, 'பத்தாயிரம்': 10000
  };

  // --- Transliteration Tables (Tamil & Devanagari -> Latin) ---

  const TAMIL_VOWELS = {
    'அ': 'a', 'ஆ': 'aa', 'இ': 'i', 'ஈ': 'ee', 'உ': 'u', 'ஊ': 'oo',
    'எ': 'e', 'ஏ': 'e', 'ஐ': 'ai', 'ஒ': 'o', 'ஓ': 'o', 'ஔ': 'au'
  };

  const TAMIL_CONSONANTS = {
    'க': 'k', 'ங': 'ng', 'ச': 's', 'ஞ': 'ny', 'ட': 't', 'ண': 'n',
    'த': 'th', 'ந': 'n', 'ன': 'n', 'ப': 'p', 'ம': 'm', 'ய': 'y',
    'ர': 'r', 'ற': 'r', 'ல': 'l', 'ள': 'l', 'ழ': 'zh', 'வ': 'v',
    'ஜ': 'j', 'ஷ': 'sh', 'ஸ': 's', 'ஹ': 'h', 'ஶ': 'sh'
  };

  const TAMIL_MATRAS = {
    '\u0BBE': 'a',  // ா
    '\u0BBF': 'i',  // ி
    '\u0BC0': 'ee', // ீ
    '\u0BC1': 'u',  // ு
    '\u0BC2': 'oo', // ூ
    '\u0BC6': 'e',  // ெ
    '\u0BC7': 'e',  // ே
    '\u0BC8': 'ai', // ை
    '\u0BCA': 'o',  // ொ
    '\u0BCB': 'o',  // ோ
    '\u0BCC': 'au'  // ௌ
  };

  const DEVA_VOWELS = {
    'अ': 'a', 'आ': 'aa', 'इ': 'i', 'ई': 'ee', 'उ': 'u', 'ऊ': 'oo',
    'ऋ': 'ri', 'ए': 'e', 'ऐ': 'ai', 'ओ': 'o', 'औ': 'au'
  };

  const DEVA_CONSONANTS = {
    'क': 'k', 'ख': 'kh', 'ग': 'g', 'घ': 'gh', 'ङ': 'ng',
    'च': 'ch', 'छ': 'chh', 'ज': 'j', 'झ': 'jh', 'ञ': 'ny',
    'ट': 't', 'ठ': 'th', 'ड': 'd', 'ढ': 'dh', 'ण': 'n',
    'त': 't', 'थ': 'th', 'द': 'd', 'ध': 'dh', 'न': 'n',
    'प': 'p', 'फ': 'ph', 'ब': 'b', 'भ': 'bh', 'म': 'm',
    'य': 'y', 'र': 'r', 'ल': 'l', 'व': 'v',
    'श': 'sh', 'ष': 'sh', 'स': 's', 'ह': 'h',
    'क़': 'q', 'ख़': 'kh', 'ग़': 'g', 'ज़': 'z', 'फ़': 'f', 'ड़': 'd', 'ढ़': 'dh'
  };

  const DEVA_MATRAS = {
    '\u093E': 'a',  // ा
    '\u093F': 'i',  // ि
    '\u0940': 'i',  // ी
    '\u0941': 'u',  // ु
    '\u0942': 'oo', // ू
    '\u0943': 'ri', // ृ
    '\u0947': 'e',  // े
    '\u0948': 'ai', // ै
    '\u094B': 'o',  // ो
    '\u094C': 'au'  // ौ
  };

  /**
   * Convert Tamil script to readable Latin letters.
   */
  function transliterateTamil(word) {
    let out = '';
    const chars = Array.from(word);
    for (let i = 0; i < chars.length; i++) {
      const ch = chars[i];

      // Ligature ஸ்ரீ -> sri
      if ((ch === 'ஸ' || ch === 'ஶ') && chars[i + 1] === '\u0BCD' && chars[i + 2] === 'ர' && chars[i + 3] === '\u0BC0') {
        out += 'sri';
        i += 3;
        continue;
      }

      if (TAMIL_VOWELS[ch]) {
        out += TAMIL_VOWELS[ch];
        continue;
      }

      if (TAMIL_CONSONANTS[ch]) {
        let base = TAMIL_CONSONANTS[ch];
        const next = chars[i + 1];

        // Contextual voicing for natural Tamil spelling
        if (ch === 'ங' && next === '\u0BCD' && chars[i + 2] === 'க') {
          base = 'n';
        } else if (ch === 'க' && i >= 2 && chars[i - 2] === 'ங' && chars[i - 1] === '\u0BCD') {
          base = 'k';
        } else if (ch === 'க' && i > 0 && chars[i - 1] !== '\u0BCD') {
          base = 'g';
        }

        if (next === '\u0BCD') {
          out += base;
          i += 1;
        } else if (next && TAMIL_MATRAS[next]) {
          out += base + TAMIL_MATRAS[next];
          i += 1;
        } else {
          out += base + 'a';
        }
        continue;
      }

      if (ch === 'ஃ') {
        out += 'h';
        continue;
      }

      if (!/[\u0B80-\u0BFF]/.test(ch)) {
        out += ch;
      }
    }
    return out;
  }

  /**
   * Convert Devanagari script to readable Latin letters (with word-final schwa deletion).
   */
  function transliterateDevanagari(word) {
    let out = '';
    const chars = Array.from(word);

    for (let i = 0; i < chars.length; i++) {
      const ch = chars[i];

      let baseCh = ch;
      if (chars[i + 1] === '\u093C' && DEVA_CONSONANTS[ch + '\u093C']) {
        baseCh = ch + '\u093C';
        i += 1;
      }

      // Conjuncts श्र, क्ष
      if (baseCh === 'श' && chars[i + 1] === '\u094D' && chars[i + 2] === 'र') {
        const after = chars[i + 3];
        if (after && DEVA_MATRAS[after]) {
          out += 'shr' + DEVA_MATRAS[after];
          i += 3;
        } else {
          out += 'shra';
          i += 2;
        }
        continue;
      }
      if (baseCh === 'क' && chars[i + 1] === '\u094D' && chars[i + 2] === 'ष') {
        const after = chars[i + 3];
        if (after === '\u094D') {
          out += 'ksh';
          i += 3;
        } else if (after && DEVA_MATRAS[after]) {
          out += 'ksh' + DEVA_MATRAS[after];
          i += 3;
        } else {
          out += 'ksha';
          i += 2;
        }
        continue;
      }

      if (DEVA_VOWELS[baseCh]) {
        out += DEVA_VOWELS[baseCh];
        continue;
      }

      if (DEVA_CONSONANTS[baseCh]) {
        const base = DEVA_CONSONANTS[baseCh];
        const next = chars[i + 1];

        if (next === '\u094D') {
          out += base;
          i += 1;
        } else if (next && DEVA_MATRAS[next]) {
          out += base + DEVA_MATRAS[next];
          i += 1;
        } else {
          const isWordEnd = i === chars.length - 1;
          const prevWasHalant = i >= 1 && chars[i - 1] === '\u094D';
          out += (isWordEnd && !prevWasHalant && out.length > 0) ? base : (base + 'a');
        }
        continue;
      }

      if (ch === '\u0902' || ch === '\u0901') {
        out += 'n';
        continue;
      }
      if (ch === '\u0903') {
        out += 'h';
        continue;
      }

      if (!/[\u0900-\u097F]/.test(ch)) {
        out += ch;
      }
    }
    return out;
  }

  /**
   * Transliterate any mixed-script text into Latin letters.
   */
  function transliterateToLatin(text) {
    if (!text || typeof text !== 'string') return '';
    return text
      .split(/\s+/)
      .filter(Boolean)
      .map((tok) => {
        if (/[\u0B80-\u0BFF]/.test(tok)) return transliterateTamil(tok);
        if (/[\u0900-\u097F]/.test(tok)) return transliterateDevanagari(tok);
        return tok;
      })
      .join(' ')
      .trim();
  }

  /**
   * Convert Devanagari and Tamil numerals to ASCII digits.
   */
  function normalizeDigits(text) {
    if (!text) return '';
    const devanagari = '०१२३४५६७८९';
    const tamil = '௦௧௨௩௪௫௬௭௮௯';
    return text
      .replace(/[०-९]/g, (ch) => String(devanagari.indexOf(ch)))
      .replace(/[௦-௯]/g, (ch) => String(tamil.indexOf(ch)));
  }

  /**
   * Strip Tamil/Latin dative/ergative suffixes attached directly to a token.
   */
  function stripCaseSuffix(token) {
    if (!token) return '';
    const t = token.replace(/['’`.,!?₹।]/g, '').trim();

    const hyph = t.match(/^(.+?)-(ku|kku|ukku|ko|ne|ka|ki|ke|ji)$/i);
    if (hyph && hyph[1].length >= 2) {
      return hyph[1];
    }

    if (/[\u0B80-\u0BFF]/.test(t) && t.length > 4) {
      if (/\u0BC1\u0B95\u0BCD\u0B95\u0BC1$/.test(t)) {
        return t.replace(/\u0BC1\u0B95\u0BCD\u0B95\u0BC1$/, '\u0BCD');
      }
      if (/\u0B95\u0BCD\u0B95\u0BC1$/.test(t)) {
        return t.replace(/\u0B95\u0BCD\u0B95\u0BC1$/, '');
      }
    }

    return t;
  }

  /**
   * Normalize a name to clean lowercase Latin without honorifics or punctuation.
   */
  function normalizeName(name) {
    if (!name || typeof name !== 'string') return '';
    const words = name
      .replace(/['’`.,!?₹।]/g, ' ')
      .split(/\s+/)
      .filter(Boolean)
      .map(stripCaseSuffix)
      .filter((w) => {
        const lower = w.toLowerCase();
        return w && !HONORIFICS.has(lower) && !FILLER_AND_VERBS.has(lower) && !INTENT_KEYWORDS.has(lower);
      });

    return transliterateToLatin(words.join(' '))
      .toLowerCase()
      .replace(/(bhai|bhaiya|anna|akka|ji)$/i, '')
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  /**
   * Phonetic match key for cross-script & fuzzy customer matching.
   */
  function makeMatchKey(name) {
    const norm = normalizeName(name);
    if (!norm) return '';
    return norm
      .replace(/shr/g, 'sr')
      .replace(/ph/g, 'f')
      .replace(/bh/g, 'b')
      .replace(/dh/g, 'd')
      .replace(/th/g, 't')
      .replace(/kh/g, 'k')
      .replace(/gh/g, 'g')
      .replace(/sh/g, 's')
      .replace(/zh/g, 'l')
      .replace(/w/g, 'v')
      .replace(/aa/g, 'a')
      .replace(/ee/g, 'i')
      .replace(/oo/g, 'u')
      .replace(/x/g, 'ks')
      .replace(/(.)\1+/g, '$1')
      .replace(/\s+/g, '');
  }

  /**
   * Format a name in Title Case Latin script.
   */
  function formatDisplayName(raw) {
    const norm = normalizeName(raw);
    if (!norm) return '';
    return norm
      .split(/\s+/)
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(' ');
  }

  /**
   * Standard Levenshtein edit distance.
   */
  function levenshtein(a, b) {
    if (a === b) return 0;
    if (!a.length) return b.length;
    if (!b.length) return a.length;

    const dp = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
    for (let i = 0; i <= a.length; i++) dp[i][0] = i;
    for (let j = 0; j <= b.length; j++) dp[0][j] = j;

    for (let i = 1; i <= a.length; i++) {
      for (let j = 1; j <= b.length; j++) {
        const cost = a[i - 1] === b[j - 1] ? 0 : 1;
        dp[i][j] = Math.min(
          dp[i - 1][j] + 1,
          dp[i][j - 1] + 1,
          dp[i - 1][j - 1] + cost
        );
      }
    }
    return dp[a.length][b.length];
  }

  /**
   * Match a spoken/typed name against existing customers using cross-script match keys.
   */
  function matchCustomer(rawName, customers) {
    const list = Array.isArray(customers) ? customers : [];
    const queryNorm = normalizeName(rawName);
    const queryKey = makeMatchKey(rawName);
    if (!queryKey) return { match: null, ambiguous: [] };

    const scored = [];

    for (const c of list) {
      const targetNorm = normalizeName(c.name);
      const targetKey = makeMatchKey(c.matchKey || c.name);
      if (!targetKey) continue;

      if (targetNorm === queryNorm || targetKey === queryKey) {
        scored.push({ customer: c, score: 1.0 });
        continue;
      }

      const targetFirst = makeMatchKey((targetNorm.split(' ')[0]) || '');
      const queryFirst = makeMatchKey((queryNorm.split(' ')[0]) || '');
      if (targetFirst && targetFirst === queryFirst && queryNorm.split(' ').length === 1) {
        scored.push({ customer: c, score: 0.92 });
        continue;
      }

      const maxLen = Math.max(queryKey.length, targetKey.length);
      const dist = levenshtein(queryKey, targetKey);
      const maxAllowed = maxLen <= 4 ? 1 : 2;

      if (dist <= maxAllowed) {
        const sim = 1 - dist / Math.max(maxLen, 1);
        scored.push({ customer: c, score: sim });
      }
    }

    if (scored.length === 0) {
      return { match: null, ambiguous: [] };
    }

    scored.sort((a, b) => b.score - a.score);
    const topScore = scored[0].score;
    const closeMatches = scored.filter((s) => topScore - s.score <= 0.06);

    if (closeMatches.length > 1) {
      return {
        match: null,
        ambiguous: closeMatches.map((s) => s.customer)
      };
    }

    return { match: scored[0].customer, ambiguous: [] };
  }

  function cleanWord(tok) {
    return tok.toLowerCase().replace(/^[.,!?;:'"()।]+|[.,!?;:'"()।]+$/g, '');
  }

  function isItemLikeWord(word) {
    if (!word) return false;
    if (ITEM_ALIASES[word]) return true;
    return !CURRENCY_WORDS.has(word) && !INTENT_KEYWORDS.has(word) &&
      !FILLER_AND_VERBS.has(word) && !Object.prototype.hasOwnProperty.call(NUMBER_WORDS, word);
  }

  /**
   * Parse spoken/numeric amounts up to 99,999 while ignoring quantity words before items.
   */
  function extractAmounts(text) {
    const normalized = normalizeDigits(text)
      .replace(/₹|rs\.?|inr/gi, ' ₹ ')
      .replace(/\/-/g, ' ');

    const rawTokens = normalized.trim().split(/\s+/).filter(Boolean);
    const candidates = [];

    let i = 0;
    while (i < rawTokens.length) {
      const word = cleanWord(rawTokens[i]);

      if (/^-?\d+(\.\d+)?$/.test(word)) {
        const val = parseFloat(word);
        const prev = i > 0 ? cleanWord(rawTokens[i - 1]) : '';
        const next = i + 1 < rawTokens.length ? cleanWord(rawTokens[i + 1]) : '';
        const hasCurrency = CURRENCY_WORDS.has(prev) || CURRENCY_WORDS.has(next);
        const hasIntent = INTENT_KEYWORDS.has(prev) || INTENT_KEYWORDS.has(next);

        let score = 1;
        if (hasCurrency) score += 4;
        if (hasIntent) score += 2;

        candidates.push({
          value: val,
          startIdx: i,
          endIdx: i,
          score,
          outOfRange: val < 1 || val > 100000
        });
        i += 1;
        continue;
      }

      if (Object.prototype.hasOwnProperty.call(NUMBER_WORDS, word)) {
        const startIdx = i;
        const nextAfterFirst = i + 1 < rawTokens.length ? cleanWord(rawTokens[i + 1]) : '';

        // Quantity word directly before an item noun (e.g. "ஒரு சமோசா", "oru samosa", "ek chai")
        if (
          QUANTITY_WORDS.has(word) &&
          nextAfterFirst &&
          !CURRENCY_WORDS.has(nextAfterFirst) &&
          !Object.prototype.hasOwnProperty.call(NUMBER_WORDS, nextAfterFirst) &&
          !INTENT_KEYWORDS.has(nextAfterFirst) &&
          isItemLikeWord(nextAfterFirst)
        ) {
          i += 1;
          continue;
        }

        let total = 0;
        let current = 0;
        let j = i;
        let prevVal = null;

        while (j < rawTokens.length) {
          const w = cleanWord(rawTokens[j]);
          if (!Object.prototype.hasOwnProperty.call(NUMBER_WORDS, w)) {
            if ((w === 'and' || w === 'aur' || w === 'और') && j + 1 < rawTokens.length &&
                Object.prototype.hasOwnProperty.call(NUMBER_WORDS, cleanWord(rawTokens[j + 1]))) {
              j += 1;
              continue;
            }
            break;
          }

          const val = NUMBER_WORDS[w];

          if (
            prevVal !== null &&
            prevVal >= 1 &&
            prevVal <= 19 &&
            Number.isInteger(prevVal) &&
            val >= 20 &&
            val <= 99 &&
            val !== 100 &&
            val !== 1000
          ) {
            current = prevVal * 100 + val;
            prevVal = null;
            j += 1;
            continue;
          }

          if (val === 1000) {
            current = (current === 0 ? 1 : current) * 1000;
            total += current;
            current = 0;
            prevVal = null;
          } else if (val === 100) {
            current = (current === 0 ? 1 : current) * 100;
            prevVal = null;
          } else if (val === 1.5 || val === 2.5 || val === 1.25 || val === 0.75) {
            current = val;
            prevVal = val;
          } else if (val >= 1000) {
            total += val;
            prevVal = null;
          } else if (val >= 100 && val < 1000 && val % 100 === 0) {
            current += val;
            prevVal = null;
          } else {
            if (prevVal === 0.75 && val >= 2 && val <= 10) {
              current = val - 0.25;
              prevVal = current;
            } else {
              current += val;
              prevVal = val;
            }
          }

          j += 1;
        }

        const finalVal = Math.round(total + current);
        if (finalVal > 0) {
          const prev = startIdx > 0 ? cleanWord(rawTokens[startIdx - 1]) : '';
          const next = j < rawTokens.length ? cleanWord(rawTokens[j]) : '';
          const hasCurrency = CURRENCY_WORDS.has(prev) || CURRENCY_WORDS.has(next);
          const hasIntent = INTENT_KEYWORDS.has(prev) || INTENT_KEYWORDS.has(next);

          let score = 1;
          if (hasCurrency) score += 4;
          if (hasIntent) score += 2;

          candidates.push({
            value: finalVal,
            startIdx,
            endIdx: j - 1,
            score,
            outOfRange: finalVal < 1 || finalVal > 100000
          });
        }
        i = j;
        continue;
      }

      i += 1;
    }

    if (candidates.length === 0) {
      return { amount: null, ambiguousAmount: null, outOfRangeAmount: null, consumedIndices: new Set(), tokens: rawTokens };
    }

    const valid = candidates.filter((c) => !c.outOfRange);
    if (valid.length === 0) {
      const bad = candidates[0];
      const consumed = new Set();
      for (let k = bad.startIdx; k <= bad.endIdx; k++) consumed.add(k);
      return {
        amount: null,
        ambiguousAmount: null,
        outOfRangeAmount: bad.value,
        consumedIndices: consumed,
        tokens: rawTokens
      };
    }

    if (valid.length === 1) {
      const c = valid[0];
      const consumed = new Set();
      for (let k = c.startIdx; k <= c.endIdx; k++) consumed.add(k);
      return { amount: c.value, ambiguousAmount: null, outOfRangeAmount: null, consumedIndices: consumed, tokens: rawTokens };
    }

    const byScore = [...valid].sort((a, b) => b.score - a.score);
    const best = byScore[0];
    const second = byScore[1];

    if (best.score >= 3 && second.score === 1 && second.value <= 20) {
      const consumed = new Set();
      for (let k = best.startIdx; k <= best.endIdx; k++) consumed.add(k);
      return { amount: best.value, ambiguousAmount: null, outOfRangeAmount: null, consumedIndices: consumed, tokens: rawTokens };
    }

    const distinctVals = [...new Set(valid.map((c) => c.value))];
    if (distinctVals.length >= 2) {
      const consumed = new Set();
      valid.forEach((c) => {
        for (let k = c.startIdx; k <= c.endIdx; k++) consumed.add(k);
      });
      return {
        amount: null,
        ambiguousAmount: distinctVals.slice(0, 2),
        outOfRangeAmount: null,
        consumedIndices: consumed,
        tokens: rawTokens
      };
    }

    const consumed = new Set();
    for (let k = best.startIdx; k <= best.endIdx; k++) consumed.add(k);
    return { amount: best.value, ambiguousAmount: null, outOfRangeAmount: null, consumedIndices: consumed, tokens: rawTokens };
  }

  /**
   * Detect intent across English, Hindi (Latin + Devanagari), and Tamil (Latin + Tamil script).
   */
  function detectIntent(text, amount, options) {
    const lower = text.toLowerCase().trim();
    const cleaned = lower.replace(/[.,!?।]/g, ' ').replace(/\s+/g, ' ').trim();
    const words = cleaned.split(' ').filter(Boolean);

    const YES_WORDS = new Set([
      'haan', 'ha', 'han', 'हाँ', 'हां', 'ठीक',
      'aama', 'aam', 'ama', 'ஆமா', 'ஆம்',
      'yes', 'yeah', 'yep', 'sari', 'சரி', 'ok', 'okay', 'correct', 'right', 'save', 'done'
    ]);
    const NO_WORDS = new Set([
      'nahi', 'nahin', 'na', 'नहीं',
      'illai', 'illa', 'இல்லை', 'இல்ல', 'வேண்டாம்', 'vendam',
      'no', 'nope', 'cancel', 'galat', 'wrong'
    ]);

    const hasYesPhrase = /^(ji\s+)?(haan|ha|han|aama|aam|ama|yes|yeah|yep|sari|ok|okay|theek|theek hai|thik hai|correct|save|हाँ|हां|ठीक|ஆமா|ஆம்|சரி)(\s+(bhai|ji|anna|save|karo|theek hai|correct))?$/.test(cleaned);
    const hasNoPhrase = /^(ji\s+)?(nahi|nahin|illai|illa|no|nope|cancel|galat|wrong|vendam|mat karo|नहीं|இல்லை|இல்ல|வேண்டாம்)(\s+(bhai|ji|anna|cancel))?$/.test(cleaned);

    if (hasYesPhrase || (options.expectingConfirmation && words.some((w) => YES_WORDS.has(w)) && !words.some((w) => NO_WORDS.has(w)))) {
      return 'confirm_yes';
    }
    if (hasNoPhrase || (options.expectingConfirmation && words.some((w) => NO_WORDS.has(w)))) {
      return 'confirm_no';
    }

    if (/(yaad\s*dila|yad\s*dila|याद\s*दिला|remind|reminder|whatsapp|nyabagam|நினைவூட்டு|நியாபகம்)/i.test(lower)) {
      return 'remind';
    }

    const hasSummaryPhrase =
      /(who\s+owes|kisko\s+kitna|kitna\s+ba?ki|ba?ki\s+hai|pending|summary|hisaab|hisab|yaar\s*yaar|yaar\s*(baaki|kadan)|evvalavu|evlo|किसको\s*कितना|कितना\s*बाकी|बाकी\s*है|யார்\s*யாருக்கு|எவ்வளவு\s*பாக்கி|யாருக்கு\s*பாக்கி)/i.test(lower) ||
      (!amount && /\b(baaki|baki|pending|owes|owe)\b/i.test(lower)) ||
      (!amount && /(பாக்கி|बाकी)/.test(lower));

    if (hasSummaryPhrase) {
      return 'summary';
    }

    if (/(diye|diya|de\s+diya|de\s+diye|दिए|दिये|दिया|जमा|jama|kuduthaanga|kuduthaan|kudutha|kudutthar|koduthaanga|koduthaan|kodutha|குடுத்தாங்க|குடுத்தார்|கொடுத்தார்|கொடுத்தாங்க|கொடுத்தான்|செலுத்தினார்|paid\s+back|paid|pay\b|payment|received|mila|wapas|vasool|settled)/i.test(lower)) {
      return 'record_payment';
    }

    if (/(udhaar|udhar|udhari|उधार|उधारी|क्रेडिट|kadan|கடன்|கடனா|ஒதார்|உதார்|credit|likh|likho|ezhuthu|எழுது|\badd\b|chadhana)/i.test(lower)) {
      return 'add_credit';
    }

    if (amount !== null && amount > 0 && words.length >= 2) {
      return 'add_credit';
    }

    return 'unknown';
  }

  function isVerbLikeWord(word) {
    if (!word) return false;
    const lower = word.toLowerCase();
    if (FILLER_AND_VERBS.has(lower)) return true;
    if (/[\u0B80-\u0BFF]/.test(word) && !ITEM_ALIASES[word] &&
        /(க்கேன்|றேன்|ரேன்|ட்டேன்|த்தேன்|னேன்|கிறேன்|கிறோம்|ட்டோம்|ார்கள்|ாங்க|ிறது|ுது)$/.test(word)) {
      return true;
    }
    return false;
  }

  /**
   * Extract short noun-only items (max 5 items, max 3 words each).
   * Drops full sentences and verbs cleanly.
   */
  function extractItems(rawTokens, consumedIndices, nameTokenIndices) {
    const cleanTokens = [];

    for (let i = 0; i < rawTokens.length; i++) {
      if (consumedIndices.has(i)) continue;
      if (nameTokenIndices.has(i)) continue;

      const raw = rawTokens[i].replace(/^[.,!?₹।]+|[.,!?₹।]+$/g, '');
      const lower = raw.toLowerCase();
      if (!raw) continue;

      if (QUANTITY_WORDS.has(lower)) continue;

      if (HONORIFICS.has(lower) || CURRENCY_WORDS.has(lower) || INTENT_KEYWORDS.has(lower) || isVerbLikeWord(raw)) {
        if ((lower === 'aur' || lower === 'and' || lower === 'और' || lower === 'மற்றும்') && cleanTokens.length > 0) {
          cleanTokens.push(',');
        }
        continue;
      }

      if (Object.prototype.hasOwnProperty.call(NUMBER_WORDS, lower) || /^\d+$/.test(lower)) {
        continue;
      }

      if (ITEM_ALIASES[lower]) {
        cleanTokens.push(ITEM_ALIASES[lower]);
        continue;
      }
      if (ITEM_ALIASES[raw]) {
        cleanTokens.push(ITEM_ALIASES[raw]);
        continue;
      }

      const translit = /[\u0900-\u097F\u0B80-\u0BFF]/.test(raw)
        ? transliterateToLatin(raw).toLowerCase()
        : lower;

      if (translit && !FILLER_AND_VERBS.has(translit) && !INTENT_KEYWORDS.has(translit)) {
        cleanTokens.push(translit);
      }
    }

    const joined = cleanTokens.join(' ').replace(/\s*,\s*/g, ',').replace(/^,|,$/g, '');
    if (!joined) return null;

    let chunks = joined.includes(',')
      ? joined.split(',').map((s) => s.trim()).filter(Boolean)
      : joined.split(/\s+/).filter(Boolean);

    chunks = chunks.filter((c) => c.split(/\s+/).length <= 3);
    if (chunks.length === 0) return null;
    if (chunks.length > 5) {
      const knownOnly = chunks.filter((c) => ITEM_ALIASES[c] || Object.values(ITEM_ALIASES).includes(c));
      if (knownOnly.length === 0) return null;
      chunks = knownOnly.slice(0, 5);
    }

    const unique = [...new Set(chunks)].slice(0, 5);
    return unique.join(', ');
  }

  /**
   * Extract customer name and items from tokens.
   */
  function extractCustomerAndItems(rawTokens, consumedIndices, intent, existingCustomers) {
    let candidateName = null;
    const nameTokenIndices = new Set();

    const isEligibleNameWord = (tok) => {
      const stripped = stripCaseSuffix(tok);
      const lower = stripped.toLowerCase();
      if (!stripped || /^\d+$/.test(lower)) return false;
      if (HONORIFICS.has(lower) || CURRENCY_WORDS.has(lower) || INTENT_KEYWORDS.has(lower) ||
          FILLER_AND_VERBS.has(lower) || ITEM_ALIASES[lower] || ITEM_ALIASES[stripped] ||
          Object.prototype.hasOwnProperty.call(NUMBER_WORDS, lower) || isVerbLikeWord(stripped)) {
        return false;
      }
      return true;
    };

    // 1. Attached Tamil/Latin dative suffix like "Murugan-ku" or "ரமேஷுக்கு"
    for (let i = 0; i < rawTokens.length; i++) {
      if (consumedIndices.has(i)) continue;
      const raw = rawTokens[i];
      const stripped = stripCaseSuffix(raw);
      if (stripped !== raw.replace(/['’`.,!?₹।]/g, '') && isEligibleNameWord(stripped)) {
        candidateName = stripped;
        nameTokenIndices.add(i);
        break;
      }
    }

    // 2. "<Name> [honorific] (ko|ku|ne|को|ने|க்கு|paid|diye|kuduthaanga)"
    if (!candidateName) {
      for (let i = 0; i < rawTokens.length; i++) {
        if (consumedIndices.has(i)) continue;
        const w = cleanWord(rawTokens[i]);
        if (
          (w === 'ko' || w === 'ku' || w === 'ne' || w === 'paid' || w === 'gave' ||
            w === 'diye' || w === 'diya' || w === 'kuduthaanga' || w === 'kuduthaan' ||
            w === 'kudutha' || w === 'koduthaanga' || w === 'को' || w === 'ने' || w === 'க்கு') &&
          i > 0
        ) {
          const slice = [];
          for (let k = i - 1; k >= 0; k--) {
            if (consumedIndices.has(k)) break;
            const tokClean = rawTokens[k].replace(/[.,!?₹।]/g, '');
            if (HONORIFICS.has(tokClean.toLowerCase())) {
              nameTokenIndices.add(k);
              continue;
            }
            if (!isEligibleNameWord(tokClean)) break;
            slice.unshift(tokClean);
            nameTokenIndices.add(k);
            if (slice.length >= 2) break;
          }
          if (slice.length > 0) {
            candidateName = slice.join(' ');
            break;
          }
        }

        // 3. "(for|from|to|remind) <Name>"
        if ((w === 'for' || w === 'from' || w === 'to' || w === 'remind') && i + 1 < rawTokens.length) {
          const slice = [];
          for (let k = i + 1; k < rawTokens.length; k++) {
            if (consumedIndices.has(k)) break;
            const tokClean = rawTokens[k].replace(/[.,!?₹।]/g, '');
            if (HONORIFICS.has(tokClean.toLowerCase())) {
              nameTokenIndices.add(k);
              continue;
            }
            if (!isEligibleNameWord(tokClean)) break;
            slice.push(tokClean);
            nameTokenIndices.add(k);
            if (slice.length >= 2) break;
          }
          if (slice.length > 0) {
            candidateName = slice.join(' ');
            break;
          }
        }
      }
    }

    // 4. Match against existing customers anywhere in the non-numeric tokens
    if (!candidateName && Array.isArray(existingCustomers) && existingCustomers.length > 0) {
      for (let i = 0; i < rawTokens.length; i++) {
        if (consumedIndices.has(i)) continue;
        const tokClean = rawTokens[i].replace(/[.,!?₹।]/g, '');
        if (!isEligibleNameWord(tokClean)) continue;
        const m = matchCustomer(tokClean, existingCustomers);
        if (m.match || m.ambiguous.length > 0) {
          candidateName = tokClean;
          nameTokenIndices.add(i);
          break;
        }
      }
    }

    // 5. Fallback: first eligible non-filler, non-item word (e.g. "ஸ்ரீராம் 100 ரூபாய் கடன்")
    if (!candidateName && (intent === 'add_credit' || intent === 'record_payment' || intent === 'remind')) {
      for (let i = 0; i < rawTokens.length; i++) {
        if (consumedIndices.has(i)) continue;
        const tokClean = rawTokens[i].replace(/[.,!?₹।]/g, '');
        if (isEligibleNameWord(tokClean)) {
          candidateName = tokClean;
          nameTokenIndices.add(i);
          break;
        }
      }
    }

    const matchRes = matchCustomer(candidateName || '', existingCustomers);
    const displayName = matchRes.match
      ? formatDisplayName(matchRes.match.name)
      : formatDisplayName(candidateName || '');
    const customerMatchKey = makeMatchKey(displayName || candidateName || '');

    const items = (intent === 'add_credit' || intent === 'unknown')
      ? extractItems(rawTokens, consumedIndices, nameTokenIndices)
      : null;

    return {
      customerName: displayName || null,
      customerMatchKey: customerMatchKey || null,
      matchedCustomer: matchRes.match,
      ambiguousCustomers: matchRes.ambiguous,
      items
    };
  }

  /**
   * Main parser entrypoint.
   */
  function parseUtterance(transcript, options) {
    const opts = options || {};
    const existingCustomers = Array.isArray(opts.customers) ? opts.customers : [];
    const raw = typeof transcript === 'string' ? transcript.trim() : '';

    if (!raw) {
      return {
        intent: 'unknown',
        customerName: null,
        customerMatchKey: null,
        matchedCustomer: null,
        ambiguousCustomers: [],
        amount: null,
        ambiguousAmount: null,
        outOfRangeAmount: null,
        items: null,
        rawText: ''
      };
    }

    const { amount, ambiguousAmount, outOfRangeAmount, consumedIndices, tokens } = extractAmounts(raw);
    const intent = detectIntent(raw, amount, opts);

    if (intent === 'confirm_yes' || intent === 'confirm_no' || intent === 'summary') {
      return {
        intent,
        customerName: null,
        customerMatchKey: null,
        matchedCustomer: null,
        ambiguousCustomers: [],
        amount: null,
        ambiguousAmount: null,
        outOfRangeAmount: null,
        items: null,
        rawText: raw
      };
    }

    const { customerName, customerMatchKey, matchedCustomer, ambiguousCustomers, items } =
      extractCustomerAndItems(tokens, consumedIndices, intent, existingCustomers);

    return {
      intent,
      customerName,
      customerMatchKey,
      matchedCustomer,
      ambiguousCustomers,
      amount,
      ambiguousAmount,
      outOfRangeAmount,
      items,
      rawText: raw
    };
  }

  return {
    parseUtterance,
    matchCustomer,
    normalizeName,
    makeMatchKey,
    transliterateToLatin,
    formatDisplayName,
    extractAmounts,
    normalizeDigits,
    ITEM_ALIASES
  };
});
