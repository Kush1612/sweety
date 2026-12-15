import { useEffect, useRef, useState } from 'react';
import { Droplet, Trash2, X } from 'lucide-react';
import { SLOTS } from '../../shared/glucose.js';
import { api } from './api.js';

export function ReadingDialog({ entry, date, slot, today, onClose, onSaved, onExpired }) {
  const dialog = useRef(null);
  const [mode, setMode] = useState('form');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    dialog.current.showModal();
  }, []);

  async function submit(event) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const removing = mode === 'delete';
    const value = fields.get('value');
    const body = removing ? undefined : {
      date: fields.get('date'),
      slot: Number(fields.get('slot')),
      value: value === '' ? null : Number(value),
    };
    setError('');
    setBusy(true);
    try {
      await api(entry ? `/readings/${entry.id}` : '/readings', {
        method: removing ? 'DELETE' : entry ? 'PUT' : 'POST',
        body,
      });
      onSaved(removing ? 'Reading deleted.' : entry ? 'Reading updated.' : 'Reading added.', body?.date);
    } catch (problem) {
      if (problem.status === 401) onExpired();
      else setError(problem.message);
    } finally {
      setBusy(false);
    }
  }

  return <dialog ref={dialog} aria-labelledby="reading-title" onCancel={(event) => {
    event.preventDefault();
    if (!busy) onClose();
  }}>
    <div className="dialog-heading">
      <span className="dialog-symbol" aria-hidden="true">{mode === 'delete' ? <Trash2 size={22} /> : <Droplet size={22} />}</span>
      <h2 id="reading-title">{mode === 'delete' ? 'Delete reading?' : entry ? 'Edit reading' : 'Add reading'}</h2>
      <button type="button" className="icon-button" aria-label="Close" disabled={busy} onClick={onClose}><X size={20} /></button>
    </div>
    <form onSubmit={submit} noValidate>
      <div hidden={mode !== 'form'} className="form-fields">
        <label>Date<input type="date" name="date" required max={today} defaultValue={entry?.date ?? date} /></label>
        <label>Time slot<select name="slot" defaultValue={entry?.slot ?? slot ?? ''}>
          <option value="" disabled>Choose a slot</option>
          {SLOTS.map(({ id, label }) => <option key={id} value={id}>{label}</option>)}
        </select></label>
        <label>Glucose value <span className="muted">(mg/dl)</span><input type="number" inputMode="numeric" name="value" min="40" max="600" step="1" placeholder="e.g. 105" defaultValue={entry?.value ?? ''} /></label>
      </div>
      {mode === 'delete' && <p>This reading will be permanently removed from your log and reports.</p>}
      {error && <p className="error" role="alert">{error}</p>}
      <div className="dialog-actions">
        {entry && mode === 'form' && <button className="link danger-text" type="button" disabled={busy} onClick={() => { setError(''); setMode('delete'); }}>Delete reading</button>}
        {mode === 'delete' && <button type="button" className="secondary" disabled={busy} onClick={() => { setError(''); setMode('form'); }}>Back</button>}
        <button className={mode === 'delete' ? 'danger' : 'primary'} disabled={busy}>{busy ? 'Saving…' : mode === 'delete' ? 'Delete reading' : 'Save reading'}</button>
      </div>
    </form>
  </dialog>;
}
