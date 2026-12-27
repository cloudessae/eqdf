import { useState } from 'react';
import { Field, Section, checkboxStyle, primaryButton, secondaryButton } from './ui';

// Only for logins made with an OTP. Code.gs checks this again before saving.
export default function PasswordPage({ request, userName, hasPassword, onSaved, onBack }) {
  const [password, setPassword] = useState('');
  const [repeat, setRepeat] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');

  const save = async (e) => {
    e.preventDefault();
    if (password.length < 8) return setError('Password must have at least 8 characters.');
    if (password !== repeat) return setError('The two passwords do not match.');
    setBusy(true); setError('');
    try {
      const data = await request({ action: 'setPassword', pass: password });
      if (data.success) { setSaved(true); onSaved(); }
      else setError(data.message || data.error);
    } catch (err) {
      setError('Connection Error: ' + err.message);
    }
    setBusy(false);
  };

  return (
    <main className="max-w-md mx-auto px-4 py-6 md:py-10">
      {saved ? (
        <Section title="Password Saved">
          <p role="status" className="text-sm text-ok font-medium mb-4">Next time, you can log in with your mail ID and this password.</p>
          <button onClick={onBack} className={primaryButton}>Continue</button>
        </Section>
      ) : (
        <Section title={hasPassword ? 'Change Password' : 'Create Password'} note="Use it to log in without waiting for an OTP. Your old password will stop working.">
          <form onSubmit={save} noValidate className="space-y-4">
            <input type="text" name="username" value={userName} readOnly autoComplete="username" hidden />
            <Field label="New password" name="newPassword" type={show ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" placeholder="At least 8 characters" maxLength="100" />
            <Field label="Repeat password" name="repeatPassword" type={show ? 'text' : 'password'} value={repeat} onChange={(e) => setRepeat(e.target.value)} autoComplete="new-password" maxLength="100" />
            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} className={checkboxStyle} /> Show password
            </label>
            {error && <p role="alert" className="text-sm font-medium text-bad">{error}</p>}
            <button type="submit" disabled={busy} className={primaryButton}>{busy ? 'Saving...' : 'Save Password'}</button>
            <button type="button" onClick={onBack} disabled={busy} className={secondaryButton}>{hasPassword ? 'Cancel' : 'Skip for Now'}</button>
          </form>
        </Section>
      )}
    </main>
  );
}
