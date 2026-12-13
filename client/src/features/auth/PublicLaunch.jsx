import React, { useEffect, useState } from 'react';
import {
  ArrowDown,
  Check,
  Circle,
  Languages,
  ListTodo,
  LockKeyhole,
  ReceiptText,
  WifiOff,
} from 'lucide-react';
import { publicLandingText } from './public-landing-text.js';
import { GuideVideo } from '../demo/GuideVideo.jsx';
import { setManifestLanguage } from '../../lib/manifest-language.js';
import './public-launch.css';

import { ContactPage, contactEmail } from './ContactPage.jsx';
import { contactMetadata } from '../../../../shared/contact.js';
function LegalContact() {
  return (
    <a href={'mailto:' + contactEmail}>
      <bdi>{contactEmail}</bdi>
    </a>
  );
}

export function publicLanguage() {
  const query = new URLSearchParams(location.search).get('lang');
  if (query === 'ar' || query === 'en') {
    try {
      localStorage.setItem('yawmeh:public-language', query);
    } catch {}
    return query;
  }
  try {
    return localStorage.getItem('yawmeh:public-language') === 'ar' ? 'ar' : 'en';
  } catch {
    return 'en';
  }
}
export function usePublicLanguage(active = true) {
  const language = publicLanguage();
  useEffect(() => {
    if (!active) return;
    document.documentElement.lang = language;
    document.documentElement.dir = language === 'ar' ? 'rtl' : 'ltr';
    setManifestLanguage(language);
  }, [active, language]);
  return language;
}
export function LegalLinks({ language }) {
  const ar = language === 'ar';
  return (
    <div className="launch-links">
      <a href={'/privacy?lang=' + language}>{ar ? 'الخصوصيّة' : 'Privacy policy'}</a>
      <a href={'/terms?lang=' + language}>{ar ? 'الشروط' : 'Terms of use'}</a>
      <a href={'/contact?lang=' + language}>{ar ? 'تواصل معنا' : 'Contact us'}</a>
    </div>
  );
}
const privacy = [
  [
    'Contact messages',
    'رسائل التواصل',
    'If you use the contact form, we store your name, email, topic and message so the owner can reply. Messages sent from your workspace are linked to your account. If you include technical context, we store the page name, build date and language.',
    'إذا استعملت نموذج التواصل، منخزّن اسمك وإيميلك والموضوع والرسالة حتى يقدر صاحب التطبيق يردّ عليك. منربط الرسائل اللي بتبعتها من مساحة العمل بحسابك. إذا اخترت تضمّن تفاصيل تقنيّة، منحفظ اسم الصفحة وتاريخ النسخة واللغة.',
  ],
  [
    'What Yawmeh stores',
    'شو بيخزّن يومِه',
    'We store your name, email, login details and activity, transactions (including split items and category names), budgets, savings, subscriptions, tasks and planning records, and your preferences.',
    'منخزّن اسمك وإيميلك ومعلومات ونشاط تسجيل الدخول، وحركات المصاري وتفاصيل تقسيمها والفئات، والميزانيات والتوفير والاشتراكات والمهمّات والتخطيط وتفضيلاتك.',
  ],
  [
    'Receipt scanning and Companion AI',
    'مسح الإيصالات والرفيق',
    'When you scan a receipt, its photo and available category names are sent to Google Gemini to read the items and suggest categories. Yawmeh does not retain the original receipt photo on its server. If you save the result, the extracted details become part of your transaction. Optional AI reports send report figures and dates to Gemini. Private report labels and record titles stay in Yawmeh. Google processes requests under its own terms. If you rate a report, we save your vote and its report ID with your account.',
    'لما تمسح إيصال، منبعت الصورة وأسامي الفئات المتاحة لـ Google Gemini ليقرا الأغراض ويقترح فئات. يومِه ما بيحتفظ بصورة الإيصال عالسيرفر. إذا حفظت النتيجة، التفاصيل بتصير جزء من الحركة. التقارير الاختياريّة بالذكاء الاصطناعي بتبعت أرقام وتواريخ لـ Gemini. أسامي السجلّات والتسميات الخاصّة بتضلّ بيومِه. Google بيعالج الطلبات حسب شروطه. إذا قيّمت تقرير، منحفظ رأيك ومعرّف التقرير مع حسابك.',
  ],
  [
    'Google and emails',
    'Google والإيميلات',
    'Google sign-in provides your Google account identifier, name and email. We send account and security emails, and send reports if you enable them.',
    'لما تسجّل دخول مع Google، مناخد معرّف حسابك واسمك وإيميلك. منبعت إيميلات للحساب والأمان، وتقارير إذا فعّلتها.',
  ],
  [
    'Signup protection',
    'حماية التسجيل',
    'To prevent spam sign-ups, we keep scrambled versions of your network address and a random device ID for up to 30 days. A signed cookie remembers that device ID. Cloudflare Turnstile may check that you’re human during signup or when you request another verification email.',
    'لنمنع التسجيلات المزعجة، منحفظ بصمة مموّهة لعنوان شبكتك ولمعرّف عشوائي لجهازك لمدّة أقصاها ٣٠ يوم. كوكي موقّع بيتذكّر معرّف الجهاز. ممكن Cloudflare Turnstile يتأكّد إنّك مش روبوت وقت التسجيل أو إذا طلبت إيميل تأكيد جديد.',
  ],
  [
    'Cookies and offline storage',
    'الكوكيز والحفظ بلا إنترنت',
    'A session cookie keeps you signed in. Browser storage remembers preferences, guide progress and records queued for offline sync. Browser storage belongs to that device.',
    'كوكي الجلسة بيخلّيك مسجّل دخول. المتصفّح بيحفظ التفضيلات وتقدّم الدليل والسجلّات الناطرة المزامنة. هالحفظ بيكون عهالجهاز.',
  ],
  [
    'Export and deletion',
    'التصدير والحذف',
    'Export your data or delete your member account from Settings. Deletion removes your workspace data and revokes active sessions. Encrypted or restricted backups may retain a copy during the backup retention window. Clear browser storage on any other shared device you used. For questions about the owner account or other data requests, email',
    'فيك تصدّر بياناتك أو تحذف حساب العضو من الإعدادات. الحذف بيشيل بيانات مساحتك وبيسكّر الجلسات المفتوحة. نسخة من البيانات ممكن تضلّ بالنسخ الاحتياطيّة المحميّة خلال فترة الاحتفاظ. امسح بيانات المتصفّح من أي جهاز مشترك تاني استعملته. للحساب المالك أو أي طلب بخصوص بياناتك، راسل',
    true,
  ],
];
const terms = [
  [
    'Your workspace',
    'مساحتك',
    'Yawmeh is a personal money and task organizer operated by Yawmeh. Access may require email verification and owner approval. You are responsible for keeping your account secure.',
    'يومِه تطبيق لتنظيم المصاري والمهمّات الشخصيّة من Yawmeh. الدخول ممكن يحتاج تأكيد الإيميل وموافقة المسؤول. إنت مسؤول عن حماية حسابك.',
  ],
  [
    'Review what you save',
    'راجع التفاصيل قبل الحفظ',
    'Check receipt suggestions, amounts, currency conversions and Companion replies before relying on them. Yawmeh provides tracking tools and general suggestions. Consult a qualified professional for financial advice.',
    'راجع اقتراحات الإيصال والمبالغ وتحويل العملة وردود الرفيق قبل ما تعتمد عليها. يومِه بيساعدك بالتنظيم وبيعطيك اقتراحات عامّة. للاستشارة الماليّة، راجع اختصاصيّ.',
  ],
  [
    'Access and your data',
    'الدخول وبياناتك',
    'Keep a copy of important records. You can export your records or request deletion through Settings. For questions about the service, email',
    'خلّي عندك نسخة من السجلّات المهمّة. فيك تصدّر سجلاتك أو تطلب الحذف من الإعدادات. إذا عندك سؤال، راسل',
    true,
  ],
];
export function PublicLaunch({ page = 'home', language }) {
  const [contactTopic, setContactTopic] = useState(() =>
    page === 'contact' && location.hash === '#project' ? 'project' : null
  );
  const ar = language === 'ar',
    t = (en, ara) => (ar ? ara : en);
  const next = ar ? 'en' : 'ar',
    url = '/' + page;
  const legal = page === 'privacy' ? privacy : terms;
  useEffect(() => {
    if (page !== 'contact') return;
    const { title, description } = contactMetadata[language];
    document.title = title;
    document.querySelector('meta[name="description"]')?.setAttribute('content', description);
  }, [page, language]);
  if (page === 'home') return <LandingPage language={language} />;
  return (
    <main className="public-launch">
      <header className="launch-header">
        <a className="brand" href={'/?lang=' + language}>
          <img
            src="/branding/yawmeh-watch-64.webp"
            width="40"
            height="40"
            alt=""
            decoding="async"
          />
          {t('Yawmeh', 'يومِه')}
        </a>
        <div className="launch-header-actions">
          <a
            className="launch-language secondary"
            href={url + '?lang=' + next + (contactTopic === 'project' ? '#project' : '')}
            lang={next}
          >
            {ar ? 'English' : 'العربيّة'}
          </a>
        </div>
      </header>
      {page === 'contact' ? (
        <ContactPage language={language} topic={contactTopic} setTopic={setContactTopic} />
      ) : (
        <article className="launch-legal">
          <h1>
            {page === 'privacy'
              ? t('Privacy policy', 'سياسة الخصوصيّة')
              : t('Terms of use', 'شروط الاستعمال')}
          </h1>
          <p role="note">
            {t('Draft, to be reviewed', 'مسوّدة للمراجعة')} · Yawmeh · <LegalContact />
          </p>
          {legal.map(([en, ara, body, bodyAr, contact]) => (
            <section key={en}>
              <h2>{t(en, ara)}</h2>
              <p>
                {t(body, bodyAr)}
                {contact && (
                  <>
                    {' '}
                    <LegalContact />.
                  </>
                )}
              </p>
            </section>
          ))}
        </article>
      )}
      <footer>
        <LegalLinks language={language} />
        {page === 'contact' && (
          <a className="launch-credit" href="#project" onClick={() => setContactTopic('project')}>
            {t('Built by Al-Baqer · Hire me', 'من شغل الباقر · اشتغل معي')}
          </a>
        )}
      </footer>
    </main>
  );
}

