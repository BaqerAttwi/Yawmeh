export const signupMessages = {
  human_check: [
    "We couldn't check that you're human. Try again.",
    'ما قدرنا نتأكّد إنّك مش روبوت. جرّب كمان مرّة.',
  ],
};

export function signupMessage(code, language) {
  return signupMessages[code]?.[language === 'ar' ? 1 : 0];
}
