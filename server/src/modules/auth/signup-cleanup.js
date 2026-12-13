import { randomBytes } from 'node:crypto';
import { tokenHash } from './passwords.js';
import { bilingualMail, deliverLaunchMail } from '../reminders/launch-mail.js';

export async function cleanupSignups(store, { env = process.env, send = deliverLaunchMail } = {}) {
  let removed = 0;
  let reminded = 0;
  if (env.SMTP_HOST && env.SMTP_FROM && env.APP_ORIGIN) {
    for (const { id } of await store.listUnverified(false)) {
      const token = randomBytes(32).toString('hex');
      const user = await store.claimSignupReminder(id, tokenHash(token));
      if (!user) continue;
      const link = new URL('/sign-in', env.APP_ORIGIN);
      link.hash = 'verify=' + token;
      try {
        if (
          await send(
            user.email,
            bilingualMail({
              origin: env.APP_ORIGIN,
              link: link.href,
              subject: 'Verify your Yawmeh account / أكّد حسابك بيومِه',
              en: 'Verify your email or this account will be removed tomorrow. Open the new link to confirm your address.',
              ar: 'أكّد إيميلك وإلّا بينحذف حسابك بكرا. افتح الرابط الجديد لتأكّد عنوانك.',
            }),
            env
          )
        )
          reminded++;
      } catch {
        // The reminder is claimed once. The user can still request another link from sign-in.
      }
    }
  }
  for (const { id, email } of await store.listUnverified(true)) {
    if (await store.remove(id, email, undefined, true)) removed++;
  }
  return { removed, reminded };
}
