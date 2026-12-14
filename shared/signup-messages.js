export const signupMessages = {
  mail_busy: [
    "Our email is busy right now. If you signed up, we'll send your link automatically within a few hours.",
    'خدمة الإيميل مشغولة هلّق. إذا سجّلت، رح نبعثلك الرابط تلقائيًا خلال كم ساعة.',
  ],
  human_check: [
    "We couldn't check that you're human. Try again.",
    'ما قدرنا نتأكّد إنّك مش روبوت. جرّب كمان مرّة.',
  ],
  signup_device: [
    'Too many accounts were created from this device. If this is a mistake, contact us.',
    'انعملت حسابات كتيرة من هالجهاز. إذا في غلط، تواصل معنا.',
  ],
  signup_ip: [
    'Too many accounts were created from this network today. Try again tomorrow or contact us.',
    'انعملت حسابات كتيرة من هالشبكة اليوم. جرّب بكرا أو تواصل معنا.',
  ],
  signup_unavailable: [
    'Signup is temporarily unavailable. Please contact us for help.',
    'التسجيل مش متاح هلّق. تواصل معنا لنساعدك.',
  ],
  signup_duplicate: [
    'An account with this email already exists. Sign in or use Forgot password.',
    'في حساب بهالإيميل. سجّل دخول أو استعمل «نسيت كلمة السرّ».',
  ],
  signup_disposable: ['Please use a personal email address.', 'استعمل إيميلك الشخصي من فضلك.'],
  email_not_verified: ['Check your email to verify your account.', 'تفقّد إيميلك لتأكّد حسابك.'],
  signup_burst: [
    'Too many attempts. Wait a moment and try again.',
    'في محاولات كتيرة. انطر شوي وجرّب مرّة تانية.',
  ],
  signup_email_limit: [
    'Too many attempts for this email. Try again in an hour.',
    'في محاولات كتيرة لهالإيميل. جرّب بعد ساعة.',
  ],
};

export function signupMessage(code, language) {
  return signupMessages[code]?.[language === 'ar' ? 1 : 0];
}
