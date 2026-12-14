import { randomBytes } from 'node:crypto';
import { tokenHash } from './passwords.js';
import { bilingualMail, deliverLaunchMail } from '../reminders/launch-mail.js';
import { reportMailFailure } from '../system/alerts.js';

export async function cleanupSignups(
  store,
  { env = process.env, send = deliverLaunchMail, alertOwner = () => {} } = {}
) {
  let removed = 0;
  let reminded = 0;
  async function* accounts(forRemoval) {
    let after = 0;
    for (;;) {
      const rows = await store.listUnverified(forRemoval, after);
      yield* rows;
      if (rows.length < 200) return;
      after = rows.at(-1).id;
    }
  }
  if (env.SMTP_HOST && env.SMTP_FROM && env.APP_ORIGIN) {
    for await (const { id } of accounts(false)) {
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
            env,
            'critical'
          )
        )
          reminded++;
        else reportMailFailure(alertOwner);
      } catch {
        // The reminder is claimed once. The user can still request another link from sign-in.
        reportMailFailure(alertOwner);
      }
    }
  }
  for await (const { id, email } of accounts(true)) {
    if (await store.remove(id, email, undefined, true)) removed++;
  }
  return { removed, reminded };
}
