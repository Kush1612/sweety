import { SLOTS } from '../shared/glucose.js';

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function validateDate(date, today) {
  if (typeof date !== 'string' || !/^(?!0000)\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw new HttpError(400, 'Please enter a valid date.');
  }
  const parsed = new Date(date + 'T00:00:00Z');
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) {
    throw new HttpError(400, 'Please enter a valid date.');
  }
  if (date > today) throw new HttpError(400, 'Date cannot be in the future.');
  return date;
}

export function validateReading({ date, slot, value }, today) {
  if (value == null || value === '') throw new HttpError(400, 'Please enter a glucose value.');
  if (!Number.isInteger(value) || value < 40 || value > 600) {
    throw new HttpError(400, 'Value must be a whole number between 40 and 600 mg/dl.');
  }
  if (!SLOTS.some(({ id }) => id === slot)) {
    throw new HttpError(400, 'Please choose a time slot.');
  }
  return [validateDate(date, today), slot, value];
}

export function reportRanges(date) {
  const monthStart = date.slice(0, 7) + '-01';
  const previousMonthEnd = new Date(monthStart + 'T00:00:00Z');
  previousMonthEnd.setUTCDate(0);
  // The first supported month has no earlier dates in the app.
  const monthEnd = date.startsWith('0001-01') ? null : previousMonthEnd.toISOString().slice(0, 10);
  return {
    daily: { start: date, end: date },
    monthToDate: { start: monthStart, end: date },
    monthly: { start: monthEnd && monthEnd.slice(0, 7) + '-01', end: monthEnd },
  };
}

export function buildReports(readings, ranges) {
  return Object.fromEntries(Object.entries(ranges).map(([period, range]) => {
    const entries = range.start
      ? readings.filter(({ date }) => date >= range.start && date <= range.end)
      : [];
    const values = entries.map(({ value }) => value);
    const count = values.length;
    const stats = count ? {
      count,
      highest: Math.max(...values),
      lowest: Math.min(...values),
      average: Math.round(values.reduce((sum, value) => sum + value, 0) * 10 / count) / 10,
    } : { count: 0, highest: null, lowest: null, average: null };
    return [period, { ...range, ...stats, ...(period === 'daily' && { readings: entries }) }];
  }));
}
