const placeholder = /\{(f[1-9][0-9]*)\}/g;

export function localizeReportText(text, facts, language) {
  const prose = text.replace(placeholder, ' ');
  if (/[\p{N}{}]/u.test(prose)) throw new Error('invalid_report_facts');
  const filled = text.replace(placeholder, (_, id) => {
    if (!facts.has(id)) throw new Error('invalid_report_facts');
    return facts.get(id).display;
  });
  // Check authored prose only. A fact may contain a name in either language.
  const arabicLetters = prose.match(/(?=\p{L})\p{Script=Arabic}/gu)?.length ?? 0;
  const latinLetters = prose.match(/\p{Script=Latin}/gu)?.length ?? 0;
  if ((language === 'en' && arabicLetters) || (language === 'ar' && latinLetters > arabicLetters))
    throw new Error('invalid_report_language');
  return filled;
}

export function providerReportFacts(facts) {
  return facts.map(({ id, text, value, display, isPrivate }) =>
    isPrivate ? { id, text } : { id, text, value, display }
  );
}
