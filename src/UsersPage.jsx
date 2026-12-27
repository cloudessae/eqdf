import { useEffect, useState } from 'react';
import { Field, Section, focusRing, inputStyle, labelStyle, primaryButton } from './ui';

const ROLE_OPTIONS = [
  { role: 'Branch', label: 'BU', note: 'Branch' },
  { role: 'QA', label: 'MFG', note: 'QA' },
  { role: 'Production', label: 'MFG', note: 'Production' }
];
const EMPTY_USER = { name: '', email: '', role: 'Branch', pass: '' };
const smallButton = `px-3 py-2 rounded-lg border border-line bg-surface hover:bg-subtle text-sm font-semibold transition-colors disabled:opacity-50 ${focusRing}`;

// HO logins only. Code.gs checks this again on every request.
export default function UsersPage({ request, onBack }) {
  const [users, setUsers] = useState(null);
  const [newUser, setNewUser] = useState(EMPTY_USER);
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState({ type: '', text: '' });

  const run = async (payload) => {
    try {
      const data = await request(payload);
      if (!data.success) setMessage({ type: 'error', text: data.message || data.error });
      return data;
    } catch (err) {
      setMessage({ type: 'error', text: 'Connection Error: ' + err.message });
      return { success: false };
    }
  };

  const loadUsers = async () => {
    const data = await run({ action: 'listUsers' });
    if (data.success) setUsers(data.users);
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { loadUsers(); }, []);

  const change = async (payload, onSuccess) => {
    setBusy(true); setMessage({ type: 'loading', text: 'Saving...' });
    const data = await run(payload);
    if (data.success) {
      onSuccess?.();
      setMessage({ type: 'success', text: data.message });
      await loadUsers();
    }
    setBusy(false);
  };

  const addUser = (e) => {
    e.preventDefault();
    if (!newUser.name.trim() || !newUser.email.trim()) return setMessage({ type: 'error', text: 'Please enter a name and mail ID.' });
    return change({ action: 'addUser', ...newUser }, () => setNewUser({ ...EMPTY_USER, role: newUser.role }));
  };

  const handleChange = (e) => setNewUser({ ...newUser, [e.target.name]: e.target.value });
  const colors = { error: 'text-bad', loading: 'text-busy', success: 'text-ok' };
  const term = search.trim().toLowerCase();
  const shown = (users || []).filter((u) => `${u.name} ${u.email} ${u.role}`.toLowerCase().includes(term));
  const groups = [['BU users', ['Branch']], ['MFG users', ['QA', 'Production']]];

  return (
    <main className="max-w-4xl mx-auto px-4 py-5 md:py-8 space-y-4 md:space-y-5">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-xl md:text-2xl font-semibold">Users</h1>
        <button type="button" onClick={onBack} className={smallButton}>Back to entry</button>
      </div>

      <Section title="Add User" note="They can log in straight away with an OTP sent to their mail ID. Rights and OTP skip can be changed in the Users tab of the Google Sheet.">
        <form onSubmit={addUser} noValidate className="space-y-4">
          <fieldset>
            <legend className={labelStyle}>Login</legend>
            <div className="grid grid-cols-3 gap-2 md:max-w-md">
              {ROLE_OPTIONS.map(({ role, label, note }) => (
                <button key={role} type="button" aria-pressed={newUser.role === role} disabled={busy} onClick={() => setNewUser({ ...newUser, role })}
                  className={`border rounded-lg p-2.5 text-left transition-colors ${focusRing} ${newUser.role === role ? 'bg-brand-soft border-brand-ink' : 'bg-surface border-line hover:bg-subtle'}`}>
                  <span className={`block font-semibold ${newUser.role === role ? 'text-brand-ink' : ''}`}>{label}</span>
                  <span className="block text-sm text-muted">{note}</span>
                </button>
              ))}
            </div>
          </fieldset>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Field label="Name" name="name" value={newUser.name} onChange={handleChange} maxLength="40" autoComplete="off" />
            <Field label="Mail ID" name="email" type="email" value={newUser.email} onChange={handleChange} autoComplete="off" placeholder="name@essae.com" />
            <Field label="Password (optional)" name="pass" type="password" value={newUser.pass} onChange={handleChange} autoComplete="new-password" placeholder="At least 8 characters" />
          </div>
          <div className="flex flex-col md:flex-row md:items-center gap-3">
            <button type="submit" disabled={busy} className={`${primaryButton} md:w-auto md:min-w-40`}>Add User</button>
            {message.text && <p role={message.type === 'error' ? 'alert' : 'status'} className={`text-sm font-medium break-words ${colors[message.type]}`}>{message.text}</p>}
          </div>
        </form>
      </Section>

      <Section title="Current Users">
        <input type="search" aria-label="Search users" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by name or mail ID" className={inputStyle} />
        {users === null && !message.text && <p className="text-sm text-muted mt-4">Loading users...</p>}
        {users !== null && groups.map(([title, roles]) => {
          const list = shown.filter((u) => roles.includes(u.role));
          return (
            <div key={title} className="mt-5">
              <h3 className="text-sm font-semibold text-muted">{title} ({list.length})</h3>
              <ul className="divide-y divide-line border-y border-line mt-2">
                {list.map((u) => (
                  <li key={u.name} className="py-2.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className={`font-semibold break-words ${u.active ? '' : 'text-muted'}`}>{u.name}{!u.active && ' (blocked)'}</p>
                      <p className="text-sm text-muted break-all">{u.email}{u.role !== 'Branch' && ` · ${u.role}`}</p>
                    </div>
                    {u.added && (
                      <button type="button" disabled={busy} onClick={() => change({ action: 'setUserActive', name: u.name, active: !u.active })} className={`${smallButton} shrink-0`} aria-label={`${u.active ? 'Block' : 'Unblock'} ${u.name}`}>
                        {u.active ? 'Block' : 'Unblock'}
                      </button>
                    )}
                  </li>
                ))}
              </ul>
              {list.length === 0 && <p className="text-sm text-muted mt-2">No users found.</p>}
            </div>
          );
        })}
      </Section>
    </main>
  );
}