const exampleRate = 89_500;
const exampleLira = 450_000;
const receiptFood = 14;
const receiptHome = 9.5;
const receiptTotal = receiptFood + receiptHome;
const spentLira = receiptTotal * exampleRate + exampleLira;
const spentDollars = spentLira / exampleRate;
const exampleBudget = 40;
const decimal = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
const dollars = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const money = (amount, currency = 'USD') =>
  currency === 'LBP' ? decimal.format(amount) + ' LBP' : dollars.format(amount);

function SampleMoney({ amount, currency }) {
  return (
    <bdi dir="ltr" className="landing-money">
      {money(amount, currency)}
    </bdi>
  );
}

function LandingBrand({ language, label }) {
  return (
    <a className="landing-brand" href={'/?lang=' + language}>
      <img src="/branding/yawmeh-watch-64.webp" width="36" height="36" alt="" decoding="async" />
      {label}
    </a>
  );
}

function WatchDial() {
  return (
    <svg className="landing-dial" viewBox="0 0 240 240" fill="none" aria-hidden="true">
      <g stroke="currentColor" strokeWidth="1">
        <circle cx="120" cy="120" r="116" />
        <circle cx="120" cy="120" r="99" />
        <circle cx="120" cy="120" r="77" strokeDasharray="1 9.08" strokeWidth="3" />
        <path d="M120 12v13m108 95h-13m-95 108v-13M12 120h13" />
        <path className="landing-dial-hand" d="M120 52v79" strokeWidth="2" />
        <circle cx="120" cy="120" r="4" fill="currentColor" />
      </g>
    </svg>
  );
}

