import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcrypt';
import cookieParser from 'cookie-parser';
import express from 'express';
import { rateLimit } from 'express-rate-limit';
import jwt from 'jsonwebtoken';
import { SLOTS, todayInZone } from '../shared/glucose.js';
import { buildReports, HttpError, reportRanges, validateDate, validateReading } from './domain.js';

const COOKIE_NAME = 'sweety_session';
const SESSION_SECONDS = 60 * 60 * 24 * 7;
const READING_COLUMNS = "id, to_char(reading_date, 'YYYY-MM-DD') AS date, slot, value";
const dist = fileURLToPath(new URL('../dist/', import.meta.url));

export function createApp({ pool, secret, timeZone = 'Asia/Kolkata', secure = false, now = () => new Date() }) {
  if (!secret || secret.length < 32 || secret.startsWith('replace-with-')) {
    throw new Error('Set JWT_SECRET to at least 32 random characters.');
  }
  const today = () => todayInZone(timeZone, now());
  today(); // Validate the configured time zone at startup.
  const app = express();
  const api = express.Router();
  const cookieOptions = { httpOnly: true, sameSite: 'strict', secure, path: '/api' };
  app.disable('x-powered-by');
  app.use('/api', api);
  api.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  api.use(express.json({ limit: '10kb' }), cookieParser());

  const authLimit = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 40,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: 'Too many attempts. Please try again in 15 minutes.' },
  });

  api.post('/auth/register', authLimit, async (req, res) => {
    const { name, email, password } = accountFields(req.body);
    if (!name || name.length > 80) throw new HttpError(400, 'Enter a name up to 80 characters.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
      throw new HttpError(400, 'Please enter a valid email address.');
    }
    if (password.length < 8 || Buffer.byteLength(password) > 72 || password.includes('\0')) {
      throw new HttpError(400, 'Use a password of at least 8 characters and at most 72 bytes.');
    }
    const hash = await bcrypt.hash(password, 12);
    try {
      await pool.query('INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3)', [name, email, hash]);
    } catch (error) {
      if (error.code === '23505' && error.constraint === 'users_email_key') {
        throw new HttpError(409, 'An account already uses this email.');
      }
      throw error;
    }
    res.status(201).json({ message: 'Your account is ready. Please log in.' });
  });

  api.post('/auth/login', authLimit, async (req, res) => {
    const { email, password } = accountFields(req.body);
    const { rows: [user] } = await pool.query(
      'SELECT id, name, email, password_hash FROM users WHERE email = $1',
      [email],
    );
    if (!user || Buffer.byteLength(password) > 72 || !(await bcrypt.compare(password, user.password_hash))) {
      throw new HttpError(401, 'Email or password is incorrect.');
    }
    const token = jwt.sign({}, secret, {
      algorithm: 'HS256',
      subject: String(user.id),
      expiresIn: SESSION_SECONDS,
    });
    res.cookie(COOKIE_NAME, token, { ...cookieOptions, maxAge: SESSION_SECONDS * 1000 });
    res.json({ user: { name: user.name, email: user.email }, timeZone });
  });

  api.post('/auth/logout', (_req, res) => res.clearCookie(COOKIE_NAME, cookieOptions).sendStatus(204));

  api.use((req, _res, next) => {
    try {
      const token = jwt.verify(req.cookies[COOKIE_NAME], secret, { algorithms: ['HS256'] });
      req.userId = Number(token.sub);
    } catch {
      throw new HttpError(401, 'Please log in to continue.');
    }
    next();
  });

  api.get('/auth/me', async (req, res) => {
    const { rows: [user] } = await pool.query('SELECT name, email FROM users WHERE id = $1', [req.userId]);
    if (!user) throw new HttpError(401, 'Please log in to continue.');
    res.json({ user, timeZone });
  });

  api.get('/readings', async (req, res) => {
    const { rows } = await pool.query(
      `SELECT ${READING_COLUMNS} FROM readings WHERE user_id = $1 ORDER BY reading_date DESC, slot`,
      [req.userId],
    );
    res.json({ readings: rows });
  });

  api.post('/readings', async (req, res) => {
    const [date, slot, value] = validateReading(req.body ?? {}, today());
    try {
      const { rows: [reading] } = await pool.query(
        `INSERT INTO readings (user_id, reading_date, slot, value) VALUES ($1, $2, $3, $4)
          RETURNING ${READING_COLUMNS}`, [req.userId, date, slot, value],
      );
      res.status(201).json({ reading });
    } catch (error) {
      handleReadingConflict(error, slot);
    }
  });

  api.put('/readings/:id', async (req, res) => {
    const id = readingId(req.params.id);
    const [date, slot, value] = validateReading(req.body ?? {}, today());
    try {
      const { rows: [reading] } = await pool.query(
        `UPDATE readings SET reading_date = $3, slot = $4, value = $5
          WHERE user_id = $1 AND id = $2 RETURNING ${READING_COLUMNS}`, [req.userId, id, date, slot, value],
      );
      if (!reading) throw new HttpError(404, 'Reading not found.');
      res.json({ reading });
    } catch (error) {
      handleReadingConflict(error, slot);
    }
  });

  api.delete('/readings/:id', async (req, res) => {
    const { rowCount } = await pool.query('DELETE FROM readings WHERE user_id = $1 AND id = $2', [
      req.userId, readingId(req.params.id),
    ]);
    if (!rowCount) throw new HttpError(404, 'Reading not found.');
    res.sendStatus(204);
  });

  api.get('/reports', async (req, res) => {
    const currentDate = today();
    const date = validateDate(req.query.date ?? currentDate, currentDate);
    const ranges = reportRanges(date);
    const { rows } = await pool.query(
      `SELECT ${READING_COLUMNS} FROM readings
        WHERE user_id = $1 AND reading_date BETWEEN $2 AND $3 ORDER BY reading_date, slot`,
      [req.userId, ranges.monthly.start ?? ranges.monthToDate.start, date],
    );
    res.json(buildReports(rows, ranges));
  });

  api.use((_req, _res, next) => next(new HttpError(404, 'Endpoint not found.')));
  api.use((error, _req, res, _next) => {
    if (error instanceof HttpError) return res.status(error.status).json({ error: error.message });
    if (error.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON.' });
    if (error.type === 'entity.too.large') return res.status(413).json({ error: 'Request is too large.' });
    console.error(error);
    return res.status(500).json({ error: 'Something went wrong. Please try again.' });
  });

  if (existsSync(dist)) {
    app.use(express.static(dist));
    app.get('/', (_req, res) => res.sendFile(dist + 'index.html'));
  }

  return app;
}

function accountFields(body) {
  return {
    name: typeof body?.name === 'string' ? body.name.trim() : '',
    email: typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '',
    password: typeof body?.password === 'string' ? body.password : '',
  };
}

function readingId(value) {
  const id = Number(value);
  if (!/^\d+$/.test(value) || !Number.isInteger(id) || id < 1 || id > 2147483647) {
    throw new HttpError(404, 'Reading not found.');
  }
  return id;
}

function handleReadingConflict(error, slot) {
  if (error.code === '23505' && error.constraint === 'readings_user_date_slot_key') {
    const { label } = SLOTS.find(({ id }) => id === slot);
    const article = slot === 1 ? 'a' : 'an';
    throw new HttpError(409, `You already have ${article} ${label} reading for this date. You can add only 4 readings per day.`);
  }
  throw error;
}
