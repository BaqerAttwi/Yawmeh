export const portfolioUrl = 'https://baqerattwi.github.io/Portfolio/';

export const topicText = {
  help: ['Help with Yawmeh', 'مساعدة بيومِه'],
  project: ['I need my own website or app', 'بدّي موقع أو تطبيق لإلي'],
  other: ['Other', 'شي تاني'],
  bug: ['Something is broken', 'في شي مش عم يشتغل'],
  question: ['A question', 'عندي سؤال'],
  idea: ['An idea', 'عندي فكرة'],
};

export const helpPrompts = {
  bug: ['What were you trying to do, and what happened?', 'شو كنت عم تجرّب تعمل، وشو صار معك؟'],
  question: ['What would you like to know?', 'شو حابب تعرف؟'],
  idea: ['What would make Yawmeh more useful for you?', 'شو بيخلّي يومِه يفيدك أكتر؟'],
  project: [
    'Tell us what you’d like to build and who it’s for.',
    'خبّرنا شو حابب تعمل ولمين المشروع.',
  ],
};

export const publicTopicCopy = {
  help: {
    reply: [
      'Sure. What were you trying to do, and what happened?',
      'أكيد. شو كنت عم تجرّب تعمل، وشو صار معك؟',
    ],
    label: ['What happened?', 'شو صار معك؟'],
    placeholder: ['Tell me what you need help with…', 'خبّرني بشو بدّك مساعدة…'],
  },
  project: {
    reply: [
      'Nice! Tell me about your business and what the website or app should do. Al-Baqer will reply personally.',
      'حلو! خبّرني عن شغلك وشو بدّك الموقع أو التطبيق يعمل. الباقر بيردّ عليك شخصيًّا.',
    ],
    label: ['Project details', 'تفاصيل المشروع'],
    placeholder: [
      'Business type, what it should do, any example sites you like.',
      'نوع شغلك، شو بدّك يشتغل، وأمثلة عن مواقع عجبتك.',
    ],
  },
  other: {
    reply: ['Go ahead, we read every message.', 'تفضّل، منقرا كل رسالة.'],
    label: ['Your message', 'رسالتك'],
    placeholder: ['Tell me what’s on your mind…', 'خبّرني شو ببالك…'],
  },
};

export const pageText = {
  overview: ['Home', 'الرئيسيّة'],
  money: ['Money', 'المصاري'],
  tasks: ['Tasks', 'المهمّات'],
  reports: ['Reports', 'التقارير'],
  settings: ['Settings', 'الإعدادات'],
  users: ['Users & access', 'المستخدمين والصلاحيات'],
  help: ['Help & contact', 'المساعدة والتواصل'],
  messages: ['Messages', 'الرسائل'],
};

export const contactEmail = 'baqer.atwi@gmail.com';
export const contactMessageLimit = 1000;

function capMessage(message) {
  return message.slice(0, contactMessageLimit).replace(/[\uD800-\uDBFF]$/u, '');
}

export function whatsAppContact(message, number = document.body.dataset.contactWhatsapp) {
  if (!/^[1-9][0-9]{6,14}$/.test(number || '')) return null;
  return {
    href: 'https://wa.me/' + number + '?text=' + encodeURIComponent(message),
    label: '+' + number.replace(/^(961)(\d{2})(\d{3})(\d{3})$/, '$1 $2 $3 $4'),
  };
}

export function contactMessageLinks({ topic, name, message }, number) {
  const body = capMessage(message.trim());
  const prefix = name.trim() ? `[${topic}] ${name.trim()}: ` : `[${topic}] `;
  return {
    whatsapp: whatsAppContact(body ? capMessage(prefix + body) : '', number),
    email:
      'mailto:' +
      contactEmail +
      '?subject=' +
      encodeURIComponent('Yawmeh – ' + topic) +
      '&body=' +
      encodeURIComponent(body),
  };
}
