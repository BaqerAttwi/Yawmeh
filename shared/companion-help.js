import { hasAccess } from './access.js';
import { languageProfile } from './lebanese-language.js';

export const mixedCurrencyQuestion =
  /\b(?:dollars?|usd)\b.*\b(?:lira|lbp|lebanese pounds?)\b|\b(?:lira|lbp|lebanese pounds?)\b.*\b(?:dollars?|usd)\b|(?:دولار|دولارات).*(?:ليرة|لبناني)|(?:ليرة|لبناني).*(?:دولار|دولارات)/u;
export const refusedExpenseQuestion =
  /\bwhy\b.*\b(?:expense|purchase)\b.*\b(?:refused|rejected|denied|blocked|save)\b|\b(?:refused|rejected|blocked|insufficient)\b.*\b(?:expense|purchase|balance)\b|ليش.*(?:مصروف|عملية شراء).*(?:رفض|انرفض|حفظ|ما زبط)|ليش.*(?:رفض|انرفض|ما انحفظ).*(?:مصروف|عملية شراء)/u;
export const existingSavingsQuestion =
  /\b(?:savings you already have|existing savings|opening savings)\b|(?:مدخرات|توفير).*(?:عندي من قبل|عندك من قبل|موجودة|من قبل)/u;

const topics = [
  {
    id: 'mixed-currency',
    access: 'money',
    match: mixedCurrencyQuestion,
    en: 'Yawmeh tracks spending money separately for each currency. Enter the amount and currency on your receipt. If there isn’t enough lira but dollars cover the purchase, review the saved rate and choose Pay from USD. History keeps the original lira receipt and item lines.',
    ar: 'يومِه بيحسب مصاري الصرف لكلّ عملة لحالها. حطّ المبلغ والعملة اللي عالإيصال. إذا الليرة ما بتكفّي بس الدولار بيغطّي المصروف، راجع سعر الصرف واختار «ادفع من الدولار». بالسجل بيضلّ مبلغ الليرة وبنود الإيصال.',
  },
  {
    id: 'refused-expense',
    access: 'money',
    match: refusedExpenseQuestion,
    en: 'Your expense needs enough spending money in the selected currency. First record money you already have under Money → Transactions → Income. If a lira purchase qualifies for Pay from USD, the form shows the dollar amount before you confirm. Savings only become spending money after a withdrawal.',
    ar: 'المصروف بدّه مصاري كفاية بالعملة اللي اخترتها. إذا بعدك ما سجّلت مصرياتك، سجّلها من «المال» ← «المعاملات» ← «دخل». إذا فيك تدفع مصروف الليرة من الدولار، النموذج بيفرجيك مبلغ الدولار قبل التأكيد. المدخرات بتصير مصاري للصرف بس تسحبها.',
  },
  {
    id: 'existing-savings',
    access: 'money',
    match: existingSavingsQuestion,
    en: 'Savings you already have means money you set aside before using Yawmeh. Add it under Money → Savings. Use Income for new money, and Withdraw from savings when you want to move savings to spending money.',
    ar: '«مدخرات عندك من قبل» يعني مصاري كنت موفّرها قبل ما تستعمل يومِه. ضيفها من «المال» ← «المدخرات». للدخل الجديد استعمل «دخل»، وإذا بدّك تصرف من المدخرات اختار «اسحب من المدخرات».',
  },
  {
    id: 'currencies',
    access: 'money',
    match:
      /\b(?:home currency|default currency|add a currency|saved exchange rates?|exchange rate history)\b|العملة الرئيسية|اضافة عملة|سعر الصرف المحفوظ|kif.*home currency/u,
    en: 'Go to Settings → Preferences → Your currencies. Choose a home currency and save it, or open Add a currency. Reports open in your home currency. Each entry keeps its own currency and saved exchange rates, so changing a default rate affects new entries.',
    ar: 'روح على الإعدادات ← التفضيلات ← عملاتك. اختَر العملة الرئيسية واحفظها أو افتح أضف عملة. التقارير بتفتح بالعملة الرئيسية. كل عملية بتحتفظ بعملتها وسعر الصرف المحفوظ، لذلك تغيير السعر الافتراضي بيأثّر على العمليات الجديدة.',
  },
  {
    id: 'review',
    access: 'money',
    match:
      /needs review|review queue|category review|uncategorized expenses?|(?:old|past) expenses.*\bother\b|\bother\b.*\b(?:queue|review)\b|why.*receipt.*draft|بحاجه الى مراجعه|بحاجة الى مراجعة|قائمه المراجعه|قائمة المراجعة|مصاريف غير مصنفة|kif.*review queue/u,
    en: 'Open Money → Transactions. Use Finish scanned receipt to reopen or discard an unfinished scan on this browser. Needs review appears when a saved expense still needs a category. Expenses explicitly filed under Other stay out of that queue.',
    ar: 'افتح المال ← المعاملات. من «كمّل الإيصالات المصوّرة» فيك تكمّل أو تحذف مسودّة بهالمتصفّح. «بحاجة إلى مراجعة» بتظهر إذا في مصروف محفوظ بعده بلا فئة. المصاريف اللي اخترتلها «أخرى» ما بتظهر بهالقائمة.',
  },
  {
    id: 'receipt',
    access: 'money',
    match:
      /\b(?:how|where|can i|can you|help|recover|resume|find|scan|snap|upload)\b.*\breceipt\b|\breceipt (?:drafts?|scan|photo)\b|(?:كيف|وين|فيني|امسح|صور|ارفع).*ايصال|(?:kif|wein|bade).*\breceipt\b/u,
    en: 'Open Add → Scan receipt and take or choose a photo. When the AI connection is available, Yawmeh can read the shop, total, currency, and item lines. Check the suggested categories and verify any tax, service charge, or discount before saving. Reopen an unfinished draft under Money → Transactions → Finish scanned receipt on this browser. Yawmeh keeps the extracted draft fields. It does not store the photo.',
    ar: 'افتح «أضف» ← «صوّر إيصال» وصوّر الإيصال أو اختار صورة. إذا اتصال الذكاء الاصطناعي متاح، يومِه بيقرا المحل والمجموع والعملة والبنود. راجع الفئات والضريبة والخدمة والحسم قبل الحفظ. إذا سكّرت النموذج، بتلاقي المسودّة تحت «المال» ← «المعاملات» ← «كمّل الإيصالات المصوّرة» بهالمتصفّح. يومِه بيحتفظ بتفاصيل المسودّة، والصورة ما بتنحفظ.',
  },
  {
    id: 'ledger',
    access: 'money',
    match:
      /\b(?:amount|currency|date|total)\b.*\b(?:wrong|mistake)\b.*\b(?:saved|transaction|expense|payment)\b|\b(?:wrong|correct|edit|fix|change|mistake)\b.*\b(?:amount|currency|date|total)\b.*\b(?:saved|transaction|expense|payment)\b|\b(?:saved|transaction|expense|payment)\b.*\b(?:wrong|correct|edit|fix|change|mistake)\b.*\b(?:amount|currency|date|total)\b|(?:مبلغ|عملة|تاريخ).*(?:معاملة|عملية|مصروف).*(?:غلط|خطا)|(?:صحح|عدل).*(?:مبلغ|عملة|تاريخ).*(?:معاملة|عملية|مصروف)/u,
    en: 'To fix the date of a saved transaction, choose Edit transaction in Money → Transactions or in History. For the wrong amount or currency, open Overview → History, choose Cancel and re-enter, and give a reason. History keeps the original and the reason.',
    ar: 'لتصلّح تاريخ معاملة محفوظة، اضغط «عدّل المعاملة» بالمال ← المعاملات أو بالسجل. إذا المبلغ أو العملة غلط، افتح نظرة عامة ← السجل، اختار «ألغي وسجّل من جديد» واكتب السبب. السجل بيحتفظ بالمعاملة الأصلية والسبب.',
  },
  {
    id: 'categories',
    access: 'money',
    match:
      /\b(?:how|where|can i|can you|which|what)\b.*\b(?:custom categor(?:y|ies)|categorize|expense categor(?:y|ies)|transaction categor(?:y|ies)|choose a category)\b|\b(?:add|choose|create|pick)s+(?:as+)?(?:customs+)?category\b|\bcategory picker\b|(?:كيف|وين|فيني|اختار|ضيف).*(?:فئة|فئه|تصنيف)|\b(?:kif|wein).*categor(?:y|ies)\b/u,
    en: 'Choose a category before saving an expense. Pick one of your frequent categories, or open More to choose Other or add a custom category. You can still change a saved expense’s category from its Edit form.',
    ar: 'اختار فئة قبل ما تحفظ المصروف. فيك تختار من الفئات اللي بتستعملها أكتر شي، أو تفتح «المزيد» لتختار «أخرى» أو تضيف فئة خاصة. فيك تغيّر فئة مصروف محفوظ من نموذج التعديل.',
  },
  {
    id: 'edit',
    access: 'money',
    match:
      /^(?:edit|correct) transactions?$|\b(?:how|where|can i|can you|help me)\b.*\b(?:edit|rename|correct|change|fix)\b.*\b(?:transaction|expense|purchase|merchant|payee|payment)\b|\b(?:transaction|expense|purchase) (?:name|note|details)\b.*\bwrong\b|\bwrong (?:name|category|note)\b.*\b(?:expense|transaction|purchase)\b|(?:كيف|وين|فيني).*(?:عدل|غير|صحح|سمي).*(?:معاملة|عملية|مصروف|عملية شراء)|\b(?:kif|wein).*(?:edit|rename|ghayyer).*(?:transaction|expense|masrouf)\b/u,
    en: 'Open Money → Transactions, find the row, and choose Edit transaction. You can fix the name, date, category, or note, then select Save changes. The same action is available in Overview → History. To correct an amount or currency, use Cancel and re-enter in History.',
    ar: 'افتح المال ← المعاملات واضغط «عدّل المعاملة» عالسطر المطلوب. فيك تصلّح الاسم أو التاريخ أو الفئة أو الملاحظة، وبعدين تضغط «احفظ التعديلات». نفس الخيار موجود بنظرة عامة ← السجل. لتصلّح مبلغ أو عملة، اختار «ألغي وسجّل من جديد» بالسجل.',
  },
  {
    id: 'monthly',
    access: 'money',
    match:
      /\bmonthly money\b|\bcompare monthly totals\b|\bwhy\b.*\b(?:spending bar|red bar|budget line)\b|المال شهريا|قارن المجاميع الشهرية|ليش.*(?:عمود|احمر).*ميزانية/u,
    en: 'Open Dashboard or Money → Transactions and find Monthly Money. Select a month to compare total spent, saved from income, and the monthly limit. Spending above its limit is red. Compare monthly totals shows exact figures for all six months.',
    ar: 'افتح لوحة المعلومات أو المال ← المعاملات وروح على المال شهريًا. اختَر شهر لتقارن إجمالي الإنفاق والمدخر من الدخل والحد الشهري. إذا الإنفاق تجاوز الحد، بيظهر بالأحمر. قارن المجاميع الشهرية بتفرجيك الأرقام للأشهر الستة.',
  },
  {
    id: 'balances',
    access: 'money',
    match:
      /\b(?:what (?:does|is)|explain|difference)\b.*\b(?:safe to spend|left this month|cash available)\b|(?:شو|ما هو|شو يعني|فرق).*(?:المتاح للانفاق اليوم|المتبقي لهذا الشهر|الرصيد النقدي المتاح)/u,
    en: 'On Today, Safe to spend today shows the recorded spending balance and its breakdown. Left this month shows what remains of the full-month spending budget, with a progress bar if one is set. Cash available shows the recorded spending balance in your home currency. It may match Safe to spend.',
    ar: 'على اليوم، المتاح للإنفاق اليوم بيعرض رصيد الإنفاق المسجّل وتفاصيله. المتبقي لهذا الشهر هو الباقي من ميزانية الشهر الكامل، ومعه شريط تقدّم إذا حطّيت ميزانية. الرصيد النقدي المتاح هو رصيد الإنفاق بعملتك الرئيسية، وممكن يطابق المتاح للإنفاق.',
  },
  {
    id: 'offline',
    match:
      /\boffline\b|\b(?:sync|pending sync)\b|\bwithout (?:internet|wi-?fi)\b|بدون انترنت|بلا انترنت|ما في انترنت|دون اتصال|المزامنة|\boffline sync\b/u,
    en: 'After signing in online on this device, check Sync in the top bar. When offline capture is ready, you can record entries for your allowed apps. They stay on this device and sync when you reconnect. For an item that needs attention, open Sync and review the error or retry. Receipt scanning needs an online AI connection.',
    ar: 'بعد تسجيل الدخول أونلاين على هالجهاز، افتح المزامنة بالشريط فوق. لما التسجيل دون اتصال يكون جاهز، فيك تسجّل ضمن التطبيقات المسموح فيها. السجلات بتبقى على الجهاز وبتتزامن لما يرجع النت. إذا في سجل بحاجة لمراجعة افتح المزامنة وشوف الخطأ أو جرّب من جديد. مسح الإيصالات بده اتصال أونلاين.',
  },
  {
    id: 'install',
    match:
      /\b(?:install (?:the )?(?:app|yawmeh)|add (?:it )?to (?:my |the )?home screen)\b|ثبّت التطبيق|تثبيت التطبيق|اضافة الى الشاشة الرئيسية/u,
    en: 'Open Settings → Workspace → Keep yawmeh.me close. Use Install app when your browser offers it. On iPhone or iPad, open Yawmeh in Safari and use Share → Add to Home Screen.',
    ar: 'افتح الإعدادات ← مساحة العمل ← تثبيت يومِه. اضغط تثبيت التطبيق إذا المتصفح بيدعم الخيار. عالآيفون أو الآيباد، افتح الموقع بسفاري واستعمل مشاركة ← إضافة إلى الشاشة الرئيسية.',
  },
  {
    id: 'appearance',
    match:
      /\b(?:app colou?r|accent colou?r|dark mode|light mode|colou?r theme|appearance|lime palette|change (?:the )?language|switch (?:to )?arabic)\b|لون التطبيق|لون الواجهة|الوضع الداكن|المظهر|(?:غير|بدل|كيف).*(?:اللغه|اللغة)|\bkif.*(?:theme|color|arabic)\b/u,
    en: 'Use Settings → Workspace → Appearance for the Light, Dark, or System theme and the Lime, Ocean, Coral, or Emerald accent. Choices apply immediately in this browser. Use العربية / EN in the top bar to switch workspace direction and Companion language.',
    ar: 'روح على الإعدادات ← مساحة العمل ← المظهر لاختيار فاتح أو داكن أو النظام، ولتغيير لون التطبيق بين ليموني ومحيطي ومرجاني وزمردي. بيتغيّر الخيار فورًا بهالمتصفح. استخدم العربية / EN فوق لتبديل اتجاه الواجهة ولغة المساعد.',
  },
  {
    id: 'email',
    match:
      /\b(?:email reports?|reports? emails?|weekly email|monthly email|(?:weekly|monthly) report.*(?:email|send|receive)|email.*(?:weekly|monthly|reports?))\b|(?:تقرير|تقارير).*(?:البريد|ايميل)|(?:البريد|ايميل).*(?:تقرير|تقارير)/u,
    en: 'In a live workspace, open Settings → Preferences → Report emails from Yawmeh. Save a reminder email and enable reports if email delivery is configured. Money accounts receive a Sunday money report. On the first of each month, Yawmeh sends a recap for the apps you can access.',
    ar: 'بالحساب الفعلي، افتح الإعدادات ← التفضيلات ← تقارير يومِه بالبريد. احفظ عنوان بريد للتذكيرات وفعّل التقارير إذا إرسال البريد مضبوط. تقرير المال بيجي يوم الأحد، وبيوم واحد من كل شهر بيجي ملخص للتطبيقات اللي عندك صلاحية عليها.',
  },
  {
    id: 'navigation',
    match:
      /\bmore views\b|\b(?:where|find|open|navigate)\b.*\b(?:calendar|history|weekly review|dashboard|daily tools)\b|\b(?:where|find)\b.*\b(?:overview|today)\b|المزيد من العروض|(?:وين|كيف).*(?:التقويم|السجل|لوحة المعلومات|المراجعة الاسبوعية|ادوات اليوم)/u,
    en: 'Overview opens on Today, where you can find balances, quick actions, and priorities. Use the tabs to switch to Dashboard, Calendar, Weekly review, or History. On a phone, scroll the tab row sideways to see every view.',
    ar: '«نظرة عامة» بتفتح على «اليوم»، وفيها الأرصدة والإضافة السريعة والأولويات. استعمل التبويبات لتروح علوحة المعلومات أو التقويم أو المراجعة الأسبوعية أو السجل. عالتلفون، مرّق عالجنب بشريط التبويبات لتشوف كلّ العروض.',
  },
];

