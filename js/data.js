/**
 * Tokenizer Bias Simulator: data.
 *  - PARALLEL: one sentence with the same meaning in 14 languages
 *  - LAB: English and Hindi sentences (same meaning, line by line) used to
 *    train and test the tiny tokenizer in the "train your own" lab
 *
 * Translations were written for this project. Corrections from native
 * speakers are very welcome (see CONTRIBUTING.md).
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.TBData = api;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const PARALLEL = Object.freeze([
    { code: "en", name: "English", script: "Latin", text: "The weather is nice today, so I am going to the market with my friends to buy fresh vegetables." },
    { code: "es", name: "Spanish", script: "Latin", text: "Hoy hace buen tiempo, así que voy al mercado con mis amigos a comprar verduras frescas." },
    { code: "fr", name: "French", script: "Latin", text: "Il fait beau aujourd'hui, alors je vais au marché avec mes amis pour acheter des légumes frais." },
    { code: "de", name: "German", script: "Latin", text: "Heute ist schönes Wetter, also gehe ich mit meinen Freunden auf den Markt, um frisches Gemüse zu kaufen." },
    { code: "sw", name: "Swahili", script: "Latin", text: "Hali ya hewa ni nzuri leo, kwa hiyo ninaenda sokoni na marafiki zangu kununua mboga mbichi." },
    { code: "ru", name: "Russian", script: "Cyrillic", text: "Сегодня хорошая погода, поэтому я иду на рынок с друзьями, чтобы купить свежие овощи." },
    { code: "zh", name: "Chinese", script: "Han", text: "今天天气很好，所以我和朋友们去市场买新鲜的蔬菜。" },
    { code: "ja", name: "Japanese", script: "Kana + Kanji", text: "今日は天気がいいので、友達と市場に新鮮な野菜を買いに行きます。" },
    { code: "ko", name: "Korean", script: "Hangul", text: "오늘 날씨가 좋아서 친구들과 함께 신선한 채소를 사러 시장에 갑니다." },
    { code: "ar", name: "Arabic", script: "Arabic", text: "الطقس جميل اليوم، لذلك سأذهب إلى السوق مع أصدقائي لشراء خضروات طازجة." },
    { code: "hi", name: "Hindi", script: "Devanagari", text: "आज मौसम अच्छा है, इसलिए मैं अपने दोस्तों के साथ ताज़ी सब्ज़ियाँ खरीदने बाज़ार जा रहा हूँ।" },
    { code: "bn", name: "Bengali", script: "Bengali", text: "আজ আবহাওয়া ভালো, তাই আমি আমার বন্ধুদের সাথে তাজা সবজি কিনতে বাজারে যাচ্ছি।" },
    { code: "ta", name: "Tamil", script: "Tamil", text: "இன்று வானிலை நன்றாக இருக்கிறது, அதனால் நான் என் நண்பர்களுடன் புதிய காய்கறிகள் வாங்க சந்தைக்குப் போகிறேன்." },
    { code: "te", name: "Telugu", script: "Telugu", text: "ఈ రోజు వాతావరణం బాగుంది, అందుకే నేను నా స్నేహితులతో కలిసి తాజా కూరగాయలు కొనడానికి మార్కెట్‌కి వెళ్తున్నాను." },
  ]);

  /** [English, Hindi] pairs with the same meaning: used to TRAIN the lab tokenizer. */
  const LAB_TRAIN = Object.freeze([
    ["The sun rises in the east every morning.", "सूरज हर सुबह पूरब में उगता है।"],
    ["Children go to school and learn many new things.", "बच्चे स्कूल जाते हैं और कई नई चीज़ें सीखते हैं।"],
    ["My mother cooks delicious food for the whole family.", "मेरी माँ पूरे परिवार के लिए स्वादिष्ट खाना बनाती है।"],
    ["The farmer works hard in the fields all day.", "किसान पूरे दिन खेतों में कड़ी मेहनत करता है।"],
    ["We drink tea together in the evening.", "हम शाम को साथ में चाय पीते हैं।"],
    ["The train was late because of the heavy rain.", "भारी बारिश की वजह से ट्रेन देर से आई।"],
    ["Reading books makes our minds stronger.", "किताबें पढ़ने से हमारा दिमाग मज़बूत होता है।"],
    ["My friend lives in a small village near the river.", "मेरा दोस्त नदी के पास एक छोटे गाँव में रहता है।"],
    ["The teacher explained the lesson very clearly.", "शिक्षक ने पाठ बहुत साफ़ तरीके से समझाया।"],
    ["People celebrate festivals with music and dance.", "लोग संगीत और नाच के साथ त्योहार मनाते हैं।"],
    ["Water is very important for all living things.", "पानी सभी जीवों के लिए बहुत ज़रूरी है।"],
    ["The market is full of fresh fruits and vegetables.", "बाज़ार ताज़े फलों और सब्ज़ियों से भरा है।"],
    ["My brother wants to become a doctor.", "मेरा भाई डॉक्टर बनना चाहता है।"],
    ["The old man tells stories to the children.", "बूढ़ा आदमी बच्चों को कहानियाँ सुनाता है।"],
    ["We should keep our city clean.", "हमें अपने शहर को साफ़ रखना चाहिए।"],
    ["The birds sing sweetly in the trees.", "पेड़ों पर पक्षी मीठा गाते हैं।"],
    ["She writes a letter to her sister every week.", "वह हर हफ़्ते अपनी बहन को एक चिट्ठी लिखती है।"],
    ["The computer helps us work faster.", "कंप्यूटर हमें तेज़ी से काम करने में मदद करता है।"],
    ["Our country has many languages and cultures.", "हमारे देश में कई भाषाएँ और संस्कृतियाँ हैं।"],
    ["The doctor told him to rest for a few days.", "डॉक्टर ने उसे कुछ दिन आराम करने को कहा।"],
    ["The students are playing cricket in the ground.", "छात्र मैदान में क्रिकेट खेल रहे हैं।"],
    ["I am learning to write programs in Python.", "मैं पायथन में प्रोग्राम लिखना सीख रहा हूँ।"],
    ["The moon looks beautiful tonight.", "आज रात चाँद सुंदर दिख रहा है।"],
    ["Good friends always help each other.", "अच्छे दोस्त हमेशा एक-दूसरे की मदद करते हैं।"],
    ["The shop opens at nine in the morning.", "दुकान सुबह नौ बजे खुलती है।"],
    ["My father goes to the office by bus.", "मेरे पिता बस से दफ़्तर जाते हैं।"],
    ["We planted new trees in the garden.", "हमने बगीचे में नए पेड़ लगाए।"],
    ["The children are happy because school is closed today.", "बच्चे खुश हैं क्योंकि आज स्कूल बंद है।"],
    ["She sings songs in a sweet voice.", "वह मीठी आवाज़ में गाने गाती है।"],
    ["Hard work is the key to success.", "कड़ी मेहनत सफलता की कुंजी है।"],
  ]);

  /** Held-out pairs (never used for training): used to TEST the lab tokenizer. */
  const LAB_TEST = Object.freeze([
    ["The children are reading books in the garden with their friends.", "बच्चे अपने दोस्तों के साथ बगीचे में किताबें पढ़ रहे हैं।"],
    ["My mother goes to the market every morning to buy fresh vegetables.", "मेरी माँ ताज़ी सब्ज़ियाँ खरीदने हर सुबह बाज़ार जाती है।"],
    ["The teacher told the students to work hard.", "शिक्षक ने छात्रों से कड़ी मेहनत करने को कहा।"],
  ]);

  /** Quick examples for the playground. */
  const EXAMPLES = Object.freeze([
    { label: "English", text: "Tokenizers split text into pieces called tokens." },
    { label: "Hindi", text: "टोकनाइज़र टेक्स्ट को छोटे टुकड़ों में बाँटते हैं।" },
    { label: "Tamil", text: "வணக்கம், நீங்கள் எப்படி இருக்கிறீர்கள்?" },
    { label: "Numbers", text: "Call 9876543210 on 15/12/2026 at 10:39, total ₹12,345.67" },
    { label: "Spaces & case", text: "hello Hello HELLO  hello" },
    { label: "Emoji", text: "Great job! 👍🏽🎉🇮🇳" },
    { label: "Code", text: "for (let i = 0; i < n; i++) { total += prices[i]; }" },
  ]);

  return Object.freeze({ PARALLEL, LAB_TRAIN, LAB_TEST, EXAMPLES });
});
