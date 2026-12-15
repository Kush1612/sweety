const parse = (date) => new Date(date + 'T00:00:00Z');

export function shiftDay(date, offset) {
  const result = parse(date);
  result.setUTCDate(result.getUTCDate() + offset);
  return result.toISOString().slice(0, 10);
}

export function displayDate(date, options = { day: 'numeric', month: 'short', year: 'numeric' }) {
  return new Intl.DateTimeFormat('en-GB', { ...options, timeZone: 'UTC' }).format(parse(date));
}

export function displayRange({ start, end }) {
  if (!start) return 'No previous month';
  if (start === end) return displayDate(start);
  return `${displayDate(start, { day: 'numeric', month: 'short' })} – ${displayDate(end)}`;
}
