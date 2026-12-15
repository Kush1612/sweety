import bcrypt from 'bcrypt';
import { todayInZone } from '../shared/glucose.js';
import { createPool } from './database.js';
import { reportRanges } from './domain.js';

const pool = createPool();
const client = await pool.connect();
const email = 'demo@sweety.example';
const password = 'SweetyDemo123!';
const today = todayInZone(process.env.APP_TIME_ZONE ?? 'Asia/Kolkata');
const { monthToDate, monthly } = reportRanges(today);

try {
  const hash = await bcrypt.hash(password, 12);
  await client.query('BEGIN');
  await client.query(
    'INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3) ON CONFLICT (email) DO NOTHING',
    ['Alex Morgan', email, hash],
  );
  const { rows: [user] } = await client.query('SELECT id FROM users WHERE email = $1', [email]);
  const entries = [
    [today, 1, 94], [today, 2, 128], [today, 3, 116],
    [monthToDate.start, 1, 89], [monthToDate.start, 4, 137],
    [monthly.start, 1, 103], [monthly.start, 2, 144],
    [monthly.end, 3, 131], [monthly.end, 4, 123],
  ];
  for (const [date, slot, value] of entries) {
    await client.query(
      `INSERT INTO readings (user_id, reading_date, slot, value)
       VALUES ($1, $2, $3, $4) ON CONFLICT (user_id, reading_date, slot) DO NOTHING`,
      [user.id, date, slot, value],
    );
  }
  await client.query('COMMIT');
  console.log(`Demo account: ${email} / ${password}`);
} catch (error) {
  await client.query('ROLLBACK');
  throw error;
} finally {
  client.release();
  await pool.end();
}