function TodayPreview({ text }) {
  const activity = [
    [text.lunch, receiptFood, 'USD'],
    [text.home, receiptHome, 'USD'],
    [text.ride, exampleLira, 'LBP'],
  ];
  return (
    <figure className="landing-preview" aria-label={text.sampleToday}>
      <div className="landing-phone">
        <div className="landing-phone-top">
          <strong>{text.today}</strong>
          <img src="/branding/yawmeh-watch-64.webp" width="24" height="24" alt="" />
        </div>
        <div className="landing-phone-spent">
          <span>{text.spent}</span>
          <strong>
            <SampleMoney amount={spentDollars} />
          </strong>
          <span className="landing-meter" aria-hidden="true">
            <i style={{ '--meter': (spentDollars / exampleBudget) * 100 + '%' }} />
          </span>
          <small>
            <SampleMoney amount={exampleBudget} /> {text.budget}
          </small>
        </div>
        <div className="landing-phone-list">
          <strong>{text.recent}</strong>
          <ul>
            {activity.map(([label, amount, currency]) => (
              <li key={label}>
                <span>{label}</span>
                <SampleMoney amount={amount} currency={currency} />
              </li>
            ))}
          </ul>
        </div>
        <div className="landing-phone-task">
          <ListTodo size={17} aria-hidden="true" />
          <div>
            <small>{text.nextTask}</small>
            <strong>{text.callPharmacy}</strong>
          </div>
          <span>{text.tomorrow}</span>
        </div>
      </div>
      <div className="landing-chip landing-chip-receipt" aria-hidden="true">
        <ReceiptText size={16} />
        <span>
          <strong>{text.split}</strong>
          <small>
            {text.food} <SampleMoney amount={receiptFood} /> · {text.home}{' '}
            <SampleMoney amount={receiptHome} />
          </small>
        </span>
      </div>
      <div className="landing-chip landing-chip-rate" aria-hidden="true" dir="ltr">
        {money(exampleLira, 'LBP')} = {money(exampleLira / exampleRate)}
      </div>
      <div className="landing-chip landing-chip-chat" aria-hidden="true">
        <span lang="ar" dir="rtl">
          {publicLandingText.ar.paid}
        </span>
      </div>
    </figure>
  );
}

