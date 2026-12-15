import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { test } from 'node:test';
import pg from 'pg';
import { createApp } from '../app.js';
import { setupDatabase } from '../database.js';

const connectionString = process.env.TEST_DATABASE_URL;

test('PostgreSQL API integration', { skip: !connectionString && 'Set TEST_DATABASE_URL to run integration tests' }, async (t) => {
  const schema = 'sweety_test_' + randomBytes(8).toString('hex');
  const admin = new pg.Pool({ connectionString });
  // Scope the app to an isolated schema so this suite never touches existing tables.
  const pool = new pg.Pool({ connectionString, options: `-c search_path=${schema}` });
  let server;
  t.after(async () => {
    try {
      if (server) await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
      await pool.end();
      await admin.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
    } finally {
      await admin.end();
    }
  });
  await admin.query(`CREATE SCHEMA ${schema}`);
  await setupDatabase(pool);
  server = createApp({
    pool,
    secret: randomBytes(32).toString('hex'),
    now: () => new Date('2026-10-20T12:00:00Z'),
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const origin = `http://127.0.0.1:${server.address().port}/api`;

  async function request(path, { method = 'GET', body, cookie } = {}) {
    const headers = {};
    if (cookie) headers.Cookie = cookie;
    if (body) headers['Content-Type'] = 'application/json';
    const response = await fetch(origin + path, { method, headers, body: body && JSON.stringify(body) });
    return {
      status: response.status,
      cookie: response.headers.get('set-cookie'),
      data: response.status === 204 ? null : await response.json(),
    };
  }

  async function signup(email) {
    const body = { name: 'Test Patient', email, password: 'TestPassword123!' };
    assert.equal((await request('/auth/register', { method: 'POST', body })).status, 201);
    const login = await request('/auth/login', { method: 'POST', body });
    assert.equal(login.status, 200);
    assert.deepEqual(Object.keys(login.data.user).sort(), ['email', 'name']);
    assert.match(login.cookie, /HttpOnly/i);
    assert.match(login.cookie, /SameSite=Strict/i);
    return login.cookie.split(';')[0];
  }

  await t.test('hashes passwords and rejects unauthenticated or invalid sessions', async () => {
    assert.equal((await request('/readings')).status, 401);
    const cookie = await signup('patient@example.com');
    const me = await request('/auth/me', { cookie });
    assert.equal(me.data.user.email, 'patient@example.com');
    const { rows: [user] } = await pool.query('SELECT password_hash FROM users WHERE email = $1', ['patient@example.com']);
    assert.match(user.password_hash, /^\$2[ab]\$/);
    const badLogin = await request('/auth/login', { method: 'POST', body: { email: 'patient@example.com', password: 'incorrect' } });
    assert.equal(badLogin.status, 401);
    const logout = await request('/auth/logout', { method: 'POST', cookie });
    assert.equal(logout.status, 204);
    assert.match(logout.cookie, /^sweety_session=;/);
  });

  await t.test('supports CRUD, prevents overfilling, and scopes all operations to the owner', async () => {
    const cookie = await signup('owner@example.com');
    const other = await signup('other@example.com');
    const date = '2026-10-15';
    const add = (body, session = cookie) => request('/readings', { method: 'POST', body, cookie: session });
    assert.equal((await add({ date, slot: 1 })).status, 400);
    assert.equal((await add({ date: '2026-10-21', slot: 1, value: 100 })).status, 400);
    const sameSlot = await Promise.all([1, 2].map(() => add({ date, slot: 1, value: 96 })));
    assert.deepEqual(sameSlot.map(({ status }) => status).sort(), [201, 409]);
    assert.match(sameSlot.find(({ status }) => status === 409).data.error, /already have/);
    const { id } = sameSlot.find(({ status }) => status === 201).data.reading;
    for (const slot of [2, 3, 4]) assert.equal((await add({ date, slot, value: 120 })).status, 201);
    assert.equal((await add({ date, slot: 5, value: 120 })).status, 400);
    assert.equal((await add({ date, slot: 1, value: 120 })).status, 409);

    assert.equal((await request('/readings', { cookie: other })).data.readings.length, 0);
    assert.equal((await request('/reports?date=' + date, { cookie: other })).data.daily.count, 0);
    const update = (session, slot) => request('/readings/' + id, { method: 'PUT', cookie: session, body: { date, slot, value: 104 } });
    const remove = (session) => request('/readings/' + id, { method: 'DELETE', cookie: session });
    assert.equal((await update(other, 1)).status, 404);
    assert.equal((await remove(other)).status, 404);
    assert.equal((await update(cookie, 2)).status, 409);
    assert.equal((await update(cookie, 1)).data.reading.value, 104);
    assert.equal((await remove(cookie)).status, 204);
    assert.equal((await request('/readings', { cookie })).data.readings.length, 3);
  });

  await t.test('reports the selected day, month-to-date and entire previous month', async () => {
    const cookie = await signup('reports@example.com');
    for (const [date, slot, value] of [
      ['2026-08-31', 1, 190], ['2026-09-01', 1, 120], ['2026-09-30', 4, 144],
      ['2026-10-01', 1, 90], ['2026-10-15', 4, 120], ['2026-10-15', 1, 101], ['2026-10-16', 3, 185],
    ]) {
      assert.equal((await request('/readings', { method: 'POST', cookie, body: { date, slot, value } })).status, 201);
    }
    const { data } = await request('/reports?date=2026-10-15', { cookie });
    assert.equal(data.daily.highest, 120);
    assert.equal(data.daily.lowest, 101);
    assert.equal(data.daily.average, 110.5);
    assert.equal(data.daily.count, 2);
    assert.deepEqual(data.daily.readings.map(({ slot }) => slot), [1, 4]);
    assert.deepEqual(data.monthToDate, { start: '2026-10-01', end: '2026-10-15', count: 3, highest: 120, lowest: 90, average: 103.7 });
    assert.deepEqual(data.monthly, { start: '2026-09-01', end: '2026-09-30', count: 2, highest: 144, lowest: 120, average: 132 });
  });
});
