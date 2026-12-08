const placeholder = /\{(f[1-9][0-9]*)\}/g;

export function localizeReportText(text, facts) {
  if (/[\p{N}{}]/u.test(text.replace(placeholder, ''))) throw new Error('invalid_report_facts');
  return text.replace(placeholder, (_, id) => {
    if (!facts.has(id)) throw new Error('invalid_report_facts');
    return facts.get(id).display;
  });
}

export function providerReportFacts(facts) {
  return facts.map(({ id, text, value, display, isPrivate }) =>
    isPrivate ? { id, text } : { id, text, value, display }
  );
}
