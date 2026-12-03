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

export function whatsAppContact(message) {
  const number = document.body.dataset.contactWhatsapp;
  if (!/^[1-9][0-9]{6,14}$/.test(number || '')) return null;
  return {
    href: 'https://wa.me/' + number + '?text=' + encodeURIComponent(message),
    label: '+' + number.replace(/^(961)(\d{2})(\d{3})(\d{3})$/, '$1 $2 $3 $4'),
  };
}
