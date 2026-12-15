export const SLOTS = [
  { id: 1, label: 'Morning (fasting)' },
  { id: 2, label: 'After breakfast' },
  { id: 3, label: 'After lunch' },
  { id: 4, label: 'After dinner' },
];

export function todayInZone(timeZone, now = new Date()) {
  const parts = new Intl.DateTimeFormat('en', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const get = (type) => parts.find((part) => part.type === type).value;
  return [get('year').padStart(4, '0'), get('month'), get('day')].join('-');
}
