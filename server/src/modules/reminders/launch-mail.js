import nodemailer from 'nodemailer';
import { OWNER_EMAIL } from '../../../../shared/account-access.js';
import { isProviderQuota, sendQuotaMail } from './mail-usage.js';

const escape = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]
  );
export function bilingualMail({ subject, en, ar, link, origin = process.env.APP_ORIGIN }) {
  const logo = origin && new URL('/branding/app-icon-192.png', origin).href;
  return {
    subject,
    text: [en, ar, link].filter(Boolean).join('\n\n'),
    html: `<main style="font-family:Arial,sans-serif;max-width:580px;margin:auto">${logo ? `<img src="${escape(logo)}" alt="Yawmeh" width="56" height="56">` : ''}<p lang="en">${escape(en)}</p><p lang="ar" dir="rtl">${escape(ar)}</p>${link ? `<p><a href="${escape(link)}">${escape(link)}</a></p>` : ''}</main>`,
  };
}

let cachedQuotaDay;
export async function deliverLaunchMail(
  to,
  message,
  env = process.env,
  priority = 'normal',
  { allowDatabaseFallback = false } = {}
) {
  if (!env.SMTP_HOST || !env.SMTP_FROM || !to) return false;
  const secure = env.SMTP_SECURE === 'true';
  const transport = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: Number(env.SMTP_PORT || 587),
    secure,
    requireTLS: env.NODE_ENV === 'production' && !secure,
    auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASSWORD } : undefined,
    connectionTimeout: 5000,
    socketTimeout: 8000,
  });
  const day = new Date().toISOString().slice(0, 10);
  let attempted = false;
  const send = () => {
    attempted = true;
    return transport.sendMail({ from: env.SMTP_FROM, to, ...message });
  };
  try {
    const result = await sendQuotaMail(send, { env, priority });
    if (result.status === 'quota_full') cachedQuotaDay = day;
    return result.status === 'sent';
  } catch (error) {
    // Outage alerts have a separate file-backed throttle when MySQL is unreachable.
    if (!allowDatabaseFallback || attempted || cachedQuotaDay === day) throw error;
    try {
      return Boolean((await send()).accepted?.length);
    } catch (sendError) {
      if (isProviderQuota(sendError)) cachedQuotaDay = day;
      throw sendError;
    }
  }
}

export async function notifySignupOwner(name, ownerEmail) {
  const link = process.env.APP_ORIGIN && new URL('/#view=users', process.env.APP_ORIGIN).href;
  return deliverLaunchMail(
    process.env.OWNER_EMAIL || ownerEmail || OWNER_EMAIL,
    bilingualMail({
      subject: 'New Yawmeh sign-up / طلب تسجيل جديد',
      en: `${name} signed up for Yawmeh. Review their access in Users & access.`,
      ar: `${name} سجّل بيومِه. راجع صلاحياته من صفحة المستخدمين والصلاحيات.`,
      link,
    })
  );
}

export async function sendApproval(email, name) {
  const link = process.env.APP_ORIGIN && new URL('/sign-in', process.env.APP_ORIGIN).href;
  return deliverLaunchMail(
    email,
    bilingualMail({
      subject: 'Your Yawmeh account is ready / حسابك بيومِه جاهز',
      en: `Hi ${name}. Your account is ready. Sign in whenever you’re ready.`,
      ar: `أهلا ${name}، حسابك صار جاهز. فيك تسجّل دخول وقت ما بدّك.`,
      link,
    }),
    process.env,
    'critical'
  );
}
