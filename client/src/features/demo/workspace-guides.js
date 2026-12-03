import { hasAccess } from '../../../../shared/access.js';
import { formGuideSteps } from './form-guide-steps.js';
import {
  mixedCurrencyQuestion,
  refusedExpenseQuestion,
  existingSavingsQuestion,
} from '../../../../shared/companion-help.js';

export const guideGroups = {
  overview: ['Overview and planning', 'نظرة عامة وتنظيم'],
  money: ['Money and receipts', 'المال والإيصالات'],
  tasks: ['Tasks', 'المهام'],
  reports: ['Reports and exports', 'التقارير والتصدير'],
  device: ['Settings, account and offline', 'الإعدادات والحساب والأوفلاين'],
  admin: ['Users and access', 'المستخدمين والصلاحيات'],
};

const overview = (overviewTab = 'checkin', target) => ({ page: 'overview', overviewTab, target });
const money = (tab, target) => ({
  page: 'money',
  tab,
  target,
  ...(target === 'add-expense' || target === 'add-income'
    ? { fallback: 'add-first-transaction' }
    : {}),
});
const settings = (target) => ({ page: 'settings', target });
const tasks = (target) => ({ page: 'tasks', target });
const reports = { page: 'reports', target: 'report-details' };
const history = (target) => ({
  page: 'reports',
  reportArea: 'history',
  target: target || 'history-tab',
});
const form = (lead, kind) => [lead, ...formGuideSteps[kind]];

