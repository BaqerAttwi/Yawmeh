import { pool } from '../src/database/connection.js';

const email = 'admin@daywell.local';
try {
  const [rows] = await pool.execute('SELECT 1 FROM users WHERE email=? LIMIT 1', [email]);
  console.log(rows.length ? `${email} exists.` : `${email} does not exist.`);
} catch {
  console.error(
    'Could not check for the default admin. Verify the database connection and schema.'
  );
  process.exitCode = 1;
} finally {
  await pool.end();
}