function ReceiptPreview({ text }) {
  return (
    <div className="landing-receipt-preview">
      <div className="landing-receipt-paper">
        <ReceiptText size={19} aria-hidden="true" />
        <span>{text.sampleReceipt}</span>
        <strong>
          <SampleMoney amount={receiptTotal} />
        </strong>
      </div>
      <div className="landing-category-bars">
        {[
          [text.food, receiptFood],
          [text.home, receiptHome],
        ].map(([name, amount]) => (
          <div key={name}>
            <p>
              <span>{name}</span>
              <SampleMoney amount={amount} />
            </p>
            <div className="landing-meter" aria-hidden="true">
              <i style={{ '--meter': (amount / receiptTotal) * 100 + '%' }} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function CurrencyPreview({ text }) {
  const [currency, setCurrency] = useState('USD');
  return (
    <article className="landing-feature landing-feature-currency">
      <h3>{text.dollarsTitle}</h3>
      <p>{text.dollarsDescription}</p>
      <div
        className="landing-currency-picker"
        role="group"
        aria-label={text.displayCurrency}
        dir="ltr"
      >
        {['USD', 'LBP'].map((option) => (
          <button
            type="button"
            key={option}
            aria-pressed={currency === option}
            onClick={() => setCurrency(option)}
          >
            {option}
          </button>
        ))}
      </div>
      <div className="landing-currency-value" aria-live="polite">
        <span>{text.sampleTotal}</span>
        <strong>
          <SampleMoney amount={currency === 'USD' ? spentDollars : spentLira} currency={currency} />
        </strong>
      </div>
      <p className="landing-currency-rate">
        {text.rate} <bdi dir="ltr">1 USD = {money(exampleRate, 'LBP')}</bdi>
      </p>
    </article>
  );
}

function CompanionPreview({ text }) {
  const [example, setExample] = useState({ phase: 3, played: false });
  const { phase, played } = example;

  useEffect(() => {
    if (phase === 3) return;
    const timer = setTimeout(() => setExample({ phase: phase + 1, played: true }), 420);
    return () => clearTimeout(timer);
  }, [phase]);

  function play() {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    setExample({ phase: reduced ? 3 : 0, played: true });
  }

  return (
    <article className="landing-feature landing-feature-companion">
      <div className="landing-feature-top">
        <h3>{text.companionTitle}</h3>
        <button
          type="button"
          className="landing-play"
          onClick={play}
          disabled={phase < 3}
          aria-controls="landing-companion-example"
        >
          {phase < 3 ? text.playing : played ? text.replay : text.play}
        </button>
      </div>
      <p>{text.companionDescription}</p>
      <div className="landing-conversation" id="landing-companion-example">
        <p className="landing-chat-user" data-visible={phase >= 1}>
          {text.paid}
        </p>
        <p className="landing-chat-reply" data-visible={phase >= 2}>
          {text.companionReply}
        </p>
        <div className="landing-chat-draft" data-visible={phase >= 3}>
          <span>
            <ReceiptText size={16} aria-hidden="true" /> {text.exampleDraft}
          </span>
          <strong>
            <SampleMoney amount={receiptFood} />
          </strong>
        </div>
      </div>
      <div className="landing-sr" aria-live="polite">
        {played && phase === 3 ? text.draftReady : ''}
      </div>
    </article>
  );
}

function LandingTour({ language, text }) {
  const [open, setOpen] = useState(false);
  return (
    <details className="landing-tour" onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>{text.guide}</summary>
      {open && (
        <div className="landing-tour-media">
          <GuideVideo id="getting-started" language={language} />
          <img
            src={'/guides/receipt.' + language + '.webp'}
            width="390"
            height="820"
            alt={text.receiptPreview}
            loading="lazy"
            decoding="async"
          />
        </div>
      )}
    </details>
  );
}

function LandingPage({ language }) {
  const text = publicLandingText[language];
  const next = language === 'ar' ? 'en' : 'ar';
  const signIn = '/sign-in?lang=' + language;
  const start = '/sign-in?request=1&lang=' + language;
  const contact = '/contact?lang=' + language;
  const benefitIcons = [Languages, WifiOff, LockKeyhole];
  return (
    <main className="landing-page">
      <div className="landing-dark">
        <header className="landing-nav landing-bound">
          <LandingBrand language={language} label={text.brand} />
          <nav aria-label={text.navigation} className="landing-nav-pages">
            <a href="#features">{text.features}</a>
            <a href="#how">{text.how}</a>
            <a href={contact}>{text.contact}</a>
          </nav>
          <div className="landing-nav-actions">
            <a className="launch-language" href={'/?lang=' + next} lang={next}>
              {text.switchLanguage}
            </a>
            <a href={signIn}>{text.signIn}</a>
            <a className="landing-button landing-button-primary" href={start}>
              {text.start}
            </a>
          </div>
        </header>
        <section className="launch-hero landing-bound" aria-labelledby="landing-title">
          <WatchDial />
          <div className="landing-hero-copy">
            <p className="landing-launch-note">
              <i aria-hidden="true" /> {text.launch}
            </p>
            <h1 id="landing-title">
              {text.heroFirst}
              <span>{text.heroSecond}</span>
            </h1>
            <p className="landing-hero-description">{text.heroDescription}</p>
            <div className="landing-hero-actions">
              <a className="landing-button landing-button-primary" href={start}>
                {text.start}
              </a>
              <a className="landing-button landing-button-ghost" href="#how">
                {text.seeHow}
                <ArrowDown size={17} aria-hidden="true" />
              </a>
            </div>
            <ul className="landing-trust">
              {text.trust.map((item) => (
                <li key={item}>
                  <Check size={15} aria-hidden="true" /> {item}
                </li>
              ))}
            </ul>
          </div>
          <TodayPreview text={text} />
        </section>
      </div>
      <div className="landing-marquee" aria-hidden="true" dir="ltr">
        <div className="landing-marquee-track">
          {[0, 1].map((group) => (
            <div className="landing-marquee-line" key={group}>
              {publicLandingText.en.phrases.map((phrase, i) => (
                <React.Fragment key={phrase}>
                  <span>{phrase}</span>
                  <i />
                  <span dir="rtl" lang="ar">
                    {publicLandingText.ar.phrases[i]}
                  </span>
                  <i />
                </React.Fragment>
              ))}
            </div>
          ))}
        </div>
      </div>
      <section
        id="features"
        className="landing-section landing-bound"
        aria-labelledby="landing-features-title"
      >
        <h2 id="landing-features-title">{text.featuresTitle}</h2>
        <div className="landing-bento">
          <article className="landing-feature landing-feature-receipt">
            <h3>{text.receiptTitle}</h3>
            <p>{text.receiptDescription}</p>
            <ReceiptPreview text={text} />
          </article>
          <CurrencyPreview text={text} />
          <article className="landing-feature landing-feature-day">
            <h3>{text.dayTitle}</h3>
            <p>{text.dayDescription}</p>
            <ul className="landing-sample-tasks">
              {text.tasks.map((task, i) => (
                <li key={task}>
                  {i === 0 ? (
                    <Check size={17} aria-hidden="true" />
                  ) : (
                    <Circle size={17} aria-hidden="true" />
                  )}
                  <span>{task}</span>
                  <small>{i === 0 ? text.taskDone : text.taskPending}</small>
                </li>
              ))}
            </ul>
          </article>
          <CompanionPreview text={text} />
        </div>
        <div className="landing-benefits">
          {text.benefits.map(([title, body], i) => {
            const Icon = benefitIcons[i];
            return (
              <article key={title}>
                <Icon size={22} aria-hidden="true" />
                <h3>{title}</h3>
                <p>{body}</p>
              </article>
            );
          })}
        </div>
      </section>
      <section
        id="how"
        className="landing-section landing-how landing-bound"
        aria-labelledby="landing-how-title"
      >
        <h2 id="landing-how-title">{text.how}</h2>
        <ol className="landing-steps">
          {text.steps.map(([title, body], i) => (
            <li key={title}>
              <span aria-hidden="true">
                <bdi dir="ltr">{String(i + 1).padStart(2, '0')}</bdi>
              </span>
              <h3>{title}</h3>
              <p>{body}</p>
            </li>
          ))}
        </ol>
        <LandingTour language={language} text={text} />
      </section>
      <div className="landing-bound">
        <section className="landing-final">
          <h2>{text.finalTitle}</h2>
          <div className="landing-hero-actions">
            <a className="landing-button landing-button-primary" href={start}>
              {text.start}
            </a>
            <a className="landing-button landing-button-ghost" href={signIn}>
              {text.signIn}
            </a>
          </div>
        </section>
        <section hidden aria-label={text.pricingPlaceholder}>
          {text.pricingPlaceholder}
        </section>
        <footer className="landing-footer">
          <LandingBrand language={language} label={text.brand} />
          <div className="landing-footer-links">
            <a href={'/privacy?lang=' + language}>{text.privacy}</a>
            <a href={'/terms?lang=' + language}>{text.terms}</a>
            <a href={contact}>{text.contact}</a>
            <a href={contact + '#project'}>{text.hire}</a>
          </div>
        </footer>
      </div>
    </main>
  );
}