// A destination is optional for instructions that happen outside the workspace.
export const workspaceGuides = [
  {
    id: 'today',
    group: 'overview',
    title: ['Use Today and Quick Add', 'استعمل اليوم والإضافة السريعة'],
    match: /quick add|today page|next task|safe to spend|الاضافة السريعة|المتاح للانفاق اليوم/u,
    where: overview('checkin', 'today-add'),
    video: 'getting-started',
    steps: [
      [
        'Open Today to see your next task and, with Money access, your recorded spending balance.',
        'افتح «اليوم» لتشوف مهمّتك الجايي ورصيد الصرف إذا عندك صلاحية المال.',
      ],
      [
        'Use Add task or Add transaction. On a phone, the Add button in the bottom bar also opens Quick Add.',
        'استعمل «أضف مهمة» أو «أضف معاملة». عالتلفون، فيك تكبس «أضف» بالشريط تحت.',
      ],
      [
        'Expand the spending breakdown or daily tools when you need more detail.',
        'افتح تفاصيل الصرف أو أدوات اليوم إذا بدّك تشوف أكتر.',
      ],
    ],
  },
  {
    id: 'dashboard',
    group: 'overview',
    title: ['Read the Dashboard and monthly chart', 'اقرأ لوحة المعلومات والرسم الشهري'],
    match: /dashboard|monthly money|monthly totals|لوحة المعلومات|المال شهريا/u,
    where: overview('checkin', 'today-dashboard'),
    steps: [
      [
        'Scroll down on Today to Dashboard and filter to Money, Tasks, or both.',
        'انزل بصفحة «اليوم» للوحة المعلومات ورشّح عالمال أو المهام أو التنين.',
      ],
      [
        'Set the date range for the page summaries. In Monthly Money, choose a month to compare spending, savings and the limit.',
        'اختار الفترة للملخّصات. بـ«المال شهريًا»، اختار شهر لتقارن الصرف والمدّخرات والحدّ.',
      ],
      [
        'Use the exact figures beside the chart and open the additional details for balances or upcoming tasks.',
        'شوف الأرقام حدّ الرسم وافتح التفاصيل للأرصدة أو المهام الجايي.',
      ],
    ],
  },
  {
    id: 'calendar',
    group: 'overview',
    needs: 'tasksOrMoney',
    title: ['Plan with Calendar', 'خطّط بالتقويم'],
    match: /calendar|schedule view|التقويم/u,
    where: overview('calendar'),
    steps: [
      [
        'Choose Calendar in Overview and use the month controls to find the date.',
        'اختار «التقويم» من «نظرة عامة» وروح عالشهر اللي بدّك ياه.',
      ],
      [
        'Select a visible task, bill or renewal to open the related workspace view. Check the due date before rescheduling.',
        'كبس عَ مهمة أو فاتورة أو تجديد لتفتح الصفحة المرتبطة فيها. تأكّد من التاريخ قبل ما تأجّل.',
      ],
    ],
  },
  {
    id: 'weekly',
    group: 'overview',
    needs: 'tasksOrMoney',
    title: ['Review your week', 'راجع أسبوعك'],
    match: /weekly review|review my week|المراجعة الاسبوعية|راجع اسبوع/u,
    where: overview('review'),
    steps: [
      [
        'Choose Weekly review in Overview and select the week you want to review.',
        'اختار «المراجعة الأسبوعية» من «نظرة عامة» وحدّد الأسبوع.',
      ],
      [
        'Compare the available task progress and money figures for that week. Use the category breakdown to see where spending went.',
        'قارن تقدّم المهام وأرقام المال المتاحة لهالأسبوع. افتح تفاصيل الفئات لتشوف وين راحت المصاري.',
      ],
    ],
  },
  {
    id: 'daily',
    group: 'overview',
    needs: 'tasks',
    title: [
      'Set priorities, use Focus and close the day',
      'حدّد أولوياتك واستعمل التركيز وسكّر نهارك',
    ],
    match:
      /top 3|focus mode|close (?:the|my) day|reopen.*day|daily plan|التركيز|اولويات|سكر.*نهار/u,
    where: overview(),
    steps: [
      [
        'Open Today’s daily tools. Put up to three tasks in Top 3.',
        'افتح أدوات اليوم وحطّ لحدّ تلات مهام بأولويات اليوم.',
      ],
      [
        'Open Focus, pick the task you want to work on, and use its timer and task controls.',
        'افتح «التركيز»، اختار المهمة واستعمل المؤقّت وأزرار المهمة.',
      ],
      [
        'When you close the day, choose which unfinished tasks move and where. Reopen Today if you need to adjust the plan.',
        'بس تسكّر النهار، اختار أي مهام بدّك تنقل ولوين. إذا بدّك تعدّل الخطّة، افتح اليوم من جديد.',
      ],
    ],
  },
  {
    id: 'inbox',
    group: 'overview',
    needs: 'tasks',
    title: ['Capture a thought and turn it into a task', 'سجّل فكرة وحوّلها لمهمّة'],
    match: /inbox|capture (?:a|my) (?:note|thought)|convert.*note|صندوق|حول.*ملاحظة/u,
    where: overview(),
    steps: [
      [
        'Open Today’s daily tools and write your thought in Notes.',
        'افتح أدوات اليوم واكتب فكرتك بالصندوق السريع.',
      ],
      [
        'Save the note. Use its convert action and pick a due date to create a task, or archive the note to clear it from the active notes.',
        'احفظ الملاحظة. حوّلها لمهمة واختار موعد، أو أرشفها إذا خلصت منها.',
      ],
    ],
  },
  {
    id: 'history',
    group: 'reports',
    needs: 'tasksOrMoney',
    title: ['Search History', 'فتّش بالسجل'],
    match: /history|completed task records|السجل/u,
    where: history(),
    steps: [
      [
        'Choose History in Reports and search by name, category or note.',
        'اختار «السجل» من «التقارير» وفتّش بالاسم أو الفئة أو الملاحظة.',
      ],
      [
        'Narrow the results by record type, category or dates to find a transaction or completed task you can access.',
        'ضيّق النتايج بالنوع أو الفئة أو التواريخ لتلاقي المعاملة أو المهمة المخلّصة.',
      ],
    ],
  },
  {
    id: 'expense',
    group: 'money',
    needs: 'money',
    title: ['Record an expense and choose a category', 'سجّل مصروف واختار فئة'],
    match:
      /add.*expense|(?:log|record).*(?:expense|purchase)|new expense|custom categor|choose a category|expense categor|ضيف مصروف|سجل مصروف|اختار فئة|تصنيف/u,
    where: money('transactions', 'add-expense'),
    video: 'record-money',
    steps: form(
      ['In Money → Transactions, open Expense.', 'من «المال» ← «المعاملات»، افتح «مصروف».'],
      'expense'
    ),
  },
  {
    id: 'usd-expense',
    group: 'money',
    needs: 'money',
    title: ['Pay in lira when you hold dollars', 'ادفع بالليرة إذا معك دولار'],
    match: mixedCurrencyQuestion,
    where: money('transactions', 'add-expense'),
    steps: [
      [
        'Open Expense and enter the original lira amount, or review a scanned receipt.',
        'افتح «مصروف» وحطّ المبلغ الأصلي بالليرة، أو راجع الإيصال اللي صوّرته.',
      ],
      [
        'When lira is short and dollars cover it, review the saved rate and the USD debit, then choose Pay from USD.',
        'إذا الليرة ما بتكفّي والدولار بيغطّي المصروف، راجع السعر ومبلغ الدولار وكبس «ادفع من الدولار».',
      ],
      [
        'Open History to see the original lira amount and what was deducted in USD.',
        'افتح «السجل» لتشوف المبلغ الأصلي بالليرة وقديش انخصم بالدولار.',
      ],
    ],
  },
  {
    id: 'refused-expense',
    group: 'money',
    needs: 'money',
    title: ['Why was my expense refused?', 'ليش انرفض مصروفي؟'],
    match: refusedExpenseQuestion,
    where: money('transactions', 'add-income'),
    steps: [
      [
        'Check your spending money in the currency you entered.',
        'تأكّد من المصاري المتاحة للصرف بالعملة اللي اخترتها.',
      ],
      [
        'If you haven’t recorded the money you already have, open Income to add it, then return to your expense.',
        'إذا بعدك ما سجّلت المصاري اللي معك، افتح «دخل» وسجّلها، وبعدين ارجع للمصروف.',
      ],
    ],
  },
  {
    id: 'income',
    group: 'money',
    needs: 'money',
    title: ['Record income and split savings', 'سجّل دخل وقسّم الادخار'],
    match: /income|salary|paycheck|دخل|راتب/u,
    where: money('transactions', 'add-income'),
    steps: form(
      ['Open Income under Money → Transactions.', 'افتح «دخل» من «المال» ← «المعاملات».'],
      'income'
    ),
  },
  {
    id: 'savings',
    group: 'money',
    needs: 'money',
    title: ['Add or withdraw savings you already have', 'ضيف مدّخرات موجودة أو اسحب منها'],
    match: /existing savings|withdraw|opening savings|مدخرات موجودة|اسحب.*مدخرات|سحب.*مدخرات/u,
    where: money('savings', 'add-savings'),
    steps: [
      [
        'In Money → Savings, choose Savings you already have to record money you already put aside.',
        'من «المال» ← «المدخرات»، اختار «مدخرات عندك من قبل» لتسجّل المصاري اللي موفّرها من قبل.',
      ],
      ...formGuideSteps.opening,
      [
        'Choose Withdraw savings to move money to spending. Enter the amount, currency, date and reason.',
        'اختار «اسحب من المدخرات» لتنقل مصاري للصرف. اكتب المبلغ والعملة والتاريخ والسبب.',
      ],
    ],
  },
  {
    id: 'receipt-edit',
    group: 'money',
    needs: 'money',
    title: ['Edit a saved receipt split', 'عدّل بند بإيصال محفوظ'],
    match:
      /(?:edit|change|rename|fix).*\b(?:split|receipt item)|(?:split|receipt item).*\b(?:edit|change|rename|fix)|(?:عدل|غير).*(?:بند|ايصال)|بند.*ايصال/u,
    where: history('edit-split'),
    video: 'receipt',
    steps: [
      [
        'Find the receipt in Reports → History and choose Edit transaction.',
        'لاقِ الإيصال بـ«التقارير» ← «السجل» وكبس «عدّل المعاملة».',
      ],
      [
        'Open Edit receipt items, change the item name or category, and save. Item amounts stay locked.',
        'افتح «عدّل بنود الإيصال»، غيّر الاسم أو الفئة واحفظ. المبالغ بتضلّ ثابتة.',
      ],
    ],
    unavailable: ['Add a split receipt first to try this.', 'سجّل إيصال مقسّم بالأوّل لتجرّب هالخطوة.'],
  },
  {
    id: 'receipt',
    group: 'money',
    needs: 'money',
    title: ['Scan and split a receipt', 'صوّر إيصال وقسّمه'],
    match: /receipt|vat|share the difference|ايصال|ضريبة|وزع الفرق/u,
    where: { ...overview('checkin', 'companion-launcher'), scan: true },
    video: 'receipt',
    steps: [
      [
        'Open Companion → Quick Add → Scan a receipt, then take or choose a photo while online.',
        'افتح المساعد ← «إضافة» ← «مسح إيصال» وصوّر الإيصال أو اختار صورة وإنت أونلاين.',
      ],
      [
        'Verify the shop, total and currency. Expand the category groups to check item names, amounts and categories.',
        'راجع المحل والمبلغ والعملة. افتح الفئات لتتأكّد من أسامي البنود ومبالغها وفئاتها.',
      ],
      [
        'Check tax, service and discount, then use Spread the difference across items if needed. Save after the split matches the total.',
        'راجع الضريبة والخدمة والحسم، ووزّع الفرق عالبنود إذا لازم. احفظ بس يتطابق المجموع.',
      ],
    ],
  },
  {
    id: 'review',
    group: 'money',
    needs: 'money',
    title: ['Work through Needs review', 'راجع المسودّات والمصاريف اللي بدها مراجعة'],
    match:
      /needs review|review queue|uncategorized|category later|receipt draft|مسودة.*ايصال|بحاجة الى مراجعة|قائمة المراجعة|بلا فئة/u,
    where: money('transactions'),
    steps: [
      [
        'In Money → Transactions, open Finish scanned receipt for unfinished scans on this browser or Needs review for expenses that still need a category.',
        'بـ«المال» ← «المعاملات»، افتح «كمّل الإيصالات المصوّرة» للمسودّات بهالمتصفّح، أو «بحاجة إلى مراجعة» للمصاريف اللي بعدها بلا فئة.',
      ],
      [
        'Open a row, confirm the category or finish the receipt form, then save. Discard a draft you no longer need.',
        'افتح السطر وأكّد الفئة أو كمّل نموذج الإيصال واحفظ. فيك تحذف المسودّة إذا ما عدت بحاجة إلها.',
      ],
    ],
  },
  {
    id: 'transactions',
    group: 'money',
    needs: 'money',
    title: ['Filter transactions and compare balances', 'رشّح المعاملات وقارن الأرصدة'],
    match:
      /filter.*transaction|search.*transaction|balances by currency|cash available|remaining.*budget|ارصدة العملات|الرصيد النقدي|فتش.*معاملة/u,
    where: money('transactions'),
    steps: [
      [
        'Open Money → Transactions and set the date range. Use search and the transaction type filter to find a record.',
        'افتح «المال» ← «المعاملات» وحدّد الفترة. استعمل البحث ونوع المعاملة لتلاقي السجل.',
      ],
      [
        'Use the currency summary to compare spending, savings and balances. Open the balance breakdown on Today to check where the numbers come from.',
        'استعمل ملخّص العملات لتقارن الإنفاق والمدّخرات والأرصدة. افتح تفاصيل الرصيد بصفحة اليوم لتعرف من وين إجت الأرقام.',
      ],
    ],
  },
  {
    id: 'reverse',
    group: 'money',
    needs: 'money',
    title: ['Correct a wrong amount or currency', 'صحّح مبلغ أو عملة غلط'],
    match:
      /revers|undo.*transaction|wrong.*(?:amount|currency)|(?:edit|correct|change|fix).*(?:amount|currency).*(?:transaction|expense)|(?:مبلغ|عملة).*غلط|اعكس.*معاملة/u,
    where: history(),
    steps: [
      [
        'Find the transaction in History, choose Cancel and re-enter and write a correction reason.',
        'لاقِ المعاملة بالسجل، اختار «ألغي وسجّل من جديد» واكتب السبب.',
      ],
      [
        'Confirm the reversal and record the corrected transaction with the right amount, currency and date.',
        'أكّد التراجع وسجّل المعاملة من جديد بالمبلغ والعملة والتاريخ الصح.',
      ],
    ],
  },
  {
    id: 'edit-transaction',
    group: 'money',
    needs: 'money',
    title: [
      'Edit a transaction name, date, category or note',
      'عدّل اسم معاملة أو تاريخها أو فئتها أو ملاحظتها',
    ],
    match:
      /(?:edit|rename|fix|change).*(?:transaction|expense|purchase|merchant|payee)|(?:transaction|expense).*(?:name|date|note|details)|wrong.*date|(?:عدل|غير).*(?:معاملة|مصروف)|تاريخ.*غلط/u,
    where: money('transactions'),
    steps: [
      [
        'Find the row in Money → Transactions and choose Edit transaction.',
        'لاقِ السطر بـ«المال» ← «المعاملات»، وكبس «عدّل المعاملة».',
      ],
      [
        'Change the name, date, category or note, then choose Save changes. For a wrong amount or currency, use the correction action in History.',
        'غيّر الاسم أو التاريخ أو الفئة أو الملاحظة واحفظ. إذا المبلغ أو العملة غلط، استعمل التصحيح بالسجل.',
      ],
    ],
  },
  {
    id: 'shortcut',
    group: 'money',
    needs: 'money',
    title: ['Save a reusable purchase and log it again', 'احفظ عنصر وسجّل شراءه من جديد'],
    match: /saved item|reusable|purchase shortcut|frequent item|عناصر|عملية متكررة/u,
    where: money('items', 'add-item'),
    steps: form(
      ['Open Money → Items and choose New item.', 'افتح «المال» ← «العناصر» وكبس «عنصر جديد».'],
      'item'
    ),
  },
  {
    id: 'budget',
    group: 'money',
    needs: 'money',
    title: ['Set a budget and read its alerts', 'حطّ ميزانية وافهم التنبيهات'],
    match: /budget|spending limit|ميزانية|حد الصرف/u,
    where: money('budgets', 'add-budget'),
    video: 'record-money',
    steps: [
      [
        'In Money → Budgets, choose New budget, enter the limit and dates, and optionally choose one category.',
        'من «المال» ← «الميزانيات»، اضغط «ميزانية جديدة» وحطّ الحدّ والتواريخ والفئة إذا بدّك.',
      ],
      [
        'Compare recorded spending with the limit. Check alerts on Money or Dashboard, and open the details if the alerts are collapsed.',
        'قارن المصاريف المسجّلة مع الحدّ. شوف التنبيهات بالمال أو بلوحة المعلومات، وافتح التفاصيل إذا كانت مسكّرة.',
      ],
    ],
  },
  {
    id: 'goals',
    group: 'money',
    needs: 'money',
    title: ['Create and fund a savings goal', 'اعمل هدف ادّخار وخصّصله مصاري'],
    match: /savings goal|fund.*goal|goal forecast|هدف.*ادخار|هدف توفير/u,
    where: money('goals', 'add-goal'),
    steps: [
      ...formGuideSteps.goal,
      [
        'Use Take back from goal to return money to unassigned savings, or enter a monthly plan to see the estimated goal date.',
        'استعمل «رجّع من الهدف» لترجّع المصاري للمدخرات غير المخصّصة، أو حطّ خطّة شهرية لتشوف الموعد التقديري.',
      ],
    ],
  },
  {
    id: 'subscriptions',
    group: 'money',
    needs: 'money',
    title: ['Track subscriptions and record renewals', 'تابع الاشتراكات وسجّل التجديد'],
    match: /subscription|renewal|recurring bill|اشتراك|تجديد/u,
    where: money('subscriptions', 'add-subscription'),
    steps: [
      [
        'Open Money → Subscriptions, choose Subscription, and save its usual charge, cycle and next date.',
        'افتح «المال» ← «الاشتراكات»، واضغط «اشتراك» واحفظ المبلغ المعتاد والدورة والموعد الجايي.',
      ],
      [
        'After paying, choose Record payment and enter the actual amount and currency. The next renewal moves by one cycle.',
        'بعد ما تدفع، كبس «سجّل الدفعة» واكتب المبلغ الحقيقي والعملة. التجديد بينتقل لدورة دفع جديدة.',
      ],
      [
        'Pause a subscription to stop active renewal tracking, or resume it when needed.',
        'وقّف الاشتراك مؤقّتًا ليطلع من متابعة التجديدات الفعّالة، ورجّعه بس تحتاجه.',
      ],
    ],
  },
  {
    id: 'task-details',
    group: 'tasks',
    needs: 'tasks',
    title: ['Change task details, repeats and subtasks', 'عدّل تفاصيل المهمة والتكرار والخطوات'],
    match:
      /subtask|repeat|recurring task|reschedul|task reminder|task priorit|task categor|تكرار|موعد.*المهمة|خطوات فرعية|تذكير.*مهمة/u,
    where: tasks(),
    steps: [
      [
        'Find the task in Tasks and open its details. Use the available controls to change its date, category, repeat or estimate.',
        'لاقِ المهمّة بـ«المهام» وافتح تفاصيلها. استعمل الخيارات لتغيّر الموعد أو الفئة أو التكرار أو الوقت التقديري.',
      ],
      [
        'Add checklist steps and tick them off as you go. For a new task, More options also lets you set a time, priority or email reminder.',
        'ضيف خطوات وعلّم عليها وحدة وحدة. بالمهمّة الجديدة، الخيارات الإضافية فيها وقت وأولوية وتذكير بالإيميل.',
      ],
    ],
  },
  {
    id: 'task-manage',
    group: 'tasks',
    needs: 'tasks',
    title: ['Find, complete, cancel or recover tasks', 'لاقِ مهامك وخلّصها أو الغِها ورجّعها'],
    match:
      /complet.*task|cancel.*task|recover.*task|restore.*task|reopen.*task|search.*task|filter.*task|الغ.*مهمة|استرجع.*مهمة|فتش.*مهام/u,
    where: tasks(),
    steps: [
      [
        'Find a task by its name, category or the All, Today, Pending and Completed filters.',
        'لاقِ مهمّتك بالاسم أو بالفئة، أو استعمل فلاتر الكلّ واليوم وقيد الانتظار والمكتملة.',
      ],
      [
        'Use the checkbox to complete or reopen a task. To recover a cancelled task, open Cancelled tasks in Today.',
        'علّم عالخانة لتخلّص المهمة أو تفتحها من جديد. إذا بدّك ترجّع مهمّة ملغاة، افتح «المهام الملغاة» بصفحة اليوم.',
      ],
    ],
  },
  {
    id: 'task',
    group: 'tasks',
    needs: 'tasks',
    title: ['Create a task', 'ضيف مهمّة'],
    match: /add.*task|create.*task|new task|ضيف.*مهمة|اضافة.*مهمة/u,
    where: tasks('add-task'),
    video: 'create-task',
    steps: form(['Open Tasks and select Add task.', 'افتح «المهام» وكبس «أضف مهمة».'], 'task'),
  },
  {
    id: 'report-email',
    group: 'reports',
    needs: 'tasksOrMoney',
    title: ['Receive report emails and set reminders', 'استلم التقارير بالإيميل واضبط التذكيرات'],
    match:
      /email report|report.*email|weekly email|monthly email|quiet hours|reminder email|تقرير.*ايميل|تقارير.*بريد|بريد.*تذكير/u,
    where: settings('profile-settings'),
    steps: [
      [
        'In Settings → Preferences, save your reminder email and set quiet hours if you use email reminders.',
        'من «الإعدادات» ← «التفضيلات»، احفظ إيميل التذكير وحدّد ساعات الهدوء إذا بتستعمل التذكيرات.',
      ],
      [
        'In a live workspace with email configured, enable Report emails. Money has a Sunday report, and the first of the month brings a recap for your available apps.',
        'بحساب فعلي مع إرسال الإيميل شغّال، فعّل تقارير البريد. تقرير المال بيجي الأحد، وبأوّل الشهر بيجي ملخّص للتطبيقات المتاحة إلك.',
      ],
    ],
  },
  {
    id: 'reports',
    group: 'reports',
    needs: 'tasksOrMoney',
    title: ['Read and export a report', 'اقرأ تقرير وصدّره'],
    match: /report|csv|insights|analytics|التقارير|تقرير|تصدير/u,
    where: reports,
    video: 'reports',
    steps: [
      [
        'On phones, tap More → Reports. Choose Money or Tasks according to your access, then set the overview period.',
        'عالتليفون، كبس «المزيد» ← «التقارير». اختار المال أو المهام حسب صلاحيتك وحدّد فترة الملخّص.',
      ],
      [
        'Open detailed reports, choose a report and date range, and choose a currency when offered.',
        'افتح التقارير التفصيلية واختار التقرير والفترة والعملة إذا الخيار موجود.',
      ],
      [
        'Choose Export CSV when the report has rows. If offered, Explain with AI requests an explanation for the selected report.',
        'إذا بالتقرير في سطور، كبس «صدّر بصيغة CSV». وإذا خيار الشرح بالذكاء الاصطناعي متاح، فيك تطلب شرح للتقرير المختار.',
      ],
    ],
  },
  {
    id: 'offline',
    group: 'device',
    needs: 'tasksOrMoney',
    title: ['Use Offline Capture and sync', 'سجّل بلا إنترنت وزامن سجلاتك'],
    match: /offline|sync|without internet|بلا انترنت|بدون انترنت|المزامنة|دون اتصال/u,
    where: { ...overview(), target: 'sync-status' },
    video: 'getting-started',
    steps: [
      [
        'Sign in online on this device first and open Sync in the top bar to check whether Offline Capture is ready.',
        'سجّل دخول أونلاين عهالجهاز بالأوّل وافتح المزامنة فوق لتتأكّد إنّو التسجيل بلا إنترنت جاهز.',
      ],
      [
        'When offline, save supported entries on this device. After reconnecting, open Sync to retry or fix an entry that needs review.',
        'وقت ينقطع النت، احفظ السجلات المدعومة عهالجهاز. بس يرجع، افتح المزامنة لتعيد المحاولة أو تصلّح السجل اللي بده مراجعة.',
      ],
      [
        'Keep using the same browser and account until the entries sync. Receipt scanning needs an online AI connection.',
        'ضلّك ع نفس المتصفّح والحساب لحدّ ما تخلص المزامنة. مسح الإيصالات بدّه نت واتصال بالذكاء الاصطناعي.',
      ],
    ],
  },
  {
    id: 'currency',
    group: 'device',
    needs: 'money',
    title: ['Set your home currency and exchange rates', 'اضبط عملتك الرئيسية وأسعار الصرف'],
    match: /currenc|exchange rate|عملة|عملات|سعر الصرف/u,
    where: settings('home-currency'),
    steps: form(
      [
        'Open Settings → Preferences → Your currencies.',
        'افتح «الإعدادات» ← «التفضيلات» ← «عملاتك».',
      ],
      'currency'
    ),
  },
  {
    id: 'appearance',
    group: 'device',
    title: ['Change language, theme or app color', 'غيّر اللغة أو المظهر أو لون التطبيق'],
    match:
      /theme|dark mode|light mode|palette|accent|app colou?r|language|arabic|الوضع|لون التطبيق|اللغة|المظهر/u,
    where: settings('appearance'),
    steps: [
      [
        'Use the language button in the top bar to switch English and Arabic.',
        'استعمل زرّ اللغة بالشريط فوق لتبدّل بين الإنكليزي والعربي.',
      ],
      [
        'In Settings → Workspace → Appearance, pick Light, Dark, or System and an app color. Choices apply immediately on this browser.',
        'من «الإعدادات» ← «مساحة العمل» ← «المظهر»، اختار فاتح أو داكن أو النظام ولون التطبيق. بيتطبّقوا دغري بهالمتصفّح.',
      ],
    ],
  },
  {
    id: 'companion',
    group: 'device',
    title: ['Use Companion chat, voice and saved drafts', 'استعمل محادثة المساعد والصوت والمسودّات'],
    match: /companion|chat history|voice|avatar|gemini|المساعد|محادث|الصوت/u,
    where: overview('checkin', 'companion-launcher'),
    video: 'getting-started',
    steps: [
      [
        'Open Companion and ask a question or use Quick Add. Review any record or edit draft in its form before saving.',
        'افتح المساعد واسأل سؤال أو استعمل «إضافة». راجع أي مسودّة تسجيل أو تعديل بالنموذج قبل الحفظ.',
      ],
      [
        'Use the voice control when available and Recent chats to reopen a saved conversation on this browser.',
        'استعمل الصوت إذا متاح، وافتح «آخر المحادثات» لترجع لمحادثة محفوظة بهالمتصفّح.',
      ],
      [
        'Change the look in Settings → Workspace → Companion look. Companion also has its own reply language and online AI preferences.',
        'غيّر الشكل من «الإعدادات» ← «مساحة العمل» ← «شكل المساعد». وفيك تضبط لغة الردّ وخيارات الذكاء الاصطناعي بالمساعد.',
      ],
    ],
  },
  {
    id: 'install',
    group: 'device',
    title: ['Install Yawmeh on your phone', 'ثبّت يومِه ع تلفونك'],
    match: /install|home screen|تثبيت|ثبت|الشاشة الرئيسية/u,
    where: settings(),
    steps: [
      [
        'Open Settings → Workspace and find the installation card. Use Install app when your browser offers it.',
        'افتح «الإعدادات» ← «مساحة العمل» ولاقِ بطاقة التثبيت. كبس «ثبّت التطبيق» إذا المتصفّح بيدعمها.',
      ],
      [
        'On iPhone or iPad, open yawmeh.me in Safari, tap Share, and choose Add to Home Screen.',
        'عالآيفون أو الآيباد، افتح yawmeh.me بسفاري، كبس مشاركة واختار إضافة إلى الشاشة الرئيسية.',
      ],
    ],
  },
  {
    id: 'account',
    group: 'device',
    title: ['Sign up, sign in and recover your password', 'اعمل حساب وسجّل دخول واسترجع كلمة السرّ'],
    match:
      /sign ?up|sign ?in|login|register|forgot.*password|reset.*password|google sign|verification.*email|تسجيل الدخول|انشاء حساب|نسيت|استرجع.*كلمة/u,
    steps: [
      [
        'On sign-in, choose Create an account. Check the verification email and wait for the workspace owner to activate access when shown.',
        'من صفحة الدخول، كبس «أنشئ حساب». افتح إيميل التحقّق وانطر تفعيل المسؤول إذا طلب منك.',
      ],
      [
        'Sign in with your email and password, or continue with Google where offered. If you already have an account and Google asks you to use your password, sign in with that password.',
        'سجّل بإيميلك وكلمة السرّ، أو مع Google إذا متاح. إذا عندك حساب وطلب منك كلمة السرّ، استعملها للدخول.',
      ],
      [
        'If you cannot sign in, use Forgot password on the sign-in page and follow the reset email.',
        'إذا ما قدرت تفوت، استعمل «نسيت كلمة السرّ» من صفحة الدخول واتّبع إيميل الاسترجاع.',
      ],
    ],
  },
  {
    id: 'contact-team',
    group: 'device',
    title: ['Contact the team', 'تواصل مع الفريق'],
    match: /contact (?:us|support|the team|the owner)|human support|تواصل مع|احكي مع الباقر/u,
    link: { path: '/contact', title: ['Contact us', 'تواصل معنا'] },
    steps: [
      [
        'Open Help & contact in the workspace, or use the public Contact page to reach Al-Baqer.',
        'افتح «المساعدة والتواصل» من مساحة العمل، أو تواصل مع الباقر من صفحة التواصل العامّة.',
      ],
      [
        'Choose what you need help with and include the email address where you want a reply.',
        'اختار شو بدّك مساعدة فيه، وحطّ الإيميل اللي بدّك يوصلك الردّ عليه.',
      ],
    ],
  },
  {
    id: 'security',
    group: 'device',
    title: [
      'Change your password, manage devices or export data',
      'غيّر كلمة السرّ وأدر الأجهزة أو صدّر بياناتك',
    ],
    match:
      /password|sessions?|sign out|trusted device|export.*(?:data|json)|profile|كلمة السر|الاجهزة|تسجيل الخروج|تصدير.*البيانات/u,
    where: settings(),
    steps: [
      [
        'Open Settings → Account and devices for the password form, sessions and sign-out.',
        'افتح «الإعدادات» ← «الحساب والأجهزة» لتغيّر كلمة السرّ أو تدير جلساتك أو تسجّل خروج.',
      ],
      [
        'Review active sessions and sign out a device you no longer use. Keep Remember this device for a browser you trust.',
        'راجع الجلسات الفعّالة وسجّل خروج أي جهاز ما عدت تستعمله. خلّي «تذكّر هالجهاز» بس لمتصفّح بتوثق فيه.',
      ],
      [
        'Use Export my data to download your accessible records as JSON. Change your name or reminder details under Profile and notifications.',
        'استعمل «صدّر بياناتي» لتنزّل السجلات المتاحة بصيغة JSON. غيّر اسمك أو تفاصيل التذكير من الملف الشخصي والتنبيهات.',
      ],
    ],
  },
  {
    id: 'admin',
    group: 'admin',
    needs: 'admin',
    title: ['Manage users, access and setup', 'أدر المستخدمين والصلاحيات والإعداد'],
    match:
      /admin|owner dashboard|user access|activate.*account|disable.*account|permissions|صلاحيات|فعل.*حساب|ادارة المستخدمين/u,
    where: { page: 'users' },
    steps: [
      [
        'Open Users & access as the owner and find the account. Review its status and verification before editing access.',
        'افتح «المستخدمين والصلاحيات» كمسؤول ولاقِ الحساب. راجع حالته والتحقّق قبل تعديل الصلاحيات.',
      ],
      [
        'Choose available apps and the access period, then save. Use the owner controls for account activation, disabling, or password reset as needed.',
        'حدّد التطبيقات ومدة الوصول واحفظ. استعمل خيارات المسؤول للتفعيل أو الإيقاف أو إعادة ضبط كلمة السرّ وقت الحاجة.',
      ],
      [
        'Use Setup status in Settings to check database and integration readiness.',
        'من «الإعدادات»، شوف «حالة الإعداد» لتتأكّد من قاعدة البيانات والخدمات.',
      ],
    ],
  },
];

