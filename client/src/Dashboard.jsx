import { useEffect, useState } from 'react';
import {
  Activity, ArrowDown, ArrowUp, CalendarDays, ChevronLeft, ChevronRight, ClipboardList,
  Clock3, Droplets, LayoutDashboard, LogOut, Pencil, Plus, Sunrise, Sunset, Sun, Utensils,
} from 'lucide-react';
import { SLOTS, todayInZone } from '../../shared/glucose.js';
import { api } from './api.js';
import { Brand } from './Brand.jsx';
import { displayDate, displayRange, shiftDay } from './dates.js';
import { ReadingDialog } from './ReadingDialog.jsx';

const PERIODS = { daily: 'Daily', monthToDate: 'Month-to-date', monthly: 'Previous month' };
const SLOT_ICONS = [Sunrise, Utensils, Sun, Sunset];
const METRICS = [
  { key: 'average', label: 'Average', Icon: Activity, color: 'green' },
  { key: 'highest', label: 'Highest', Icon: ArrowUp, color: 'peach' },
  { key: 'lowest', label: 'Lowest', Icon: ArrowDown, color: 'blue' },
  { key: 'count', label: 'Readings', Icon: Droplets, color: 'purple' },
];

export function Dashboard({ session, onLogout }) {
  const { user, timeZone } = session;
  const today = todayInZone(timeZone);
  const [date, setDate] = useState(today);
  const [page, setPage] = useState('overview');
  const [period, setPeriod] = useState('daily');
  const [result, setResult] = useState(null);
  const [dialog, setDialog] = useState(null);
  const [notice, setNotice] = useState('');
  const [actionError, setActionError] = useState('');
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let current = true;
    const path = page === 'overview' ? `/reports?date=${encodeURIComponent(date)}` : '/readings';
    api(path).then((data) => {
      if (current) setResult({ path, revision, data });
    }).catch((error) => {
      if (!current) return;
      if (error.status === 401) onLogout();
      else setResult({ path, revision, error: error.message });
    });
    return () => { current = false; };
  }, [date, page, revision, onLogout]);

  async function logout() {
    try {
      await api('/auth/logout', { method: 'POST' });
      onLogout();
    } catch (error) {
      setActionError(error.message);
    }
  }

  function saved(message, entryDate) {
    setDialog(null);
    setNotice(message);
    if (entryDate && page === 'overview') setDate(entryDate);
    setRevision((value) => value + 1);
  }

  const path = page === 'overview' ? `/reports?date=${encodeURIComponent(date)}` : '/readings';
  const response = result?.path === path && result?.revision === revision ? result : null;
  const report = response?.data?.[period];
  const daily = response?.data?.daily;

  return <div className="app-shell">
    <aside className="sidebar">
      <Brand />
      <nav aria-label="Main navigation">
        <button onClick={() => setPage('overview')} aria-current={page === 'overview' ? 'page' : undefined}><LayoutDashboard size={18} /> Overview</button>
        <button onClick={() => setPage('history')} aria-current={page === 'history' ? 'page' : undefined}><ClipboardList size={18} /> Reading history</button>
      </nav>
      <div className="profile">
        <span className="avatar" aria-hidden="true">{user.name.trim().split(/\s+/).slice(0, 2).map((word) => Array.from(word)[0]).join('').toUpperCase()}</span>
        <div><strong>{user.name}</strong><span>{user.email}</span></div>
        <button className="icon-button" onClick={logout} aria-label="Log out" title="Log out"><LogOut size={18} /></button>
      </div>
    </aside>
    <main className="workspace">
      <div className="workspace-inner">
        <header className={page === 'overview' ? 'page-header overview-hero' : 'page-header'}>
          <div><h1>{page === 'overview' ? 'Glucose overview' : 'Reading history'}</h1>
            <p>{page === 'overview' ? 'Log your readings and review your glucose patterns.' : 'Review and manage your saved glucose readings.'}</p></div>
          <button className="primary" onClick={() => { setNotice(''); setDialog({}); }}><Plus size={18} /> Add reading</button>
        </header>
        {notice && <p className="notice" role="status">{notice}</p>}
        {actionError && <p className="error" role="alert">{actionError}</p>}
        {page === 'overview' && <div className="date-toolbar">
          <div className="date-label"><CalendarDays size={19} /><strong>{displayDate(date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</strong>
            {date === today && <span className="today-label">Today</span>}</div>
          <div className="date-controls">
            <button className="icon-button" aria-label="Previous day" disabled={date === '0001-01-01'} onClick={() => setDate(shiftDay(date, -1))}><ChevronLeft size={19} /></button>
            <input aria-label="Report date" className="date-input" type="date" min="0001-01-01" max={today} value={date} onChange={(event) => {
              if (event.target.value && event.target.validity.valid) setDate(event.target.value);
            }} />
            <button className="icon-button" aria-label="Next day" disabled={date >= today} onClick={() => setDate(shiftDay(date, 1))}><ChevronRight size={19} /></button>
          </div>
        </div>}
        {response?.error && <div className="error" role="alert">{response.error}{' '}<button className="link" onClick={() => setRevision((value) => value + 1)}>Retry</button></div>}
        {!response && <p className="muted" role="status">Loading {page === 'overview' ? 'reports' : 'readings'}…</p>}
        {page === 'overview' && <>
          <section className="report-section" aria-labelledby="report-heading">
            <div className="section-heading"><div><h2 id="report-heading">Glucose report</h2><p>{report ? displayRange(report) : 'Selected date'}</p></div>
              <div className="periods" role="group" aria-label="Report period">
                {Object.entries(PERIODS).map(([key, label]) => <button key={key} aria-pressed={period === key} onClick={() => setPeriod(key)}>{label}</button>)}
              </div>
            </div>
            {report && <>
              <div className="metrics">
                {METRICS.map(({ key, label, Icon, color }) => <div className={`metric ${color}`} key={key}>
                  <span className="metric-icon"><Icon size={19} /></span>
                  <p>{label}</p>
                  <div className="metric-value">{key === 'average' ? report.average?.toFixed(1) ?? '—' : report[key] ?? '—'}
                    {key !== 'count' && <span>mg/dl</span>}
                  </div>
                </div>)}
              </div>
              {report.count === 0 && <p className="empty" role="status">No readings for this period yet.</p>}
            </>}
          </section>
          {daily && <div className="daily-layout">
            <section className="log-panel" aria-labelledby="daily-heading">
              <div className="section-heading log-heading">
                <div><h2 id="daily-heading">Daily log</h2><p>{displayDate(date)}</p></div>
                <div className="progress"><span>{daily.count} of 4 logged</span><div aria-hidden="true">{SLOTS.map(({ id }) => <i className={id <= daily.count ? 'filled' : ''} key={id} />)}</div></div>
              </div>
              <ul className="slot-list">
                {SLOTS.map(({ id, label }, index) => {
                  const reading = daily.readings.find((item) => item.slot === id);
                  const SlotIcon = SLOT_ICONS[index];
                  return <li className="slot-row" key={id}>
                    <span className="slot-icon"><SlotIcon size={19} /></span>
                    <div className="slot-name"><strong>{label}</strong>{!reading && <span>No reading</span>}</div>
                    {reading ? <><strong className="slot-value">{reading.value} <span>mg/dl</span></strong>
                      <button className="icon-button" aria-label={`Edit ${label} reading`} onClick={() => setDialog({ entry: reading })}><Pencil size={16} /></button></>
                      : <button className="secondary slot-add" aria-label={`Add ${label} reading`} onClick={() => setDialog({ slot: id })}><Plus size={16} /> Add</button>}
                  </li>;
                })}
              </ul>
            </section>
            <DailyChart readings={daily.readings} />
          </div>}
        </>}
        {page === 'history' && response?.data && <section className="log-panel history" aria-label="Saved readings">
          {response.data.readings.length === 0 ? <p className="empty"><Clock3 size={19} /> Your saved readings will appear here.</p> :
            <div className="table-scroll"><table>
              <thead><tr><th>Date</th><th>Time slot</th><th>Glucose</th><th><span className="sr-only">Actions</span></th></tr></thead>
              <tbody>{response.data.readings.map((entry) => {
                const label = SLOTS.find(({ id }) => id === entry.slot).label;
                return <tr key={entry.id}><td>{displayDate(entry.date)}</td><td>{label}</td>
                  <td><strong>{entry.value}</strong> <span className="muted">mg/dl</span></td>
                  <td><button className="icon-button" aria-label={`Edit ${label} reading on ${displayDate(entry.date)}`} onClick={() => setDialog({ entry })}><Pencil size={16} /></button></td></tr>;
              })}</tbody>
            </table></div>}
        </section>}
      </div>
    </main>
    {dialog && <ReadingDialog {...dialog} date={page === 'overview' ? date : today} today={today} onClose={() => setDialog(null)} onSaved={saved} onExpired={onLogout} />}
  </div>;
}

const CHART_LABELS = ['Fasting', 'Breakfast', 'Lunch', 'Dinner'];

function DailyChart({ readings }) {
  const maximum = Math.max(0, ...readings.map(({ value }) => value));
  const step = Math.max(50, Math.ceil(maximum / 150) * 50);
  const ticks = [3 * step, 2 * step, step, 0];

  return <section className="chart-panel" aria-labelledby="chart-heading">
    <div className="section-heading chart-heading">
      <div><h2 id="chart-heading">Glucose by slot</h2><p>mg/dl</p></div>
      <span className="chart-icon" aria-hidden="true"><Activity size={19} /></span>
    </div>
    {readings.length === 0 ? <p className="chart-empty">Add a reading to see it here.</p> :
      <div className="chart" aria-hidden="true">
        <div className="chart-axis">{ticks.map((tick) => <span key={tick}>{tick}</span>)}</div>
        <div className="chart-grid" />
        {SLOTS.map(({ id }, index) => {
          const reading = readings.find(({ slot }) => slot === id);
          return <div className="chart-column" key={id}>
            {reading && <div className="chart-bar" style={{ height: `${reading.value / ticks[0] * 100}%` }}><span>{reading.value}</span></div>}
            <span className="chart-label">{CHART_LABELS[index]}</span>
          </div>;
        })}
      </div>}
  </section>;
}
