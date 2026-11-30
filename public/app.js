/**
 * Bol Khata — Voice-first frontend controller
 * Supports universal Indian-language cloud audio capture (MediaRecorder -> POST /api/voice)
 * with automatic silent fallback to Web Speech API + offline rule-based parser.
 */
(function () {
  'use strict';

  const STORAGE_KEY = 'bol_khata_ledger_v1';
  const REPLY_LANG_KEY = 'bol_khata_reply_lang_v1';
  const HOWTO_KEY = 'bol_khata_howto_dismissed_v1';

  const Parser = window.BolKhataParser;

  // DOM references
  const micBtn = document.getElementById('micBtn');
  const micLabel = document.getElementById('micLabel');
  const voiceStateBadge = document.getElementById('voiceStateBadge');
  const llmStatusEl = document.getElementById('llmStatus');
  const volumeMeterWrap = document.getElementById('volumeMeterWrap');
  const volumeMeterBar = document.getElementById('volumeMeterBar');
  const replyLangSelect = document.getElementById('replyLangSelect');

  const transcriptText = document.getElementById('transcriptText');
  const understoodRow = document.getElementById('understoodRow');
  const understoodText = document.getElementById('understoodText');
  const replyText = document.getElementById('replyText');
  const voiceNote = document.getElementById('voiceNote');

  const confirmCard = document.getElementById('confirmCard');
  const confirmNameDisplay = document.getElementById('confirmNameDisplay');
  const editConfirmNameBtn = document.getElementById('editConfirmNameBtn');
  const inlineNameEditor = document.getElementById('inlineNameEditor');
  const inlineNameInput = document.getElementById('inlineNameInput');
  const saveInlineNameBtn = document.getElementById('saveInlineNameBtn');
  const confirmAmountDisplay = document.getElementById('confirmAmountDisplay');
  const editConfirmAmountBtn = document.getElementById('editConfirmAmountBtn');
  const confirmItemsWrap = document.getElementById('confirmItemsWrap');
  const confirmItemsDisplay = document.getElementById('confirmItemsDisplay');
  const numPad = document.getElementById('numPad');
  const numPadScreen = document.getElementById('numPadScreen');
  const numPadDoneBtn = document.getElementById('numPadDoneBtn');
  const btnConfirmYes = document.getElementById('btnConfirmYes');
  const btnConfirmNo = document.getElementById('btnConfirmNo');

  const retryActions = document.getElementById('retryActions');
  const tryAgainBtn = document.getElementById('tryAgainBtn');
  const choiceActions = document.getElementById('choiceActions');
  const remindAction = document.getElementById('remindAction');
  const waLink = document.getElementById('waLink');

  const typeForm = document.getElementById('typeForm');
  const typeInput = document.getElementById('typeInput');
  const exampleChipsEl = document.getElementById('exampleChips');

  const todayCreditTotalEl = document.getElementById('todayCreditTotal');
  const totalPendingEl = document.getElementById('totalPending');
  const todayReceivedTotalEl = document.getElementById('todayReceivedTotal');
  const customerListEl = document.getElementById('customerList');
  const lastEntriesListEl = document.getElementById('lastEntriesList');
  const searchWrap = document.getElementById('searchWrap');
  const customerSearchInput = document.getElementById('customerSearchInput');
  const filterAllBtn = document.getElementById('filterAll');
  const filterPendingBtn = document.getElementById('filterPending');
  const resetDemoBtn = document.getElementById('resetDemoBtn');
  const browserBanner = document.getElementById('browserBanner');
  const howToUseCard = document.getElementById('howToUseCard');
  const dismissHowToBtn = document.getElementById('dismissHowToBtn');
  const undoToast = document.getElementById('undoToast');
  const undoToastMsg = document.getElementById('undoToastMsg');
  const undoToastBtn = document.getElementById('undoToastBtn');

  // Capabilities
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  const webSpeechSupported = Boolean(SpeechRecognition);
  const mediaRecorderSupported = Boolean(
    navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder
  );
  const ttsSupported = 'speechSynthesis' in window;

  // Single-script reply templates for 10 Indian languages (+ fallback to English)
  const replies = {
    en: {
      locale: 'en-IN',
      micTap: 'Tap to speak',
      didNotCatch: "Sorry, I didn't catch that. Please say it again.",
      cancelled: 'Okay, please tell me again.',
      noPending: 'Good news! Nobody owes you any money right now.',
      askAmount: 'How much is the amount?',
      askCustomer: 'Which customer is this for?',
      badRange: (n) => `Amount ${n} looks unusual. Please enter a valid amount between 1 and 1,00,000.`,
      micPermission: 'Microphone permission is blocked. Allow Microphone access in your browser settings, or type below.',
      confirmCredit: (name, amount, items) => `${name}, ${amount} rupees${items ? `, ${items}` : ''}. Correct?`,
      confirmPayment: (name, amount) => `${name} paid ${amount} rupees. Correct?`,
      savedCredit: (name, balance) => `Saved. ${name}'s total pending is now ${balance} rupees.`,
      savedPayment: (name, amount, left) =>
        left === 0
          ? `${name} paid ${amount} rupees. All settled.`
          : `${name} paid ${amount} rupees. ${left} rupees still left.`,
      summary: (total, listText) => `Total ${total} rupees pending: ${listText}.`,
      remindReady: (name, amount) => `Ready to remind ${name} for ${amount} rupees. Tap the WhatsApp button below.`,
      noCustomerBalance: (name) => `${name} has no pending balance.`,
      customerNotFound: (name) => `I could not find ${name} in your customer list.`,
      askAmountChoice: (a, b) => `Did you say ${a} or ${b}?`,
      askCustomerChoice: (names) => `Did you mean ${names}?`,
      demoRestored: 'Demo data restored. Tap the mic when ready.'
    },
    hi: {
      locale: 'hi-IN',
      micTap: 'बोलिए',
      didNotCatch: 'माफ़ कीजिए, समझ नहीं आया। कृपया फिर से बोलिए।',
      cancelled: 'ठीक है, फिर से बोलिए।',
      noPending: 'बहुत बढ़िया! अभी किसी का कोई उधार बाकी नहीं है।',
      askAmount: 'कितने रुपये लिखने हैं?',
      askCustomer: 'किस ग्राहक का नाम लिखना है?',
      badRange: (n) => `राशि ${n} सही नहीं लग रही। कृपया 1 से 1,00,000 के बीच बताएं।`,
      micPermission: 'माइक की अनुमति बंद है। ब्राउज़र सेटिंग्स में माइक्रोफ़ोन की अनुमति दें या नीचे टाइप करें।',
      confirmCredit: (name, amount, items) => `${name}, ${amount} रुपये${items ? `, ${items}` : ''}। सही है?`,
      confirmPayment: (name, amount) => `${name} ने ${amount} रुपये दिए। सही है?`,
      savedCredit: (name, balance) => `लिखा गया। ${name} का कुल बाकी ${balance} रुपये है।`,
      savedPayment: (name, amount, left) =>
        left === 0
          ? `${name} ने ${amount} रुपये दिए। पूरा हिसाब चुकता हो गया।`
          : `${name} ने ${amount} रुपये दिए। अभी ${left} रुपये बाकी हैं।`,
      summary: (total, listText) => `कुल ${total} रुपये बाकी हैं: ${listText}।`,
      remindReady: (name, amount) => `${name} को ${amount} रुपये याद दिलाने के लिए नीचे व्हाट्सऐप बटन दबाएं।`,
      noCustomerBalance: (name) => `${name} का कोई उधार बाकी नहीं है।`,
      customerNotFound: (name) => `${name} अभी आपकी सूची में नहीं मिले।`,
      askAmountChoice: (a, b) => `क्या आपने ${a} या ${b} कहा?`,
      askCustomerChoice: (names) => `क्या आपका मतलब ${names} है?`,
      demoRestored: 'डेमो डेटा वापस आ गया है।'
    },
    ta: {
      locale: 'ta-IN',
      micTap: 'பேசுங்கள்',
      didNotCatch: 'மன்னிக்கவும், புரியவில்லை. மீண்டும் சொல்லுங்கள்.',
      cancelled: 'சரி, மீண்டும் சொல்லுங்கள்.',
      noPending: 'நல்ல செய்தி! இப்போது யாருக்கும் கடன் பாக்கி இல்லை.',
      askAmount: 'எவ்வளவு ரூபாய்?',
      askCustomer: 'எந்த வாடிக்கையாளர் பெயர்?',
      badRange: (n) => `${n} சரியான தொகை அல்ல. 1 முதல் 1,00,000 வரை சொல்லுங்கள்.`,
      micPermission: 'மைக் அனுமதி இல்லை. உலாவி அமைப்புகளில் மைக்ரோஃபோனை அனுமதியுங்கள் அல்லது கீழே டைப் செய்யுங்கள்.',
      confirmCredit: (name, amount, items) => `${name}, ${amount} ரூபாய்${items ? `, ${items}` : ''}. சரியா?`,
      confirmPayment: (name, amount) => `${name} ${amount} ரூபாய் கொடுத்தார். சரியா?`,
      savedCredit: (name, balance) => `சேமிக்கப்பட்டது. ${name} மொத்த பாக்கி ${balance} ரூபாய்.`,
      savedPayment: (name, amount, left) =>
        left === 0
          ? `${name} ${amount} ரூபாய் கொடுத்தார். கணக்கு முடிந்தது.`
          : `${name} ${amount} ரூபாய் கொடுத்தார். இன்னும் ${left} ரூபாய் பாக்கி.`,
      summary: (total, listText) => `மொத்தம் ${total} ரூபாய் பாக்கி: ${listText}.`,
      remindReady: (name, amount) => `${name}-க்கு ${amount} ரூபாய் நினைவூட்ட கீழே உள்ள வாட்ஸ்அப் பொத்தானை அழுத்தவும்.`,
      noCustomerBalance: (name) => `${name}-க்கு கடன் பாக்கி இல்லை.`,
      customerNotFound: (name) => `${name} பட்டியலில் இல்லை.`,
      askAmountChoice: (a, b) => `${a} அல்லது ${b} எது சரியானது?`,
      askCustomerChoice: (names) => `${names} - இவர்களில் யார்?`,
      demoRestored: 'மாதிரி தரவு மீட்டமைக்கப்பட்டது.'
    },
    te: {
      locale: 'te-IN',
      micTap: 'మాట్లాడండి',
      didNotCatch: 'క్షమించండి, నాకు అర్థం కాలేదు. దయచేసి మళ్ళీ చెప్పండి.',
      cancelled: 'సరే, మళ్ళీ చెప్పండి.',
      noPending: 'మంచి వార్త! ప్రస్తుతం ఎవరికీ బాకీ లేదు.',
      askAmount: 'ఎంత రూపాయలు?',
      askCustomer: 'ఏ కస్టమర్ పేరు రాయాలి?',
      badRange: (n) => `${n} సరైన మొత్తం కాదు. 1 నుండి 1,00,000 మధ్య చెప్పండి.`,
      micPermission: 'మైక్ అనుమతి లేదు. బ్రౌజర్ సెట్టింగ్స్‌లో మైక్రోఫోన్ అనుమతించండి లేదా క్రింద టైప్ చేయండి.',
      confirmCredit: (name, amount, items) => `${name}, ${amount} రూపాయలు${items ? `, ${items}` : ''}. సరైనదేనా?`,
      confirmPayment: (name, amount) => `${name} ${amount} రూపాయలు ఇచ్చారు. సరైనదేనా?`,
      savedCredit: (name, balance) => `సేవ్ అయింది. ${name} మొత్తం బాకీ ${balance} రూపాయలు.`,
      savedPayment: (name, amount, left) =>
        left === 0
          ? `${name} ${amount} రూపాయలు ఇచ్చారు. ఖాతా పూర్తయింది.`
          : `${name} ${amount} రూపాయలు ఇచ్చారు. ఇంకా ${left} రూపాయలు బాకీ ఉంది.`,
      summary: (total, listText) => `మొత్తం ${total} రూపాయలు బాకీ: ${listText}.`,
      remindReady: (name, amount) => `${name} కు ${amount} రూపాయలు గుర్తు చేయడానికి క్రింది వాట్సాప్ బటన్ నొక్కండి.`,
      noCustomerBalance: (name) => `${name} కు బాకీ లేదు.`,
      customerNotFound: (name) => `${name} మీ జాబితాలో లేరు.`,
      askAmountChoice: (a, b) => `మీరు ${a} లేదా ${b} అన్నారా?`,
      askCustomerChoice: (names) => `మీరు ${names} గురించి చెప్పారా?`,
      demoRestored: 'డెమో డేటా పునరుద్ధరించబడింది.'
    },
    kn: {
      locale: 'kn-IN',
      micTap: 'ಮಾತನಾಡಿ',
      didNotCatch: 'ಕ್ಷಮಿಸಿ, ಅರ್ಥವಾಗಲಿಲ್ಲ. ದಯವಿಟ್ಟು ಮತ್ತೆ ಹೇಳಿ.',
      cancelled: 'ಸರಿ, ಮತ್ತೆ ಹೇಳಿ.',
      noPending: 'ಒಳ್ಳೆಯ ಸುದ್ದಿ! ಸದ್ಯಕ್ಕೆ ಯಾರೂ ಬಾಕಿ ಉಳಿಸಿಕೊಂಡಿಲ್ಲ.',
      askAmount: 'ಎಷ್ಟು ರೂಪಾಯಿ?',
      askCustomer: 'ಯಾವ ಗ್ರಾಹಕರ ಹೆಸರು?',
      badRange: (n) => `${n} ಸರಿಯಾದ ಮೊತ್ತವಲ್ಲ. 1 ರಿಂದ 1,00,000 ಒಳಗೆ ಹೇಳಿ.`,
      micPermission: 'ಮೈಕ್ ಅನುಮತಿ ಇಲ್ಲ. ಬ್ರೌಸರ್ ಸೆಟ್ಟಿಂಗ್‌ಗಳಲ್ಲಿ ಮೈಕ್ರೋಫೋನ್ ಅನುಮತಿಸಿ ಅಥವಾ ಕೆಳಗೆ ಟೈಪ್ ಮಾಡಿ.',
      confirmCredit: (name, amount, items) => `${name}, ${amount} ರೂಪಾಯಿ${items ? `, ${items}` : ''}. ಸರಿಯೇ?`,
      confirmPayment: (name, amount) => `${name} ${amount} ರೂಪಾಯಿ ಕೊಟ್ಟರು. ಸರಿಯೇ?`,
      savedCredit: (name, balance) => `ಉಳಿಸಲಾಗಿದೆ. ${name} ಒಟ್ಟು ಬಾಕಿ ${balance} ರೂಪಾಯಿ.`,
      savedPayment: (name, amount, left) =>
        left === 0
          ? `${name} ${amount} ರೂಪಾಯಿ ಕೊಟ್ಟರು. ಪೂರ್ತಿ ಮುಗಿಯಿತು.`
          : `${name} ${amount} ರೂಪಾಯಿ ಕೊಟ್ಟರು. ಇನ್ನೂ ${left} ರೂಪಾಯಿ ಬಾಕಿ ಇದೆ.`,
      summary: (total, listText) => `ಒಟ್ಟು ${total} ರೂಪಾಯಿ ಬಾಕಿ: ${listText}.`,
      remindReady: (name, amount) => `${name} ಗೆ ${amount} ರೂಪಾಯಿ ನೆನಪಿಸಲು ಕೆಳಗಿನ ವಾಟ್ಸಾಪ್ ಬಟನ್ ಒತ್ತಿ.`,
      noCustomerBalance: (name) => `${name} ಅವರಿಗೆ ಬಾಕಿ ಇಲ್ಲ.`,
      customerNotFound: (name) => `${name} ಪಟ್ಟಿಯಲ್ಲಿ ಸಿಗಲಿಲ್ಲ.`,
      askAmountChoice: (a, b) => `ನೀವು ${a} ಅಥವಾ ${b} ಹೇಳಿದಿರಾ?`,
      askCustomerChoice: (names) => `ನೀವು ${names} ಅವರ ಬಗ್ಗೆ ಹೇಳಿದಿರಾ?`,
      demoRestored: 'ಡೆಮೋ ಡೇಟಾ ಮರುಸ್ಥಾಪಿಸಲಾಗಿದೆ.'
    },
    ml: {
      locale: 'ml-IN',
      micTap: 'സംസാരിക്കൂ',
      didNotCatch: 'ക്ഷമിക്കണം, മനസ്സിലായില്ല. ദയവായി വീണ്ടും പറയൂ.',
      cancelled: 'ശരി, വീണ്ടും പറയൂ.',
      noPending: 'നല്ല വാർത്ത! ഇപ്പോൾ ആർക്കും കടം ബാക്കിയില്ല.',
      askAmount: 'എത്ര രൂപയാണ്?',
      askCustomer: 'ഏത് ഉപഭോക്താവാണ്?',
      badRange: (n) => `${n} ശരിയായ തുകയല്ല. 1 മുതൽ 1,00,000 വരെ പറയൂ.`,
      micPermission: 'മൈക്ക് അനുമതിയില്ല. ബ്രൗസർ സെറ്റിംഗ്സിൽ മൈക്രോഫോൺ അനുവദിക്കുക അല്ലെങ്കിൽ താഴെ ടൈപ്പ് ചെയ്യുക.',
      confirmCredit: (name, amount, items) => `${name}, ${amount} രൂപ${items ? `, ${items}` : ''}. ശരിയാണോ?`,
      confirmPayment: (name, amount) => `${name} ${amount} രൂപ തന്നു. ശരിയാണോ?`,
      savedCredit: (name, balance) => `സേവ് ചെയ്തു. ${name} ആകെ ബാക്കി ${balance} രൂപ.`,
      savedPayment: (name, amount, left) =>
        left === 0
          ? `${name} ${amount} രൂപ തന്നു. കണക്ക് തീർന്നു.`
          : `${name} ${amount} രൂപ തന്നു. ഇനി ${left} രൂപ ബാക്കി.`,
      summary: (total, listText) => `ആകെ ${total} രൂപ ബാക്കി: ${listText}.`,
      remindReady: (name, amount) => `${name}-നെ ${amount} രൂപ ഓർമ്മിപ്പിക്കാൻ താഴെയുള്ള വാട്സ്ആപ്പ് ബട്ടൺ അമർത്തൂ.`,
      noCustomerBalance: (name) => `${name}-ന് ബാക്കിയില്ല.`,
      customerNotFound: (name) => `${name} പട്ടികയിൽ ഇല്ല.`,
      askAmountChoice: (a, b) => `നിങ്ങൾ ${a} അതോ ${b} എന്നാണോ പറഞ്ഞത്?`,
      askCustomerChoice: (names) => `${names} എന്നിവരിൽ ആരാണ്?`,
      demoRestored: 'ഡെമോ ഡാറ്റ പുനഃസ്ഥാപിച്ചു.'
    },
    bn: {
      locale: 'bn-IN',
      micTap: 'বলুন',
      didNotCatch: 'দুঃখিত, বুঝতে পারিনি। অনুগ্রহ করে আবার বলুন।',
      cancelled: 'ঠিক আছে, আবার বলুন।',
      noPending: 'দারুণ! এখন কারও কাছে কোনো টাকা বাকি নেই।',
      askAmount: 'কত টাকা লিখব?',
      askCustomer: 'কোন গ্রাহকের নাম?',
      badRange: (n) => `${n} সঠিক পরিমাণ নয়। ১ থেকে ১,০০,০০০ এর মধ্যে বলুন।`,
      micPermission: 'মাইকের অনুমতি নেই। ব্রাউজারে মাইক্রোফোনের অনুমতি দিন অথবা নিচে টাইপ করুন।',
      confirmCredit: (name, amount, items) => `${name}, ${amount} টাকা${items ? `, ${items}` : ''}। ঠিক আছে?`,
      confirmPayment: (name, amount) => `${name} ${amount} টাকা দিয়েছেন। ঠিক আছে?`,
      savedCredit: (name, balance) => `সেভ হয়েছে। ${name}-এর মোট বাকি ${balance} টাকা।`,
      savedPayment: (name, amount, left) =>
        left === 0
          ? `${name} ${amount} টাকা দিয়েছেন। সব হিসাব পরিশোধ হয়েছে।`
          : `${name} ${amount} টাকা দিয়েছেন। এখনও ${left} টাকা বাকি।`,
      summary: (total, listText) => `মোট ${total} টাকা বাকি: ${listText}।`,
      remindReady: (name, amount) => `${name}-কে ${amount} টাকার কথা মনে করাতে নিচের হোয়াটসঅ্যাপ বোতামে চাপ দিন।`,
      noCustomerBalance: (name) => `${name}-এর কোনো বাকি নেই।`,
      customerNotFound: (name) => `${name}-কে তালিকায় পাওয়া যায়নি।`,
      askAmountChoice: (a, b) => `আপনি কি ${a} না ${b} বললেন?`,
      askCustomerChoice: (names) => `আপনি কি ${names}-এর কথা বলছেন?`,
      demoRestored: 'ডেমো ডেটা ফিরিয়ে আনা হয়েছে।'
    },
    mr: {
      locale: 'mr-IN',
      micTap: 'बोला',
      didNotCatch: 'माफ करा, समजले नाही. कृपया पुन्हा बोला.',
      cancelled: 'ठीक आहे, पुन्हा बोला.',
      noPending: 'छान! सध्या कोणाचेही पैसे बाकी नाहीत.',
      askAmount: 'किती रुपये लिहायचे?',
      askCustomer: 'कोणत्या ग्राहकाचे नाव?',
      badRange: (n) => `${n} ही रक्कम योग्य वाटत नाही. कृपया 1 ते 1,00,000 दरम्यान सांगा.`,
      micPermission: 'माइकची परवानगी नाही. ब्राउझर सेटिंग्जमध्ये मायक्रोफोन सुरू करा किंवा खाली टाइप करा.',
      confirmCredit: (name, amount, items) => `${name}, ${amount} रुपये${items ? `, ${items}` : ''}. बरोबर आहे का?`,
      confirmPayment: (name, amount) => `${name} ने ${amount} रुपये दिले. बरोबर आहे का?`,
      savedCredit: (name, balance) => `जतन केले. ${name} चे एकूण बाकी ${balance} रुपये आहे.`,
      savedPayment: (name, amount, left) =>
        left === 0
          ? `${name} ने ${amount} रुपये दिले. सर्व हिशोब पूर्ण झाला.`
          : `${name} ने ${amount} रुपये दिले. अजून ${left} रुपये बाकी आहेत.`,
      summary: (total, listText) => `एकूण ${total} रुपये बाकी आहेत: ${listText}.`,
      remindReady: (name, amount) => `${name} ला ${amount} रुपये आठवण करून देण्यासाठी खालील व्हॉट्सअॅप बटण दाबा.`,
      noCustomerBalance: (name) => `${name} चे कोणतेही पैसे बाकी नाहीत.`,
      customerNotFound: (name) => `${name} यादीत सापडले नाहीत.`,
      askAmountChoice: (a, b) => `तुम्ही ${a} की ${b} म्हणालात?`,
      askCustomerChoice: (names) => `तुम्हाला ${names} म्हणायचे आहे का?`,
      demoRestored: 'डेमो डेटा पुन्हा आणला आहे.'
    },
    gu: {
      locale: 'gu-IN',
      micTap: 'બોલો',
      didNotCatch: 'માફ કરશો, સમજાયું નહીં. કૃપા કરીને ફરી બોલો.',
      cancelled: 'બરાબર, ફરીથી બોલો.',
      noPending: 'સરસ! અત્યારે કોઈનું ઉધાર બાકી નથી.',
      askAmount: 'કેટલા રૂપિયા લખવાના છે?',
      askCustomer: 'કયા ગ્રાહકનું નામ?',
      badRange: (n) => `${n} યોગ્ય રકમ નથી. કૃપા કરીને 1 થી 1,00,000 વચ્ચે જણાવો.`,
      micPermission: 'માઇકની પરવાનગી નથી. બ્રાઉઝર સેટિંગ્સમાં માઇક્રોફોન ચાલુ કરો અથવા નીચે ટાઇપ કરો.',
      confirmCredit: (name, amount, items) => `${name}, ${amount} રૂપિયા${items ? `, ${items}` : ''}. બરાબર છે?`,
      confirmPayment: (name, amount) => `${name} એ ${amount} રૂપિયા આપ્યા. બરાબર છે?`,
      savedCredit: (name, balance) => `સેવ થયું. ${name} ના કુલ બાકી ${balance} રૂપિયા છે.`,
      savedPayment: (name, amount, left) =>
        left === 0
          ? `${name} એ ${amount} રૂપિયા આપ્યા. બધો હિસાબ પૂરો થયો.`
          : `${name} એ ${amount} રૂપિયા આપ્યા. હજી ${left} રૂપિયા બાકી છે.`,
      summary: (total, listText) => `કુલ ${total} રૂપિયા બાકી છે: ${listText}.`,
      remindReady: (name, amount) => `${name} ને ${amount} રૂપિયા યાદ અપાવવા નીચેનું વોટ્સએપ બટન દબાવો.`,
      noCustomerBalance: (name) => `${name} નું કોઈ બાકી નથી.`,
      customerNotFound: (name) => `${name} યાદીમાં મળ્યા નથી.`,
      askAmountChoice: (a, b) => `તમે ${a} કે ${b} કહ્યું?`,
      askCustomerChoice: (names) => `શું તમારો અર્થ ${names} છે?`,
      demoRestored: 'ડેમો ડેટા ફરીથી આવી ગયો છે.'
    },
    pa: {
      locale: 'pa-IN',
      micTap: 'ਬੋਲੋ',
      didNotCatch: 'ਮਾਫ਼ ਕਰਨਾ, ਸਮਝ ਨਹੀਂ ਆਇਆ। ਕਿਰਪਾ ਕਰਕੇ ਦੁਬਾਰਾ ਬੋਲੋ।',
      cancelled: 'ਠੀਕ ਹੈ, ਦੁਬਾਰਾ ਬੋਲੋ।',
      noPending: 'ਵਧੀਆ! ਇਸ ਵੇਲੇ ਕਿਸੇ ਦਾ ਕੋਈ ਉਧਾਰ ਬਾਕੀ ਨਹੀਂ ਹੈ।',
      askAmount: 'ਕਿੰਨੇ ਰੁਪਏ ਲਿਖਣੇ ਹਨ?',
      askCustomer: 'ਕਿਸ ਗਾਹਕ ਦਾ ਨਾਮ?',
      badRange: (n) => `${n} ਰਕਮ ਠੀਕ ਨਹੀਂ ਲੱਗ ਰਹੀ। 1 ਤੋਂ 1,00,000 ਦੇ ਵਿਚਕਾਰ ਦੱਸੋ।`,
      micPermission: 'ਮਾਈਕ ਦੀ ਇਜਾਜ਼ਤ ਨਹੀਂ ਹੈ। ਬ੍ਰਾਊਜ਼ਰ ਸੈਟਿੰਗਾਂ ਵਿੱਚ ਮਾਈਕ੍ਰੋਫ਼ੋਨ ਚਾਲੂ ਕਰੋ ਜਾਂ ਹੇਠਾਂ ਟਾਈਪ ਕਰੋ।',
      confirmCredit: (name, amount, items) => `${name}, ${amount} ਰੁਪਏ${items ? `, ${items}` : ''}। ਸਹੀ ਹੈ?`,
      confirmPayment: (name, amount) => `${name} ਨੇ ${amount} ਰੁਪਏ ਦਿੱਤੇ। ਸਹੀ ਹੈ?`,
      savedCredit: (name, balance) => `ਸੇਵ ਹੋ ਗਿਆ। ${name} ਦਾ ਕੁੱਲ ਬਾਕੀ ${balance} ਰੁਪਏ ਹੈ।`,
      savedPayment: (name, amount, left) =>
        left === 0
          ? `${name} ਨੇ ${amount} ਰੁਪਏ ਦਿੱਤੇ। ਸਾਰਾ ਹਿਸਾਬ ਪੂਰਾ ਹੋ ਗਿਆ।`
          : `${name} ਨੇ ${amount} ਰੁਪਏ ਦਿੱਤੇ। ਅਜੇ ${left} ਰੁਪਏ ਬਾਕੀ ਹਨ।`,
      summary: (total, listText) => `ਕੁੱਲ ${total} ਰੁਪਏ ਬਾਕੀ ਹਨ: ${listText}।`,
      remindReady: (name, amount) => `${name} ਨੂੰ ${amount} ਰੁਪਏ ਯਾਦ ਦਿਵਾਉਣ ਲਈ ਹੇਠਾਂ ਵਾਲਾ ਵਟਸਐਪ ਬਟਨ ਦਬਾਓ।`,
      noCustomerBalance: (name) => `${name} ਦਾ ਕੋਈ ਬਾਕੀ ਨਹੀਂ ਹੈ।`,
      customerNotFound: (name) => `${name} ਸੂਚੀ ਵਿੱਚ ਨਹੀਂ ਮਿਲਿਆ।`,
      askAmountChoice: (a, b) => `ਕੀ ਤੁਸੀਂ ${a} ਜਾਂ ${b} ਕਿਹਾ?`,
      askCustomerChoice: (names) => `ਕੀ ਤੁਹਾਡਾ ਮਤਲਬ ${names} ਹੈ?`,
      demoRestored: 'ਡੈਮੋ ਡਾਟਾ ਵਾਪਸ ਆ ਗਿਆ ਹੈ।'
    }
  };

  // App state
  let replyLangPref = localStorage.getItem(REPLY_LANG_KEY) || 'auto';
  let lastDetectedLang = 'en';
  let voiceCloudEnabled = false;
  let apiReachable = true;

  let filterPendingOnly = false;
  let searchQuery = '';
  let isListening = false;
  let pendingConfirm = null; // { intent, customerName, amount, items, lang, rawText }
  let clarification = null;  // { type, options, draft }
  let clarificationRetryPending = false;
  let numPadBuffer = '';
  let undoSnapshot = null;
  let undoTimer = null;
  let editingCustomerId = null;

  // Active recording / speech handles
  let activeStopper = null;
  let recognition = null;
  let silenceTimer = null;
  let confirmListenTimer = null;

  function resolveReplyLang(detectedLang) {
    if (replyLangPref && replyLangPref !== 'auto' && replies[replyLangPref]) {
      return replyLangPref;
    }
    if (detectedLang && replies[detectedLang]) {
      return detectedLang;
    }
    if (lastDetectedLang && replies[lastDetectedLang]) {
      return lastDetectedLang;
    }
    return 'en';
  }

  function detectScriptLanguage(text) {
    if (!text) return 'en';
    if (/[\u0B80-\u0BFF]/.test(text)) return 'ta';
    if (/[\u0C00-\u0C7F]/.test(text)) return 'te';
    if (/[\u0C80-\u0CFF]/.test(text)) return 'kn';
    if (/[\u0D00-\u0D7F]/.test(text)) return 'ml';
    if (/[\u0980-\u09FF]/.test(text)) return 'bn';
    if (/[\u0A80-\u0AFF]/.test(text)) return 'gu';
    if (/[\u0A00-\u0A7F]/.test(text)) return 'pa';
    if (/[\u0900-\u097F]/.test(text)) return 'hi';
    return 'en';
  }

  function R(detectedLang) {
    return replies[resolveReplyLang(detectedLang)] || replies.en;
  }

  function todayDateKey() {
    return new Date().toISOString().slice(0, 10);
  }

  function createDemoData() {
    const today = todayDateKey();
    const now = Date.now();
    return {
      customers: [
        { id: 'c1', name: 'Ramesh', matchKey: Parser.makeMatchKey('Ramesh'), balance: 250, lastItems: 'bread, biscuit', updatedAt: now - 3600000 },
        { id: 'c2', name: 'Murugan', matchKey: Parser.makeMatchKey('Murugan'), balance: 420, lastItems: 'tea, vada, milk', updatedAt: now - 7200000 },
        { id: 'c3', name: 'Lakshmi', matchKey: Parser.makeMatchKey('Lakshmi'), balance: 180, lastItems: 'rice, dal', updatedAt: now - 10800000 },
        { id: 'c4', name: 'Abdul', matchKey: Parser.makeMatchKey('Abdul'), balance: 0, lastItems: 'paid in full', updatedAt: now - 14400000 },
        { id: 'c5', name: 'Suresh', matchKey: Parser.makeMatchKey('Suresh'), balance: 150, lastItems: 'biscuit, oil', updatedAt: now - 18000000 }
      ],
      transactions: [
        { id: 't1', date: today, type: 'credit', customerName: 'Ramesh', amount: 250, items: 'bread, biscuit' },
        { id: 't2', date: today, type: 'credit', customerName: 'Murugan', amount: 420, items: 'tea, vada, milk' },
        { id: 't3', date: today, type: 'payment', customerName: 'Abdul', amount: 200, items: '' }
      ]
    };
  }

  function migrateLedgerNames(data) {
    let changed = false;
    const mergedMap = new Map();
    const renameMap = new Map();

    for (const c of data.customers) {
      const latinName = Parser.formatDisplayName(c.name) || c.name;
      const key = Parser.makeMatchKey(latinName);
      if (latinName !== c.name || c.matchKey !== key) changed = true;
      renameMap.set(c.name, latinName);

      if (mergedMap.has(key)) {
        const existing = mergedMap.get(key);
        existing.balance = (existing.balance || 0) + (c.balance || 0);
        existing.updatedAt = Math.max(existing.updatedAt || 0, c.updatedAt || 0);
        if (c.lastItems && !existing.lastItems) existing.lastItems = c.lastItems;
        changed = true;
      } else {
        mergedMap.set(key, { ...c, name: latinName, matchKey: key });
      }
    }

    if (changed) {
      data.customers = Array.from(mergedMap.values());
      data.transactions = data.transactions.map((tx) => ({
        ...tx,
        customerName: renameMap.get(tx.customerName) || Parser.formatDisplayName(tx.customerName) || tx.customerName
      }));
    }
    return { data, changed };
  }

  function loadLedger() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        const demo = createDemoData();
        saveLedger(demo);
        return demo;
      }
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed.customers) || !Array.isArray(parsed.transactions)) {
        throw new Error('Invalid ledger shape');
      }
      const migrated = migrateLedgerNames(parsed);
      if (migrated.changed) saveLedger(migrated.data);
      return migrated.data;
    } catch (_err) {
      const demo = createDemoData();
      saveLedger(demo);
      return demo;
    }
  }

  function saveLedger(data) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  }

  let ledger = loadLedger();

  function formatRupees(n) {
    return '₹' + Number(n || 0).toLocaleString('en-IN');
  }

  function buildWhatsAppUrl(customerName, amount) {
    const msg = `Namaste ${customerName} ji, polite reminder from our shop: ₹${amount} is pending in your khata. Thank you!`;
    return `https://wa.me/?text=${encodeURIComponent(msg)}`;
  }

  function setVoiceState(state) {
    const dict = R();
    voiceStateBadge.className = 'state-badge';
    if (state === 'listening') {
      voiceStateBadge.classList.add('state-listening');
      voiceStateBadge.textContent = 'Listening';
      micBtn.classList.add('listening');
      micBtn.setAttribute('aria-pressed', 'true');
      micLabel.textContent = 'Listening...';
      volumeMeterWrap.classList.remove('hidden');
    } else if (state === 'understanding') {
      voiceStateBadge.classList.add('state-thinking');
      voiceStateBadge.textContent = 'Understanding';
      micBtn.classList.remove('listening');
      micBtn.setAttribute('aria-pressed', 'false');
      micLabel.textContent = dict.micTap;
      volumeMeterWrap.classList.add('hidden');
      volumeMeterBar.style.width = '0%';
    } else if (state === 'speaking') {
      voiceStateBadge.classList.add('state-speaking');
      voiceStateBadge.textContent = 'Speaking';
      micBtn.classList.remove('listening');
      micBtn.setAttribute('aria-pressed', 'false');
      micLabel.textContent = dict.micTap;
      volumeMeterWrap.classList.add('hidden');
      volumeMeterBar.style.width = '0%';
    } else {
      voiceStateBadge.classList.add('state-ready');
      voiceStateBadge.textContent = 'Ready';
      micBtn.classList.remove('listening');
      micBtn.setAttribute('aria-pressed', 'false');
      micLabel.textContent = dict.micTap;
      volumeMeterWrap.classList.add('hidden');
      volumeMeterBar.style.width = '0%';
    }
  }

  function renderExamples() {
    const samples = [
      'Ramesh ko 250 ka udhaar, bread aur biscuit',
      'ஸ்ரீராம் 100 ரூபாய் கடன்',
      'Ramesh paid 100',
      'Who owes me money?'
    ];
    exampleChipsEl.innerHTML = '';
    samples.slice(0, 3).forEach((phrase) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'sample-chip';
      btn.textContent = phrase;
      btn.addEventListener('click', () => {
        pendingConfirm = null;
        clarification = null;
        handleTextCommand(phrase, []);
      });
      exampleChipsEl.appendChild(btn);
    });
  }

  function render() {
    const today = todayDateKey();
    const todayCredit = ledger.transactions
      .filter((tx) => tx.date === today && tx.type === 'credit')
      .reduce((sum, tx) => sum + tx.amount, 0);

    const todayReceived = ledger.transactions
      .filter((tx) => tx.date === today && tx.type === 'payment')
      .reduce((sum, tx) => sum + tx.amount, 0);

    const totalPending = ledger.customers.reduce((sum, c) => sum + (c.balance || 0), 0);

    todayCreditTotalEl.textContent = formatRupees(todayCredit);
    totalPendingEl.textContent = formatRupees(totalPending);
    todayReceivedTotalEl.textContent = formatRupees(todayReceived);

    if (ledger.customers.length > 8) {
      searchWrap.classList.remove('hidden');
    } else {
      searchWrap.classList.add('hidden');
      searchQuery = '';
      customerSearchInput.value = '';
    }

    const sorted = [...ledger.customers].sort((a, b) => {
      if ((b.balance || 0) !== (a.balance || 0)) {
        return (b.balance || 0) - (a.balance || 0);
      }
      return (b.updatedAt || 0) - (a.updatedAt || 0);
    });

    let visible = filterPendingOnly ? sorted.filter((c) => c.balance > 0) : sorted;
    if (searchQuery.trim()) {
      const q = Parser.normalizeName(searchQuery) || searchQuery.toLowerCase().trim();
      visible = visible.filter((c) => c.name.toLowerCase().includes(q) || (c.matchKey || '').includes(q));
    }

    customerListEl.innerHTML = '';

    if (visible.length === 0) {
      const li = document.createElement('li');
      li.className = 'empty-state';
      li.textContent = filterPendingOnly ? 'No pending balances.' : 'No matching customers.';
      customerListEl.appendChild(li);
    } else {
      for (const c of visible) {
        const isPending = c.balance > 0;
        const li = document.createElement('li');
        li.className = `customer-card ${isPending ? 'is-pending' : 'is-settled'}`;

        const top = document.createElement('div');
        top.className = 'customer-top';

        const nameEl = document.createElement('span');
        nameEl.className = 'customer-name';
        nameEl.textContent = c.name;

        const badge = document.createElement('span');
        badge.className = `balance-badge ${isPending ? 'pending' : 'received'}`;
        badge.textContent = isPending ? `${formatRupees(c.balance)} due` : 'Received ✓';

        top.appendChild(nameEl);
        top.appendChild(badge);
        li.appendChild(top);

        const meta = document.createElement('div');
        meta.className = 'customer-meta';

        const itemsEl = document.createElement('span');
        itemsEl.textContent = c.lastItems ? `Last: ${c.lastItems}` : (isPending ? 'Pending balance' : 'All settled');
        meta.appendChild(itemsEl);

        const actions = document.createElement('div');
        actions.className = 'customer-actions';

        if (isPending) {
          const waBtn = document.createElement('a');
          waBtn.className = 'mini-btn wa-mini-btn';
          waBtn.href = buildWhatsAppUrl(c.name, c.balance);
          waBtn.target = '_blank';
          waBtn.rel = 'noopener noreferrer';
          waBtn.textContent = 'Remind';
          actions.appendChild(waBtn);
        }

        const editBtn = document.createElement('button');
        editBtn.type = 'button';
        editBtn.className = 'mini-btn';
        editBtn.textContent = editingCustomerId === c.id ? 'Close' : 'Edit';
        editBtn.addEventListener('click', () => {
          editingCustomerId = editingCustomerId === c.id ? null : c.id;
          render();
        });
        actions.appendChild(editBtn);

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'mini-btn del-mini-btn';
        delBtn.textContent = 'Delete';
        delBtn.addEventListener('click', () => deleteCustomer(c.id));
        actions.appendChild(delBtn);

        meta.appendChild(actions);
        li.appendChild(meta);

        if (editingCustomerId === c.id) {
          const editRow = document.createElement('div');
          editRow.className = 'customer-edit-row';

          const nameIn = document.createElement('input');
          nameIn.type = 'text';
          nameIn.className = 'customer-edit-input';
          nameIn.value = c.name;
          nameIn.setAttribute('aria-label', 'Edit customer name');

          const balIn = document.createElement('input');
          balIn.type = 'number';
          balIn.min = '0';
          balIn.max = '100000';
          balIn.className = 'customer-edit-input';
          balIn.value = String(c.balance || 0);
          balIn.setAttribute('aria-label', 'Edit customer balance');

          const saveBtn = document.createElement('button');
          saveBtn.type = 'button';
          saveBtn.className = 'mini-save-btn';
          saveBtn.textContent = 'Save';
          saveBtn.addEventListener('click', () => {
            const newName = Parser.formatDisplayName(nameIn.value) || nameIn.value.trim();
            const newBal = Math.max(0, Math.min(100000, Math.round(Number(balIn.value) || 0)));
            if (newName) {
              c.name = newName;
              c.matchKey = Parser.makeMatchKey(newName);
            }
            c.balance = newBal;
            c.updatedAt = Date.now();
            editingCustomerId = null;
            saveLedger(ledger);
            render();
          });

          editRow.appendChild(nameIn);
          editRow.appendChild(balIn);
          editRow.appendChild(saveBtn);
          li.appendChild(editRow);
        }

        customerListEl.appendChild(li);
      }
    }

    renderLastEntries();
  }

  function renderLastEntries() {
    lastEntriesListEl.innerHTML = '';
    const recent = [...ledger.transactions].slice(-6).reverse();

    if (recent.length === 0) {
      const li = document.createElement('li');
      li.className = 'empty-state';
      li.textContent = 'No entries yet.';
      lastEntriesListEl.appendChild(li);
      return;
    }

    for (const tx of recent) {
      const li = document.createElement('li');
      li.className = 'entry-row';

      const info = document.createElement('div');
      info.className = 'entry-info';

      const title = document.createElement('span');
      title.className = tx.type === 'credit' ? 'entry-type-credit' : 'entry-type-payment';
      title.textContent = tx.type === 'credit'
        ? `+ ${formatRupees(tx.amount)} credit — ${tx.customerName}`
        : `✓ ${formatRupees(tx.amount)} paid — ${tx.customerName}`;

      const sub = document.createElement('span');
      sub.textContent = tx.items ? `${tx.date} • ${tx.items}` : tx.date;

      info.appendChild(title);
      info.appendChild(sub);

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'mini-btn del-mini-btn';
      delBtn.textContent = 'Delete';
      delBtn.addEventListener('click', () => deleteTransaction(tx.id));

      li.appendChild(info);
      li.appendChild(delBtn);
      lastEntriesListEl.appendChild(li);
    }
  }

  function deleteCustomer(customerId) {
    const idx = ledger.customers.findIndex((c) => c.id === customerId);
    if (idx === -1) return;
    const prevSnapshot = JSON.parse(JSON.stringify(ledger));
    const removed = ledger.customers[idx];
    ledger.customers.splice(idx, 1);
    saveLedger(ledger);
    render();
    showUndoToast(`Deleted ${removed.name}`, prevSnapshot);
  }

  function deleteTransaction(txId) {
    const idx = ledger.transactions.findIndex((t) => t.id === txId);
    if (idx === -1) return;
    const prevSnapshot = JSON.parse(JSON.stringify(ledger));
    const tx = ledger.transactions[idx];
    ledger.transactions.splice(idx, 1);

    const cust = ledger.customers.find(
      (c) => Parser.makeMatchKey(c.name) === Parser.makeMatchKey(tx.customerName)
    );
    if (cust) {
      if (tx.type === 'credit') {
        cust.balance = Math.max(0, (cust.balance || 0) - tx.amount);
      } else {
        cust.balance = (cust.balance || 0) + tx.amount;
      }
      cust.updatedAt = Date.now();
    }

    saveLedger(ledger);
    render();
    showUndoToast(`Removed ₹${tx.amount} entry for ${tx.customerName}`, prevSnapshot);
  }

  function showUndoToast(message, snapshot) {
    undoSnapshot = snapshot;
    undoToastMsg.textContent = message;
    undoToast.classList.remove('hidden');
    if (undoTimer) clearTimeout(undoTimer);
    undoTimer = setTimeout(() => {
      undoToast.classList.add('hidden');
      undoSnapshot = null;
    }, 8000);
  }

  undoToastBtn.addEventListener('click', () => {
    if (!undoSnapshot) return;
    ledger = undoSnapshot;
    undoSnapshot = null;
    if (undoTimer) clearTimeout(undoTimer);
    undoToast.classList.add('hidden');
    saveLedger(ledger);
    render();
  });

  // --- TTS Voice Picker & Speaking ---

  let availableVoices = [];
  function refreshVoices() {
    if (!ttsSupported) return;
    availableVoices = window.speechSynthesis.getVoices() || [];
  }
  if (ttsSupported) {
    refreshVoices();
    if (window.speechSynthesis.onvoiceschanged !== undefined) {
      window.speechSynthesis.onvoiceschanged = refreshVoices;
    }
  }

  function findVoiceForLocale(locale) {
    if (!availableVoices.length) refreshVoices();
    const exact = availableVoices.find((v) => v.lang.toLowerCase() === locale.toLowerCase());
    if (exact) return exact;
    const prefix = locale.split('-')[0].toLowerCase();
    return availableVoices.find((v) => v.lang.toLowerCase().startsWith(prefix)) || null;
  }

  function speakReply(text, options) {
    const opts = options || {};
    const autoListenOpts = opts.autoListenOpts || null;
    const langKey = resolveReplyLang(opts.langKey);
    const dict = replies[langKey] || replies.en;

    replyText.textContent = text;
    voiceNote.classList.add('hidden');
    voiceNote.textContent = '';

    const startAfter = () => {
      setVoiceState('ready');
      if (autoListenOpts) {
        startListening(autoListenOpts);
      }
    };

    if (!ttsSupported) {
      startAfter();
      return;
    }

    const matchingVoice = findVoiceForLocale(dict.locale);

    // If no voice exists for this language, display text only (never speak in wrong accent)
    if (!matchingVoice && langKey !== 'en') {
      voiceNote.textContent = `Voice pack not installed for this language (${dict.locale}) — showing text only.`;
      voiceNote.classList.remove('hidden');
      startAfter();
      return;
    }

    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = dict.locale;
      utter.rate = 0.96;
      if (matchingVoice) utter.voice = matchingVoice;

      setVoiceState('speaking');

      let done = false;
      let safetyTimer = null;
      const finish = () => {
        if (done) return;
        done = true;
        if (safetyTimer) clearTimeout(safetyTimer);
        startAfter();
      };

      utter.onend = finish;
      utter.onerror = finish;

      const safetyMs = Math.min(Math.max(text.length * 140, 4000), 12000);
      safetyTimer = setTimeout(() => {
        if (!window.speechSynthesis.speaking) {
          finish();
        } else {
          setTimeout(finish, 2000);
        }
      }, safetyMs);

      window.speechSynthesis.speak(utter);
    } catch (_err) {
      startAfter();
    }
  }

  function hideDialogueControls() {
    confirmCard.classList.add('hidden');
    inlineNameEditor.classList.add('hidden');
    numPad.classList.add('hidden');
    retryActions.classList.add('hidden');
    choiceActions.classList.add('hidden');
    choiceActions.innerHTML = '';
    remindAction.classList.add('hidden');
  }

  function showUnderstood(summary) {
    if (!summary) {
      understoodRow.classList.add('hidden');
      understoodText.textContent = '';
      return;
    }
    understoodText.textContent = summary;
    understoodRow.classList.remove('hidden');
  }

  function formatUnderstoodSummary(parsed) {
    if (!parsed) return '';
    if (parsed.intent === 'add_credit' && parsed.customerName && parsed.amount) {
      const items = parsed.items ? ` (${parsed.items})` : '';
      return `Add ₹${parsed.amount} credit for ${parsed.customerName}${items}`;
    }
    if (parsed.intent === 'record_payment' && parsed.customerName && parsed.amount) {
      return `Record ₹${parsed.amount} payment from ${parsed.customerName}`;
    }
    if (parsed.intent === 'summary') return 'Show pending summary';
    if (parsed.intent === 'remind' && parsed.customerName) return `Send reminder to ${parsed.customerName}`;
    return '';
  }

  function stopListeningNow() {
    if (silenceTimer) { clearTimeout(silenceTimer); silenceTimer = null; }
    if (confirmListenTimer) { clearTimeout(confirmListenTimer); confirmListenTimer = null; }
    if (activeStopper) {
      const fn = activeStopper;
      activeStopper = null;
      fn();
    }
    if (recognition) {
      try { recognition.stop(); } catch (_e) { /* ignore */ }
    }
  }

  // --- Audio Capture Entry (Cloud MediaRecorder -> /api/voice, silent fallback to Web Speech) ---

  function startListening(opts) {
    const listenOpts = opts || {};

    if (isListening) {
      stopListeningNow();
      return;
    }

    if (ttsSupported) window.speechSynthesis.cancel();

    // Use MediaRecorder + /api/voice when cloud voice is active and browser supports it
    if (voiceCloudEnabled && mediaRecorderSupported) {
      startCloudMediaRecorder(listenOpts);
      return;
    }

    // Fallback: Web Speech API + rule-based parser
    if (webSpeechSupported) {
      startWebSpeechFallback(listenOpts);
      return;
    }

    replyText.textContent = 'Voice recording is not supported in this browser. Please type below.';
  }

  async function startCloudMediaRecorder(listenOpts) {
    let stream = null;
    let audioCtx = null;
    let meterRaf = null;
    let maxCapTimer = null;
    let noSpeechTimer = null;
    let mediaRecorder = null;
    let stopped = false;

    const cleanupAudio = () => {
      if (meterRaf) { cancelAnimationFrame(meterRaf); meterRaf = null; }
      if (maxCapTimer) { clearTimeout(maxCapTimer); maxCapTimer = null; }
      if (noSpeechTimer) { clearTimeout(noSpeechTimer); noSpeechTimer = null; }
      if (stream) {
        stream.getTracks().forEach((t) => t.stop());
        stream = null;
      }
      if (audioCtx) {
        try { audioCtx.close(); } catch (_e) { /* ignore */ }
        audioCtx = null;
      }
    };

    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true
        }
      });

      const preferredTypes = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'];
      const chosenMime = preferredTypes.find((t) => window.MediaRecorder.isTypeSupported(t)) || '';

      mediaRecorder = chosenMime
        ? new MediaRecorder(stream, { mimeType: chosenMime })
        : new MediaRecorder(stream);

      const chunks = [];
      let hasSpoken = false;
      let silenceStartedAt = null;

      // AudioContext analyser for live volume meter + 1.5s silence auto-stop
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        audioCtx = new AudioCtx();
        const source = audioCtx.createMediaStreamSource(stream);
        const analyser = audioCtx.createAnalyser();
        analyser.fftSize = 512;
        source.connect(analyser);
        const dataArr = new Uint8Array(analyser.fftSize);

        const monitorVolume = () => {
          if (stopped) return;
          analyser.getByteTimeDomainData(dataArr);
          let sumSq = 0;
          for (let i = 0; i < dataArr.length; i++) {
            const norm = (dataArr[i] - 128) / 128;
            sumSq += norm * norm;
          }
          const rms = Math.sqrt(sumSq / dataArr.length);
          const pct = Math.min(100, Math.round(rms * 420));
          volumeMeterBar.style.width = `${pct}%`;

          const now = Date.now();
          if (rms > 0.025) {
            hasSpoken = true;
            silenceStartedAt = null;
            if (noSpeechTimer) { clearTimeout(noSpeechTimer); noSpeechTimer = null; }
          } else if (hasSpoken) {
            if (!silenceStartedAt) {
              silenceStartedAt = now;
            } else if (now - silenceStartedAt >= 1500) {
              stopRecorder();
              return;
            }
          }

          meterRaf = requestAnimationFrame(monitorVolume);
        };
        meterRaf = requestAnimationFrame(monitorVolume);
      }

      const stopRecorder = () => {
        if (stopped) return;
        stopped = true;
        isListening = false;
        activeStopper = null;
        if (mediaRecorder && mediaRecorder.state === 'recording') {
          try { mediaRecorder.stop(); } catch (_e) { /* ignore */ }
        }
      };

      activeStopper = stopRecorder;

      mediaRecorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunks.push(e.data);
      };

      mediaRecorder.onstop = async () => {
        isListening = false;
        activeStopper = null;
        const mime = mediaRecorder.mimeType || 'audio/webm';
        cleanupAudio();

        if (!chunks.length || (!hasSpoken && !listenOpts.isConfirmation && chunks.reduce((s, b) => s + b.size, 0) < 1200)) {
          if (!pendingConfirm) showNoCatchWithRetry();
          else setVoiceState('ready');
          return;
        }

        const blob = new Blob(chunks, { type: mime });
        await submitCloudAudio(blob, mime, listenOpts);
      };

      isListening = true;
      setVoiceState('listening');
      transcriptText.classList.remove('muted');
      transcriptText.textContent = 'Listening...';
      mediaRecorder.start(250);

      // 15 second hard cap
      maxCapTimer = setTimeout(stopRecorder, 15000);

      // Initial silence cap (6s for confirmation yes/no, 8s otherwise if no speech at all)
      const waitMs = listenOpts.maxListenMs || 8000;
      noSpeechTimer = setTimeout(() => {
        if (!hasSpoken) stopRecorder();
      }, waitMs);
    } catch (err) {
      cleanupAudio();
      isListening = false;
      activeStopper = null;
      setVoiceState('ready');

      if (err && (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError')) {
        hideDialogueControls();
        speakReply(R().micPermission);
      } else if (webSpeechSupported) {
        // Silent fallback to Web Speech API
        startWebSpeechFallback(listenOpts);
      } else {
        showNoCatchWithRetry();
      }
    }
  }

  function blobToBase64(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        const res = typeof reader.result === 'string' ? reader.result : '';
        const comma = res.indexOf(',');
        resolve(comma >= 0 ? res.slice(comma + 1) : res);
      };
      reader.onerror = () => reject(new Error('FileReader failed'));
      reader.readAsDataURL(blob);
    });
  }

  async function submitCloudAudio(blob, mimeType, listenOpts) {
    setVoiceState('understanding');
    try {
      const audioBase64 = await blobToBase64(blob);
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 9500);

      const res = await fetch('/api/voice', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          audioBase64,
          mimeType,
          customers: ledger.customers.map((c) => c.name)
        })
      });
      clearTimeout(timer);

      if (!res.ok) {
        throw new Error('Voice endpoint error');
      }

      const data = await res.json();
      if (data.error === 'key not set') {
        voiceCloudEnabled = false;
        updateStatusBadge();
        // Fall back silently to Web Speech
        if (webSpeechSupported) {
          startWebSpeechFallback(listenOpts);
          return;
        }
        showNoCatchWithRetry();
        return;
      }

      if (data.error || !data.ok || !data.result) {
        // Cloud unavailable -> silent fallback
        if (webSpeechSupported) {
          speakReply(R().didNotCatch, { autoListenOpts: { maxListenMs: 6000 } });
        } else {
          showNoCatchWithRetry();
        }
        return;
      }

      await handleCloudVoiceResult(data.result);
    } catch (_err) {
      setVoiceState('ready');
      showNoCatchWithRetry();
    }
  }

  async function handleCloudVoiceResult(result) {
    const langKey = result.language && result.language !== 'mixed' ? result.language : detectScriptLanguage(result.transcript);
    lastDetectedLang = replies[langKey] ? langKey : 'en';

    if (result.transcript) {
      transcriptText.classList.remove('muted');
      transcriptText.textContent = result.transcript;
    }

    // Confirmation yes/no via short cloud recording
    if (pendingConfirm) {
      if (result.intent === 'confirm_yes') {
        clarificationRetryPending = false;
        commitConfirmedEntry();
        return;
      }
      if (result.intent === 'confirm_no') {
        const lk = resolveReplyLang(lastDetectedLang);
        pendingConfirm = null;
        clarificationRetryPending = false;
        hideDialogueControls();
        showUnderstood('');
        speakReply(replies[lk].cancelled, { langKey: lk });
        return;
      }
      // Check rule-based confirmation rescue on transcript if confidence was low
      if (result.transcript) {
        const rescueConfirm = Parser.parseUtterance(result.transcript, {
          customers: ledger.customers,
          expectingConfirmation: true
        });
        if (rescueConfirm.intent === 'confirm_yes') {
          commitConfirmedEntry();
          return;
        }
        if (rescueConfirm.intent === 'confirm_no') {
          const lk = resolveReplyLang(lastDetectedLang);
          pendingConfirm = null;
          hideDialogueControls();
          showUnderstood('');
          speakReply(replies[lk].cancelled, { langKey: lk });
          return;
        }
      }
    }

    // If cloud returned confidence >= 0.6 and no clarification needed, use it directly
    if (result.confidence >= 0.6 && !result.clarification_needed && result.intent !== 'unknown') {
      clarificationRetryPending = false;
      const itemsStr = Array.isArray(result.items) && result.items.length
        ? result.items.join(', ')
        : null;

      const matchRes = result.customer_name_latin
        ? Parser.matchCustomer(result.customer_name_latin, ledger.customers)
        : { match: null, ambiguous: [] };

      const normalizedDraft = {
        intent: result.intent,
        customerName: matchRes.match
          ? matchRes.match.name
          : (result.customer_name_latin ? Parser.formatDisplayName(result.customer_name_latin) : null),
        matchedCustomer: matchRes.match,
        ambiguousCustomers: matchRes.ambiguous,
        amount: result.amount,
        ambiguousAmount: null,
        outOfRangeAmount: null,
        items: itemsStr,
        rawText: result.transcript,
        langKey: lastDetectedLang
      };

      await dispatchParsedAction(normalizedDraft, result.transcript);
      return;
    }

    // If clarification_needed is set, ask the question and listen again once
    if (result.clarification_needed) {
      setVoiceState('ready');
      showUnderstood('');
      const shouldListenAgain = !clarificationRetryPending;
      clarificationRetryPending = true;
      retryActions.classList.remove('hidden');
      speakReply(result.clarification_needed, {
        langKey: lastDetectedLang,
        autoListenOpts: shouldListenAgain ? { maxListenMs: 7000 } : null
      });
      return;
    }

    // Confidence < 0.6 or unknown -> silently try rule-based parser on transcript first
    if (result.transcript) {
      const ruleRescue = Parser.parseUtterance(result.transcript, {
        customers: ledger.customers,
        expectingConfirmation: Boolean(pendingConfirm)
      });
      if (ruleRescue.intent !== 'unknown' && (ruleRescue.amount || ruleRescue.intent === 'summary' || ruleRescue.intent === 'remind')) {
        ruleRescue.langKey = lastDetectedLang;
        await dispatchParsedAction(ruleRescue, result.transcript);
        return;
      }
    }

    // Otherwise ask to repeat and listen once
    setVoiceState('ready');
    showUnderstood('');
    retryActions.classList.remove('hidden');
    const shouldListenAgain = !clarificationRetryPending;
    clarificationRetryPending = true;
    speakReply(R(lastDetectedLang).didNotCatch, {
      langKey: lastDetectedLang,
      autoListenOpts: shouldListenAgain ? { maxListenMs: 7000 } : null
    });
  }

  // --- Web Speech Fallback (when key not set or MediaRecorder unavailable) ---

  function startWebSpeechFallback(listenOpts) {
    try {
      recognition = new SpeechRecognition();
      const chosenLocale = (replyLangPref && replyLangPref !== 'auto' && replies[replyLangPref])
        ? replies[replyLangPref].locale
        : 'en-IN';
      recognition.lang = chosenLocale;
      recognition.interimResults = true;
      recognition.maxAlternatives = 5;
      recognition.continuous = false;

      let finalAlternatives = [];
      let latestInterim = '';
      let hasHeardSpeech = false;
      let hadError = false;

      const resetSilenceTimer = () => {
        if (!hasHeardSpeech) return;
        if (silenceTimer) clearTimeout(silenceTimer);
        silenceTimer = setTimeout(() => {
          stopListeningNow();
        }, 1600);
      };

      recognition.onstart = () => {
        isListening = true;
        setVoiceState('listening');
        transcriptText.classList.remove('muted');
        transcriptText.textContent = 'Listening...';

        if (listenOpts.maxListenMs) {
          confirmListenTimer = setTimeout(() => {
            if (!hasHeardSpeech) stopListeningNow();
          }, listenOpts.maxListenMs);
        }
      };

      recognition.onresult = (event) => {
        hasHeardSpeech = true;
        if (confirmListenTimer) { clearTimeout(confirmListenTimer); confirmListenTimer = null; }

        let interim = '';
        const finalParts = [];
        let lastFinalAlts = [];

        for (let i = 0; i < event.results.length; i++) {
          const res = event.results[i];
          if (res.isFinal) {
            finalParts.push(res[0].transcript.trim());
            lastFinalAlts = Array.from(res).map((alt) => alt.transcript.trim()).filter(Boolean);
          } else {
            interim += res[0].transcript + ' ';
          }
        }

        if (finalParts.length > 0) {
          if (silenceTimer) { clearTimeout(silenceTimer); silenceTimer = null; }
          finalAlternatives = finalParts.length === 1 ? lastFinalAlts : [finalParts.join(' ').trim()];
        } else {
          resetSilenceTimer();
        }

        latestInterim = interim.trim();
        const live = (finalAlternatives[0] || latestInterim).trim();
        if (live) {
          transcriptText.classList.remove('muted');
          transcriptText.textContent = live;
        }
      };

      recognition.onnomatch = () => {
        hadError = true;
        showNoCatchWithRetry();
      };

      recognition.onerror = (event) => {
        hadError = true;
        isListening = false;
        if (silenceTimer) clearTimeout(silenceTimer);
        if (confirmListenTimer) clearTimeout(confirmListenTimer);
        setVoiceState('ready');

        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          hideDialogueControls();
          speakReply(R().micPermission);
        } else if (event.error !== 'aborted') {
          showNoCatchWithRetry();
        }
      };

      recognition.onend = () => {
        isListening = false;
        if (silenceTimer) clearTimeout(silenceTimer);
        if (confirmListenTimer) clearTimeout(confirmListenTimer);
        setVoiceState('ready');
        if (hadError) return;

        const candidates = finalAlternatives.length > 0
          ? finalAlternatives
          : (latestInterim ? [latestInterim] : []);

        if (candidates.length > 0) {
          handleTextCommand(candidates[0], candidates);
        } else if (!pendingConfirm) {
          showNoCatchWithRetry();
        }
      };

      recognition.start();
    } catch (_err) {
      isListening = false;
      setVoiceState('ready');
      showNoCatchWithRetry();
    }
  }

  function showNoCatchWithRetry() {
    hideDialogueControls();
    showUnderstood('');
    retryActions.classList.remove('hidden');
    speakReply(R().didNotCatch);
  }

  function pickBestAlternativeParse(alternatives) {
    const list = (alternatives && alternatives.length) ? alternatives : [];
    const options = {
      customers: ledger.customers,
      expectingConfirmation: Boolean(pendingConfirm)
    };

    let topParsed = null;
    for (let idx = 0; idx < list.length; idx++) {
      const altText = list[idx];
      const parsed = Parser.parseUtterance(altText, options);
      if (idx === 0) topParsed = parsed;

      const isActionable =
        parsed.intent === 'confirm_yes' ||
        parsed.intent === 'confirm_no' ||
        parsed.intent === 'summary' ||
        (parsed.intent === 'remind' && parsed.customerName) ||
        ((parsed.intent === 'add_credit' || parsed.intent === 'record_payment') &&
          parsed.customerName && parsed.amount && parsed.amount > 0);

      if (isActionable) return { parsed, matchedText: altText };
    }
    return { parsed: topParsed, matchedText: list[0] || '' };
  }

  async function handleTextCommand(rawText, alternatives) {
    const text = (rawText || '').trim();
    if (!text) {
      showNoCatchWithRetry();
      return;
    }

    lastDetectedLang = detectScriptLanguage(text);
    transcriptText.classList.remove('muted');
    transcriptText.textContent = text;

    if (pendingConfirm) {
      const check = Parser.parseUtterance(text, {
        customers: ledger.customers,
        expectingConfirmation: true
      });
      const lk = resolveReplyLang(pendingConfirm.langKey || lastDetectedLang);
      if (check.intent === 'confirm_yes') {
        commitConfirmedEntry();
        return;
      }
      if (check.intent === 'confirm_no') {
        pendingConfirm = null;
        hideDialogueControls();
        showUnderstood('');
        speakReply(replies[lk].cancelled, { langKey: lk });
        return;
      }
      pendingConfirm = null;
      hideDialogueControls();
    }

    if (clarification) {
      resolveClarification(text);
      return;
    }

    hideDialogueControls();
    setVoiceState('understanding');

    const { parsed, matchedText } = pickBestAlternativeParse(
      alternatives && alternatives.length ? alternatives : [text]
    );
    transcriptText.textContent = matchedText || text;
    parsed.langKey = detectScriptLanguage(matchedText || text);

    await dispatchParsedAction(parsed, matchedText || text);
  }

  async function dispatchParsedAction(parsed, displayHeard) {
    if (parsed.intent === 'summary') {
      handleSummary(parsed.langKey || lastDetectedLang);
      return;
    }

    if (parsed.intent === 'remind') {
      handleRemind(parsed.customerName, parsed.langKey || lastDetectedLang);
      return;
    }

    if (parsed.intent === 'add_credit' || parsed.intent === 'record_payment') {
      proceedWithParsedDraft(parsed);
      return;
    }

    setVoiceState('ready');
    showUnderstood('');
    retryActions.classList.remove('hidden');
    speakReply(R(parsed.langKey || detectScriptLanguage(displayHeard)).didNotCatch, {
      langKey: parsed.langKey
    });
  }

  // --- Confirmation Card, Clarification & Committing ---

  function showConfirmationCard(draft) {
    pendingConfirm = draft;
    clarification = null;
    hideDialogueControls();

    confirmNameDisplay.textContent = draft.customerName;
    confirmAmountDisplay.textContent = formatRupees(draft.amount);

    if (draft.intent === 'add_credit' && draft.items) {
      confirmItemsDisplay.textContent = draft.items;
      confirmItemsWrap.classList.remove('hidden');
    } else {
      confirmItemsDisplay.textContent = '';
      confirmItemsWrap.classList.add('hidden');
    }

    confirmCard.classList.remove('hidden');
    showUnderstood(formatUnderstoodSummary(draft));

    const lk = resolveReplyLang(draft.langKey);
    const dict = replies[lk];
    const prompt = draft.intent === 'record_payment'
      ? dict.confirmPayment(draft.customerName, draft.amount)
      : dict.confirmCredit(draft.customerName, draft.amount, draft.items);

    speakReply(prompt, {
      langKey: lk,
      autoListenOpts: { isConfirmation: true, maxListenMs: 6000 }
    });
  }

  function commitConfirmedEntry() {
    if (!pendingConfirm) return;
    const entry = pendingConfirm;
    pendingConfirm = null;
    hideDialogueControls();

    const prevSnapshot = JSON.parse(JSON.stringify(ledger));
    const lk = resolveReplyLang(entry.langKey);
    const dict = replies[lk];

    if (entry.intent === 'record_payment') {
      const matchRes = Parser.matchCustomer(entry.customerName, ledger.customers);
      const customer = matchRes.match;

      if (!customer) {
        speakReply(dict.customerNotFound(entry.customerName), { langKey: lk });
        return;
      }

      const paid = Math.min(entry.amount, customer.balance || entry.amount);
      customer.balance = Math.max(0, (customer.balance || 0) - entry.amount);
      customer.lastItems = `paid ₹${entry.amount}`;
      customer.updatedAt = Date.now();

      ledger.transactions.push({
        id: 't_' + Date.now(),
        date: todayDateKey(),
        type: 'payment',
        customerName: customer.name,
        amount: paid,
        items: ''
      });

      saveLedger(ledger);
      render();
      showUndoToast(`Saved payment ₹${paid} from ${customer.name}`, prevSnapshot);
      speakReply(dict.savedPayment(customer.name, entry.amount, customer.balance), { langKey: lk });
      return;
    }

    const displayName = Parser.formatDisplayName(entry.customerName) || entry.customerName;
    const matchKey = Parser.makeMatchKey(displayName);
    const existing = ledger.customers.find((c) => Parser.makeMatchKey(c.name) === matchKey);
    const now = Date.now();
    let newBalance = entry.amount;

    if (existing) {
      existing.balance = (existing.balance || 0) + entry.amount;
      if (entry.items) existing.lastItems = entry.items;
      existing.updatedAt = now;
      newBalance = existing.balance;
    } else {
      ledger.customers.push({
        id: 'c_' + now,
        name: displayName,
        matchKey,
        balance: entry.amount,
        lastItems: entry.items || 'credit',
        updatedAt: now
      });
    }

    const finalName = existing ? existing.name : displayName;
    ledger.transactions.push({
      id: 't_' + now,
      date: todayDateKey(),
      type: 'credit',
      customerName: finalName,
      amount: entry.amount,
      items: entry.items || ''
    });

    saveLedger(ledger);
    render();
    showUndoToast(`Saved ₹${entry.amount} credit for ${finalName}`, prevSnapshot);
    speakReply(dict.savedCredit(finalName, newBalance), { langKey: lk });
  }

  function handleSummary(langKey) {
    filterPendingOnly = true;
    filterAllBtn.classList.remove('active');
    filterPendingBtn.classList.add('active');
    render();

    const lk = resolveReplyLang(langKey);
    const dict = replies[lk];

    const pending = ledger.customers
      .filter((c) => c.balance > 0)
      .sort((a, b) => b.balance - a.balance);

    if (pending.length === 0) {
      speakReply(dict.noPending, { langKey: lk });
      return;
    }

    const total = pending.reduce((sum, c) => sum + c.balance, 0);
    const listText = pending.map((c) => `${c.name} ${c.balance}`).join(', ');
    showUnderstood('Show pending summary');
    speakReply(dict.summary(total, listText), { langKey: lk });
  }

  function handleRemind(customerName, langKey) {
    const lk = resolveReplyLang(langKey);
    const dict = replies[lk];

    if (!customerName) {
      clarification = { type: 'missing_customer', draft: { intent: 'remind', langKey: lk } };
      speakReply(dict.askCustomer, { langKey: lk, autoListenOpts: { maxListenMs: 6000 } });
      return;
    }

    const matchRes = Parser.matchCustomer(customerName, ledger.customers);
    if (matchRes.ambiguous.length > 1) {
      askCustomerChoice(matchRes.ambiguous, { intent: 'remind', langKey: lk });
      return;
    }

    const customer = matchRes.match;
    if (!customer) {
      speakReply(dict.customerNotFound(customerName), { langKey: lk });
      return;
    }
    if (customer.balance <= 0) {
      speakReply(dict.noCustomerBalance(customer.name), { langKey: lk });
      return;
    }

    waLink.href = buildWhatsAppUrl(customer.name, customer.balance);
    waLink.textContent = `Remind ${customer.name} (${formatRupees(customer.balance)}) on WhatsApp`;
    remindAction.classList.remove('hidden');
    showUnderstood(`Send reminder to ${customer.name}`);
    speakReply(dict.remindReady(customer.name, customer.balance), { langKey: lk });
  }

  function askAmountChoice(options, draft) {
    const lk = resolveReplyLang(draft.langKey);
    const dict = replies[lk];
    clarification = { type: 'amount', options, draft };
    hideDialogueControls();

    choiceActions.classList.remove('hidden');
    options.forEach((amt) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'action-btn choice-btn';
      btn.textContent = formatRupees(amt);
      btn.addEventListener('click', () => resolveClarification(String(amt)));
      choiceActions.appendChild(btn);
    });

    speakReply(dict.askAmountChoice(options[0], options[1]), {
      langKey: lk,
      autoListenOpts: { maxListenMs: 6000 }
    });
  }

  function askCustomerChoice(candidates, draft) {
    const lk = resolveReplyLang(draft.langKey);
    const dict = replies[lk];
    clarification = { type: 'customer', options: candidates, draft };
    hideDialogueControls();

    choiceActions.classList.remove('hidden');
    candidates.forEach((cust) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'action-btn choice-btn';
      btn.textContent = `${cust.name} (${formatRupees(cust.balance)})`;
      btn.addEventListener('click', () => resolveClarification(cust.name));
      choiceActions.appendChild(btn);
    });

    const names = candidates.map((c) => c.name).join(' / ');
    speakReply(dict.askCustomerChoice(names), {
      langKey: lk,
      autoListenOpts: { maxListenMs: 6000 }
    });
  }

  function resolveClarification(replyStr) {
    if (!clarification) return;
    const state = clarification;
    const draft = { ...state.draft };
    clarification = null;
    hideDialogueControls();

    const lk = resolveReplyLang(draft.langKey);
    const dict = replies[lk];

    const checkCancel = Parser.parseUtterance(replyStr, { expectingConfirmation: true });
    if (checkCancel.intent === 'confirm_no') {
      speakReply(dict.cancelled, { langKey: lk });
      return;
    }

    if (state.type === 'amount' || state.type === 'missing_amount') {
      const amtRes = Parser.extractAmounts(replyStr);
      if (!amtRes.amount) {
        clarification = state;
        speakReply(dict.didNotCatch, { langKey: lk, autoListenOpts: { maxListenMs: 6000 } });
        return;
      }
      draft.amount = amtRes.amount;
      draft.outOfRangeAmount = null;
      draft.ambiguousAmount = null;
    } else if (state.type === 'customer' || state.type === 'missing_customer') {
      const pool = state.type === 'customer' ? state.options : ledger.customers;
      const m = Parser.matchCustomer(replyStr, pool);
      const chosenName = m.match ? m.match.name : Parser.formatDisplayName(replyStr);
      if (!chosenName) {
        clarification = state;
        speakReply(dict.didNotCatch, { langKey: lk, autoListenOpts: { maxListenMs: 6000 } });
        return;
      }
      draft.customerName = chosenName;
      draft.ambiguousCustomers = [];
    }

    proceedWithParsedDraft(draft);
  }

  function proceedWithParsedDraft(draft) {
    const lk = resolveReplyLang(draft.langKey);
    const dict = replies[lk];

    if (draft.intent === 'remind') {
      handleRemind(draft.customerName, lk);
      return;
    }

    if (draft.ambiguousCustomers && draft.ambiguousCustomers.length > 1) {
      askCustomerChoice(draft.ambiguousCustomers, draft);
      return;
    }

    if (!draft.customerName) {
      clarification = { type: 'missing_customer', draft };
      speakReply(dict.askCustomer, { langKey: lk, autoListenOpts: { maxListenMs: 6000 } });
      return;
    }

    if (draft.outOfRangeAmount !== null && draft.outOfRangeAmount !== undefined) {
      clarification = { type: 'missing_amount', draft };
      speakReply(dict.badRange(draft.outOfRangeAmount), { langKey: lk, autoListenOpts: { maxListenMs: 6000 } });
      return;
    }

    if (draft.ambiguousAmount && draft.ambiguousAmount.length >= 2) {
      askAmountChoice(draft.ambiguousAmount, draft);
      return;
    }

    if (!draft.amount || draft.amount < 1 || draft.amount > 100000) {
      clarification = { type: 'missing_amount', draft };
      speakReply(dict.askAmount, { langKey: lk, autoListenOpts: { maxListenMs: 6000 } });
      return;
    }

    showConfirmationCard({
      intent: draft.intent === 'record_payment' ? 'record_payment' : 'add_credit',
      customerName: draft.customerName,
      amount: draft.amount,
      items: draft.items || null,
      rawText: draft.rawText,
      langKey: lk
    });
  }

  // --- Confirmation Card Inline Editors & Number Pad ---

  editConfirmNameBtn.addEventListener('click', () => {
    if (!pendingConfirm) return;
    inlineNameInput.value = pendingConfirm.customerName;
    inlineNameEditor.classList.remove('hidden');
    inlineNameInput.focus();
  });

  saveInlineNameBtn.addEventListener('click', () => {
    if (!pendingConfirm) return;
    const updated = Parser.formatDisplayName(inlineNameInput.value) || inlineNameInput.value.trim();
    if (updated) {
      pendingConfirm.customerName = updated;
      confirmNameDisplay.textContent = updated;
      showUnderstood(formatUnderstoodSummary(pendingConfirm));
    }
    inlineNameEditor.classList.add('hidden');
  });

  editConfirmAmountBtn.addEventListener('click', () => {
    if (!pendingConfirm) return;
    numPadBuffer = String(pendingConfirm.amount || '');
    numPadScreen.textContent = numPadBuffer || '0';
    numPad.classList.toggle('hidden');
  });

  numPad.querySelectorAll('.pad-key').forEach((keyBtn) => {
    keyBtn.addEventListener('click', () => {
      const k = keyBtn.getAttribute('data-key');
      if (k === 'clear') {
        numPadBuffer = '';
      } else if (k === 'back') {
        numPadBuffer = numPadBuffer.slice(0, -1);
      } else if (numPadBuffer.length < 6) {
        numPadBuffer = (numPadBuffer === '0' ? k : numPadBuffer + k);
      }
      numPadScreen.textContent = numPadBuffer || '0';
    });
  });

  numPadDoneBtn.addEventListener('click', () => {
    if (!pendingConfirm) return;
    const val = Math.round(Number(numPadBuffer) || 0);
    if (val >= 1 && val <= 100000) {
      pendingConfirm.amount = val;
      confirmAmountDisplay.textContent = formatRupees(val);
      showUnderstood(formatUnderstoodSummary(pendingConfirm));
    }
    numPad.classList.add('hidden');
  });

  // Event Listeners
  micBtn.addEventListener('click', () => {
    clarificationRetryPending = false;
    startListening();
  });

  tryAgainBtn.addEventListener('click', () => {
    clarificationRetryPending = false;
    hideDialogueControls();
    startListening();
  });

  btnConfirmYes.addEventListener('click', () => {
    stopListeningNow();
    commitConfirmedEntry();
  });

  btnConfirmNo.addEventListener('click', () => {
    stopListeningNow();
    const lk = resolveReplyLang(pendingConfirm && pendingConfirm.langKey);
    pendingConfirm = null;
    hideDialogueControls();
    showUnderstood('');
    speakReply(replies[lk].cancelled, { langKey: lk });
  });

  typeForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const val = typeInput.value.trim();
    if (!val) return;
    typeInput.value = '';
    handleTextCommand(val, []);
  });

  customerSearchInput.addEventListener('input', () => {
    searchQuery = customerSearchInput.value;
    render();
  });

  filterAllBtn.addEventListener('click', () => {
    filterPendingOnly = false;
    filterAllBtn.classList.add('active');
    filterPendingBtn.classList.remove('active');
    render();
  });

  filterPendingBtn.addEventListener('click', () => {
    filterPendingOnly = true;
    filterPendingBtn.classList.add('active');
    filterAllBtn.classList.remove('active');
    render();
  });

  resetDemoBtn.addEventListener('click', () => {
    stopListeningNow();
    pendingConfirm = null;
    clarification = null;
    editingCustomerId = null;
    hideDialogueControls();
    showUnderstood('');
    filterPendingOnly = false;
    filterAllBtn.classList.add('active');
    filterPendingBtn.classList.remove('active');
    ledger = createDemoData();
    saveLedger(ledger);
    render();
    transcriptText.classList.add('muted');
    transcriptText.textContent = 'Demo data restored.';
    speakReply(R().demoRestored);
  });

  dismissHowToBtn.addEventListener('click', () => {
    localStorage.setItem(HOWTO_KEY, '1');
    howToUseCard.classList.add('hidden');
  });

  replyLangSelect.value = replyLangPref;
  replyLangSelect.addEventListener('change', () => {
    replyLangPref = replyLangSelect.value;
    localStorage.setItem(REPLY_LANG_KEY, replyLangPref);
    setVoiceState('ready');
  });

  function updateStatusBadge() {
    if (!apiReachable) {
      llmStatusEl.textContent = 'Smart voice: offline (basic mode)';
    } else if (voiceCloudEnabled) {
      llmStatusEl.textContent = 'Smart voice: ON (cloud)';
    } else {
      llmStatusEl.textContent = 'Smart voice: key not set (basic mode)';
    }
  }

  async function checkHealth() {
    try {
      const res = await fetch('/api/health');
      if (!res.ok) throw new Error('Health unavailable');
      const data = await res.json();
      apiReachable = true;
      voiceCloudEnabled = Boolean(data.voiceCloud);
    } catch (_err) {
      apiReachable = false;
      voiceCloudEnabled = false;
    }
    updateStatusBadge();
  }

  // Init
  if (!webSpeechSupported && !mediaRecorderSupported) {
    browserBanner.classList.remove('hidden');
  }
  if (!localStorage.getItem(HOWTO_KEY)) {
    howToUseCard.classList.remove('hidden');
  }

  setVoiceState('ready');
  renderExamples();
  render();
  checkHealth();
})();
