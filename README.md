# Sweety

Sweety is a personal blood glucose tracker built with React, Express, and PostgreSQL. Create an account, log glucose in four daily time slots, and review your daily, month-to-date, and previous-month reports.

![Sweety daily overview with three demo readings](docs/screenshots/daily-overview.png)

## Local setup

Requirements are Node.js 22.12 or later, npm, and a running PostgreSQL instance. Run these commands from the repository root.

```sh
npm ci
cp .env.example .env
createdb sweety
createdb sweety_test
```

The example database URLs use your local PostgreSQL account. If PostgreSQL requires a different user or a password, update both URLs in `.env`. The database user needs permission to create tables in the app database and schemas in the test database. Generate a local signing secret and paste the output into `JWT_SECRET` in `.env`.

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
npm run db:setup
npm run db:seed
npm run dev
```

Open [http://localhost:5173](http://localhost:5173). The development command starts the Express API on port 3001 and proxies API requests through Vite. To run them in separate terminals, use `npm run dev:server` and `npm run dev:client`. For a production-style local run, use `npm run build` and `npm start`, then open [http://localhost:3001](http://localhost:3001). Express serves the built frontend and API from the same origin. Set `COOKIE_SECURE=true` when serving over HTTPS.

### Demo account

- Email is `demo@sweety.example`.
- Password is `SweetyDemo123!`.

The seed script uses fictional data for today, the first of the current month, and the previous month. It can be rerun without duplicating readings or overwriting existing readings in those slots. Use the seed in a local demo database.

## Tests

```sh
npm test
```

The tests cover date validation and boundaries, glucose validation, report calculations, password hashing, account isolation, and create, edit, and delete operations. The PostgreSQL integration suite creates and removes a temporary schema. Set `TEST_DATABASE_URL` to enable that suite. Unit tests also run without a database.

## API

| Method | Endpoint | Purpose |
| --- | --- | --- |
| POST | `/api/auth/register` | Create a user with name, email, and password |
| POST | `/api/auth/login` | Start a session with email and password |
| POST | `/api/auth/logout` | Clear the session cookie |
| GET | `/api/auth/me` | Restore the current session |
| GET | `/api/readings` | List the signed-in user's readings |
| POST | `/api/readings` | Create a reading |
| PUT | `/api/readings/:id` | Update a reading |
| DELETE | `/api/readings/:id` | Delete a reading |
| GET | `/api/reports?date=YYYY-MM-DD` | Return daily, month-to-date, and previous-month reports |

Reading writes accept `date` as `YYYY-MM-DD`, `slot` as an integer from 1 to 4, and `value` as an integer from 40 to 600 in mg/dl. Login sets an HTTP-only session cookie. Report queries default to today when no date is supplied.

## Screenshots

- [Sign-in screen](docs/screenshots/sign-in.png)
- [Daily overview](docs/screenshots/daily-overview.png)
- [Previous-month report](docs/screenshots/previous-month.png)
- [Validation in the reading form](docs/screenshots/reading-validation.png)
- [Mobile overview](docs/screenshots/mobile-overview.png)

## Notes

- The database stores calendar dates. The API and UI use `APP_TIME_ZONE` to determine today, with `Asia/Kolkata` as the default.
- The four allowed slots and PostgreSQL's unique constraint on user, date, and slot enforce the four-reading limit, even for simultaneous requests. A fifth valid submission must repeat a slot, so the error identifies that slot.
- Month-to-date includes the selected date. The monthly report covers the full calendar month before the selected date. The UI always displays a populated average to one decimal, including trailing zeroes.
- With more time, I'd add automated browser tests to the repository, paginate reading history, and add server-side session revocation.
