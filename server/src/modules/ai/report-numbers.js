const numberToken =
  /(?<date>\d{4}-\d{2}-\d{2})|(?<sign>[-+])?[ \t]*(?<prefix>\p{Sc}|[A-Z]{3}(?=[ \t]*\d))?[ \t]*(?<innerSign>[-+])?(?<amount>\d+(?:[.,]\d+)*(?:[eE][-+]?\d+)?)(?:[ \t]*(?<suffix>%|percent\b|per cent\b|[\u0628]المية|بالمئة|في المئة|USD\b|LBP\b|[A-Z]{3}\b|dollars?\b|دولار|ليرة))?/gu;
const segments = new Intl.Segmenter('en', { granularity: 'sentence' });
const writtenNumber =
  /\b(?:two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|million|billion)\b|(?<!\p{L})(?:اتنين|تلاتة|أربعة|خمسة|ستة|سبعة|تمانية|تسعة|عشرة|عشرين|تلاتين|أربعين|خمسين|ستين|سبعين|تمانين|تسعين|مية|مئة|ألف|مليون)(?!\p{L})/iu;

function normalize(text) {
  return text
    .normalize('NFKC')
    .replace(/[\u0660-\u0669\u06f0-\u06f9]/g, (digit) => String(digit.charCodeAt(0) & 15))
    .replace(/[\p{Cf}]/gu, '')
    .replaceAll('−', '-')
    .replaceAll('٫', '.')
    .replaceAll('٬', ',')
    .replaceAll('٪', '%');
}

function unit(value = '') {
  if (['$', 'USD', 'dollar', 'dollars', 'دولار'].includes(value)) return 'USD';
  if (['LBP', 'ليرة'].includes(value)) return 'LBP';
  if (['%', 'percent', 'per cent', 'بالمية', 'بالمئة', 'في المئة'].includes(value)) return '%';
  return value;
}

function tokens(text) {
  const normalized = normalize(text);
  const result = [];
  for (const {
    groups: { date, sign, prefix, innerSign, amount, suffix },
  } of normalized.matchAll(numberToken)) {
    if (date) {
      result.push({ key: date, kind: 'date' });
      continue;
    }
    const grouped = /^\d{1,3}(?:,\d{3})+(?:\.\d+)?$/.test(amount);
    const decimal = grouped ? amount.replaceAll(',', '') : amount.replace(',', '.');
    const prefixCode = unit(prefix),
      suffixCode = unit(suffix);
    if (
      !/^\d+(?:\.\d+)?$/.test(decimal) ||
      (prefixCode && suffixCode && prefixCode !== suffixCode)
    ) {
      result.push({ key: 'invalid', kind: 'invalid' });
      continue;
    }
    const [whole, fraction = ''] = decimal.split('.');
    const integer = whole.replace(/^0+(?=\d)/, '');
    const fractional = fraction.replace(/0+$/, '');
    const value =
      ((sign || innerSign) === '-' && (integer !== '0' || fractional) ? '-' : '') +
      integer +
      (fractional ? '.' + fractional : '');
    const kind = prefixCode || suffixCode;
    result.push({ key: kind + ':' + value, kind, value });
  }
  if (/\p{N}/u.test(normalized.replace(numberToken, '')))
    result.push({ key: 'invalid', kind: 'invalid' });
  return result;
}

export function reportNumberFilter(evidence) {
  const allowed = new Set();
  for (const { detail } of evidence) {
    for (const token of tokens(detail.replace(/“[^”]*”/g, ''))) {
      if (token.kind === 'invalid') continue;
      allowed.add(token.key);
      if (token.kind && token.kind !== 'date') allowed.add(':' + token.value);
    }
  }
  return (text) =>
    Array.from(segments.segment(text), ({ segment }) => segment.trim())
      .filter(
        (sentence) =>
          !writtenNumber.test(sentence) && tokens(sentence).every((token) => allowed.has(token.key))
      )
      .join(' ');
}