export function canUseWorkspaceGuide(guide, user) {
  const { needs } = guide;
  if (needs === 'admin') return user.role === 'admin';
  if (needs === 'tasksOrMoney') return hasAccess(user, 'tasks') || hasAccess(user, 'money');
  return !needs || hasAccess(user, needs);
}

export const normalizeGuideText = (text) =>
  text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[أإآ]/g, 'ا')
    .replace(/[\u064b-\u065f\u0670]/g, '')
    .trim();

export function requestsWorkspaceGuides(question) {
  return /^(?:show me (?:the )?(?:guides|step[ -]by[ -]step)|step[ -]by[ -]step(?: guides?)?|(?:where are |browse |show )?(?:all )?(?:workspace )?guides|help me learn|خليني اتعلم|كيف استعمل(?: الموقع| التطبيق| يومه)?|كل الادلة|(?:فرجيني|علمني) خطوة بخطوة)[?!؟.]*$/u.test(
    normalizeGuideText(question)
  );
}

export function matchWorkspaceGuide(question) {
  const query = normalizeGuideText(question);
  if (
    mixedCurrencyQuestion.test(query) &&
    /^(?:how|can i (?!afford\b)|why|كيف|فيني|ليش)\b|^(?:كيف|فيني|ليش)\s/u.test(query)
  )
    return workspaceGuides.find((guide) => guide.id === 'usd-expense');
  if (refusedExpenseQuestion.test(query))
    return workspaceGuides.find((guide) => guide.id === 'refused-expense');
  if (existingSavingsQuestion.test(query) && /^(?:what|how|شو|كيف)(?:\s|$)/u.test(query))
    return workspaceGuides.find((guide) => guide.id === 'savings');
  if (
    !/^(?:how (?:do|can|should|to|does|would)\b|where\b|what (?:is|does) (?:the )?(?:safe to spend|cash available|left this month)\b|can i (?!afford\b)|show me how\b|walk me through\b|teach me\b|guide (?:me|for)\b|steps? (?:to|for)\b|(?:كيف|وين|شو يعني|علمني|فرجيني|خطوات)(?:\s|$)|(?:kif|wein|wen)\b)/u.test(
      query
    )
  )
    return null;
  const priority = [
    'receipt-edit',
    'review',
    'reverse',
    'edit-transaction',
    'report-email',
    'account',
    'security',
    'task-details',
    'task-manage',
    'offline',
    'install',
    'admin',
    'appearance',
    'subscriptions',
  ];
  return (
    priority
      .map((id) => workspaceGuides.find((guide) => guide.id === id))
      .find((guide) => guide.match.test(query)) ||
    workspaceGuides.find((guide) => guide.match.test(query)) ||
    null
  );
}
