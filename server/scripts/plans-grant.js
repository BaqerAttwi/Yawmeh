import { pathToFileURL } from 'node:url';
import { pool } from '../src/database/connection.js';
import { daySchema } from '../../shared/daily.js';
import { planFor } from '../../shared/plans.js';

export async function grantPlans(db, until, now = Date.now()) {
  const day = daySchema.parse(until);
  const expiry = Date.parse(day + 'T00:00:00Z');
  if (expiry <= now) throw new Error('Choose a future UTC end date.');
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const [users] = await connection.query(
      "SELECT id,role,payment_status,plan_expires_at FROM users WHERE active=1 AND role='user' ORDER BY id FOR UPDATE"
    );
    const eligible = users.filter((user) => {
      const { plan, expiresAt } = planFor(user, now);
      return plan === 'free' || (expiresAt !== null && Date.parse(expiresAt) < expiry);
    });
    if (eligible.length)
      await connection.query(
        "UPDATE users SET payment_status='paid',plan_expires_at=? WHERE id IN (?)",
        [day + ' 00:00:00', eligible.map(({ id }) => id)]
      );
    await connection.commit();
    return eligible.length;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const [, , flag, until, ...extra] = process.argv;
  try {
    if (flag !== '--until' || !until || extra.length)
      throw new Error('Usage: npm run plans:grant -- --until YYYY-MM-DD');
    const count = await grantPlans(pool, until);
    console.log(
      `Granted or extended Pro for ${count} account(s) through the start of ${until} UTC.`
    );
  } catch (error) {
    console.error(
      error.issues ? 'Choose a valid date in YYYY-MM-DD format.' : error.code || error.message
    );
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}
