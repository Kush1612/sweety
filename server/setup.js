import { createPool, setupDatabase } from './database.js';

const pool = createPool();
try {
  await setupDatabase(pool);
  console.log('Sweety database is ready.');
} finally {
  await pool.end();
}
