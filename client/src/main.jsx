import { createRoot } from 'react-dom/client';
import { useEffect, useState } from 'react';
import { Brand } from './Brand.jsx';
import { Dashboard } from './Dashboard.jsx';
import { api } from './api.js';
import '@fontsource-variable/manrope';
import '@fontsource/instrument-serif/latin-400.css';
import './style.css';

function Auth({ onLogin }) {
  const [register, setRegister] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [email, setEmail] = useState('');

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    try {
      const result = await api(register ? '/auth/register' : '/auth/login', { method: 'POST', body: fields });
      if (register) {
        setRegister(false);
        setNotice(result.message);
      } else {
        onLogin(result);
      }
    } catch (problem) {
      setError(problem.message);
    } finally {
      setBusy(false);
    }
  }

  return <main className="auth-layout">
    <div className="auth-screen">
      <div className="auth-art" aria-hidden="true" />
      <div className="auth-card">
        <Brand />
        <h1>{register ? 'Create your account' : 'Welcome to Sweety'}</h1>
        <p className="muted">{register ? 'Start your personal blood glucose journal.' : 'Log in to your personal blood glucose journal.'}</p>
        {notice && <p className="notice" role="status">{notice}</p>}
        {error && <p className="error" role="alert">{error}</p>}
        <form onSubmit={submit} key={register}>
          {register && <label>Name<input name="name" autoComplete="name" required maxLength={80} /></label>}
          <label>Email<input name="email" type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} /></label>
          <label>Password<input name="password" type="password" autoComplete={register ? 'new-password' : 'current-password'} required minLength={register ? 8 : undefined} /></label>
          <button className="primary" disabled={busy}>{register ? 'Sign up' : 'Log in'}</button>
        </form>
        <p className="auth-switch">{register ? 'Already have an account?' : 'New to Sweety?'}{' '}
          <button className="link" disabled={busy} onClick={() => { setRegister(!register); setError(''); setNotice(''); }}>{register ? 'Log in' : 'Sign up'}</button>
        </p>
      </div>
    </div>
  </main>;
}

function App() {
  const [session, setSession] = useState(null);
  const [starting, setStarting] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    api('/auth/me').then(setSession).catch((problem) => {
      if (problem.status !== 401) setError(problem.message);
    }).finally(() => setStarting(false));
  }, []);

  if (starting) return <main className="auth-layout"><p role="status">Loading Sweety…</p></main>;
  if (error) return <main className="auth-layout"><div className="auth-card">
    <p className="error" role="alert">{error}</p>
    <button className="primary" onClick={() => window.location.reload()}>Retry</button>
  </div></main>;
  if (!session) return <Auth onLogin={setSession} />;
  return <Dashboard session={session} onLogout={() => setSession(null)} />;
}

createRoot(document.getElementById('root')).render(<App />);
