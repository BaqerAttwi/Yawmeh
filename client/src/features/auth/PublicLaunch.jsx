import React, { useEffect } from 'react';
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
    'If you use the contact form, we store your name, email, topic and message so the owner can reply.',
    'إذا استعملت نموذج التواصل، منخزّن اسمك وإيميلك والموضوع والرسالة حتى يقدر صاحب التطبيق يردّ عليك.',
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
    'When you scan a receipt, its photo and available category names are sent to Google Gemini to read the items and suggest categories. Yawmeh does not retain the original receipt photo on its server. If you save the result, the extracted details become part of your transaction. Google processes requests under its own terms. Some optional Companion requests also send report signals or selected record details to Gemini.',
    'لما تمسح إيصال، منبعت الصورة وأسماء الفئات المتاحة لـ Google Gemini ليقرا الأغراض ويقترح فئات. يومِه ما بيحتفظ بصورة الإيصال عالسيرفر. إذا حفظت النتيجة، التفاصيل بتصير جزء من الحركة. Google بيعالج الطلبات حسب شروطه. بعض طلبات الرفيق الاختياريّة كمان بتبعت مؤشّرات من التقارير أو تفاصيل مختارة من سجلاتك لـ Gemini.',
  ],
  [
    'Google and emails',
    'Google والإيميلات',
    'Google sign-in provides your Google account identifier, name and email. We send account and security emails, and send reports if you enable them.',
    'لما تسجّل دخول مع Google، مناخد معرّف حسابك واسمك وإيميلك. منبعت إيميلات للحساب والأمان، وتقارير إذا فعّلتها.',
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
export function PublicLaunch({ page = 'home', language, signupMode = 'approval' }) {
  const ar = language === 'ar',
    t = (en, ara) => (ar ? ara : en);
  const next = ar ? 'en' : 'ar',
    url = page === 'home' ? '/' : '/' + page;
  const legal = page === 'privacy' ? privacy : terms;
  useEffect(() => {
    if (page !== 'contact') return;
    const { title, description } = contactMetadata[language];
    document.title = title;
    document.querySelector('meta[name="description"]')?.setAttribute('content', description);
  }, [page, language]);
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
          {page === 'home' && (
            <a className="launch-contact-link" href={'/contact?lang=' + language}>
              {t('Contact us', 'تواصل معنا')}
            </a>
          )}
          <a className="launch-language secondary" href={url + '?lang=' + next} lang={next}>
            {ar ? 'English' : 'العربيّة'}
          </a>
        </div>
      </header>
      {page === 'home' ? (
        <>
          <section className="launch-hero">
            <div>
              <h1>{t('Your money and tasks, one calm place', 'مصرياتك ومهمّاتك، بمحلّ واحد')}</h1>
              <div className="launch-links">
                <a className="primary" href={'/sign-in?request=1&lang=' + language}>
                  {signupMode === 'open'
                    ? t('Create an account', 'اعمل حساب')
                    : t('Request access', 'اطلب دخول')}
                </a>
                <a className="secondary" href={'/sign-in?lang=' + language}>
                  {t('Sign in', 'سجّل دخول')}
                </a>
              </div>
              <p className="launch-trust">
                {t(
                  'Private by account · Works offline · Free during early access',
                  'حسابك خاصّ فيك · بيشتغل بلا إنترنت · مجّاني بالدخول المبكر'
                )}
              </p>
            </div>
            <figure className="launch-phone">
              <img
                src={'/guides/receipt.' + language + '.webp'}
                width="390"
                height="820"
                alt={t(
                  'Sample receipt split into categories in Yawmeh',
                  'إيصال تجريبي مقسّم لفئات بيومِه'
                )}
                decoding="async"
              />
            </figure>
          </section>
          <section className="launch-demo">
            <h2>{t('See Yawmeh in action', 'شوف كيف بيشتغل يومِه')}</h2>
            <GuideVideo id="getting-started" language={language} />
          </section>
          <section className="launch-benefits" aria-label={t('What you can do', 'شو فيك تعمل')}>
            {[
              [
                t('Track money in USD and LBP', 'تابع مصرياتك بالدولار والليرة'),
                t(
                  'See what came in, what went out and what you set aside.',
                  'شوف قديش دخل وصرفت ووفّرت.'
                ),
              ],
              [
                t('Scan and split receipts', 'صوّر الإيصال وقسّمه'),
                t(
                  'Review each item and put it in the right category.',
                  'راجع كلّ غرض وحطّه بالفئة المناسبة.'
                ),
              ],
              [
                t('Plan your day and tasks', 'نظّم نهارك ومهمّاتك'),
                t('See what’s next and what you’ve finished.', 'شوف شو عندك بعد وشو خلّصت.'),
              ],
            ].map(([title, body]) => (
              <article key={title}>
                <h2>{title}</h2>
                <p>{body}</p>
              </article>
            ))}
          </section>
          <section
            className="launch-benefits"
            aria-label={t('Built for everyday use', 'للاستعمال اليومي')}
          >
            <article>
              <h2>{t('English and Arabic', 'إنكليزي وعربي')}</h2>
              <p>
                {t(
                  'Switch between English and Lebanese Arabic.',
                  'بدّل بين الإنكليزي والعربي اللبناني.'
                )}
              </p>
            </article>
            <article>
              <h2>{t('Works offline', 'بيشتغل بلا إنترنت')}</h2>
              <p>
                {t(
                  'Record entries while offline and sync when you reconnect.',
                  'سجّل بلا إنترنت وزامِن بس يرجع الاتصال.'
                )}
              </p>
            </article>
            <article>
              <h2>{t('Private by account', 'حسابك إلك')}</h2>
              <p>{t('Your workspace is tied to your account.', 'مساحتك مربوطة بحسابك.')}</p>
            </article>
          </section>
          <section hidden aria-label="[PRICING]">
            [PRICING]
          </section>
        </>
      ) : page === 'contact' ? (
        <ContactPage language={language} />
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
        {(page === 'home' || page === 'contact') && (
          <a className="launch-credit" href={'/contact?lang=' + language + '#project'}>
            {t('Built by Al-Baqer · Hire me', 'من شغل الباقر · اشتغل معي')}
          </a>
        )}
      </footer>
    </main>
  );
}