export function companionHelp(user, question, language = languageProfile(question).language) {
  const normalized = question
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[أإآ]/g, 'ا')
    .replace(/[ً-ٰٟ]/g, '')
    .trim();
  // A purchase description can contain words such as “offline”, “review”, or “dark mode”.
  if (
    /^(?:(?:i (?:just )?)?(?:spent|paid|bought|earned|received|got paid)|(?:please )?(?:add|record|log) (?:an? )?(?:expense|income|task|subscription|withdrawal|budget|item)|rename|reverse|صرفت|دفعت|اشتريت|قبضت|سجل مصروف|ضيف مصروف|ذكرني|sraft|sarfet|dfa3et)\b/u.test(
      normalized
    ) ||
    /^(?:صرفت|دفعت|اشتريت|قبضت|سجل مصروف|ضيف مصروف|ذكرني)(?:\s|$)/u.test(normalized)
  )
    return null;
  const topic = topics.find(
    (item) =>
      item.match.test(normalized) &&
      (item.id !== 'mixed-currency' ||
        !/^(?:can i afford|how much|how many|قديش)(?:\b|\s)/u.test(normalized))
  );
  if (!topic) return null;
  const ar = language === 'ar';
  if (topic.access && !hasAccess(user, topic.access))
    return {
      help: true,
      answer: ar
        ? 'حسابك ما عنده صلاحية للمال. تواصل مع مدير مساحة العمل إذا بدك صلاحية.'
        : 'Your account does not have Money access. Ask your workspace administrator if you need it.',
    };
  return { help: true, answer: topic[ar ? 'ar' : 'en'] };
}
