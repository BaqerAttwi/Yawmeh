export const signupMessages = {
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
};

export function signupMessage(code, language) {
  return signupMessages[code]?.[language === 'ar' ? 1 : 0];
}
