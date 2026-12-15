import { createApp } from './app.js';
import { createPool } from './database.js';

const pool = createPool();
const port = Number(process.env.PORT ?? 3001);
const app = createApp({
  pool,
  secret: process.env.JWT_SECRET,
  timeZone: process.env.APP_TIME_ZONE,
  secure: process.env.COOKIE_SECURE === 'true',
});

await pool.query('SELECT 1');
const server = app.listen(port, () => console.log(`Sweety API listening on port ${port}`));

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => server.close(() => pool.end()));
}
