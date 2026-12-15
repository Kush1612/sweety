import assert from 'node:assert/strict';
import { test } from 'node:test';
import { todayInZone } from '../../shared/glucose.js';
import { buildReports, reportRanges, validateDate, validateReading } from '../domain.js';

test('validates real calendar days and applies the configured time zone at midnight', () => {
  const now = new Date('2026-10-14T19:00:00Z');
  assert.equal(todayInZone('Asia/Kolkata', now), '2026-10-15');
  assert.equal(todayInZone('UTC', now), '2026-10-14');
  assert.equal(validateDate('2024-02-29', '2026-10-15'), '2024-02-29');
  for (const date of ['2026-02-29', '2026-04-31', '2026-1-2', '0000-01-01']) {
    assert.throws(() => validateDate(date, '2026-10-15'), /valid date/);
  }
  assert.throws(() => validateDate('2026-10-16', '2026-10-15'), /future/);
});

test('rejects missing, fractional, non-numeric, and out-of-range glucose values', () => {
  const date = '2026-10-15';
  const reading = { date, slot: 1 };
  assert.throws(() => validateReading(reading, date), /enter a glucose value/);
  for (const value of [39, 601, 100.5, '100', true]) {
    assert.throws(() => validateReading({ ...reading, value }, date), /whole number between 40 and 600/);
  }
  for (const value of [40, 600]) {
    assert.deepEqual(validateReading({ ...reading, value }, date), [date, 1, value]);
  }
  assert.throws(() => validateReading({ date, slot: 5, value: 100 }, date), /choose a time slot/);
});

test('builds inclusive date ranges, including the previous leap month and January rollover', () => {
  assert.deepEqual(reportRanges('2026-10-15'), {
    daily: { start: '2026-10-15', end: '2026-10-15' },
    monthToDate: { start: '2026-10-01', end: '2026-10-15' },
    monthly: { start: '2026-09-01', end: '2026-09-30' },
  });
  assert.deepEqual(reportRanges('2024-03-01').monthly, { start: '2024-02-01', end: '2024-02-29' });
  assert.deepEqual(reportRanges('2026-01-01').monthly, { start: '2025-12-01', end: '2025-12-31' });
});

test('rounds averages to one decimal and reports an empty period without fabricated values', () => {
  const daily = '2026-10-15';
  const readings = [100, 101, 103].map((value, index) => ({ date: daily, slot: index + 1, value }));
  const report = buildReports(readings, reportRanges(daily));
  assert.equal(report.daily.average, 101.3);
  assert.deepEqual(report.daily.readings, readings);
  assert.equal(report.monthly.count, 0);
  assert.equal(report.monthly.average, null);
  assert.equal(report.monthly.highest, null);
  assert.equal(report.monthly.lowest, null);
});
