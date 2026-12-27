import { useEffect, useRef, useState } from 'react';
import { focusRing } from './ui';
import { THEMES } from './themes';

export default function AccountMenu({ name, role, email, theme, onTheme, password, onPassword, onLogout, disabled }) {
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  const button = useRef(null);

  useEffect(() => {
    if (!open) return;
    const onPointer = (e) => { if (!box.current.contains(e.target)) setOpen(false); };
    const onKey = (e) => { if (e.key === 'Escape') { setOpen(false); button.current.focus(); } };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('pointerdown', onPointer); document.removeEventListener('keydown', onKey); };
  }, [open]);

  const item = `w-full text-left rounded-lg px-3 py-2.5 text-sm font-semibold hover:bg-subtle transition-colors disabled:opacity-50 ${focusRing}`;

  return (
    <div ref={box} className="relative">
      <button ref={button} type="button" aria-label={`User account: ${name}`} aria-expanded={open} aria-controls="account-menu" onClick={() => setOpen(!open)}
        className={`flex items-center gap-2.5 rounded-lg border border-line bg-surface hover:bg-subtle px-2 py-1.5 transition-colors ${focusRing}`}>
        <span className="w-8 h-8 rounded-full bg-brand text-white text-sm font-semibold flex items-center justify-center" aria-hidden="true">{name.charAt(0).toUpperCase()}</span>
        <span className="hidden md:block text-left max-w-40">
          <span className="block text-sm font-semibold leading-tight truncate">{name}</span>
          <span className="block text-xs text-muted">{role}</span>
        </span>
        <svg className="w-4 h-4 text-muted" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
      </button>

      {open && (
        <div id="account-menu" role="region" aria-label="User account" className="absolute right-0 top-full mt-2 z-20 w-72 bg-surface border border-line rounded-xl shadow-lg p-2">
          <div className="px-3 py-2">
            <p className="font-semibold break-words">{name}</p>
            <p className="text-sm text-muted break-words">{role}{email && ` · ${email}`}</p>
          </div>

          <div className="border-t border-line mt-1 pt-3 pb-2 px-3">
            <p id="theme-label" className="text-sm font-semibold mb-2">Theme</p>
            <div role="group" aria-labelledby="theme-label" className="grid grid-cols-2 gap-2">
              {THEMES.map(([id, label]) => (
                <button key={id} type="button" aria-pressed={theme === id} onClick={() => onTheme(id)}
                  className={`flex items-center gap-2 rounded-lg border px-2 py-2 text-sm transition-colors ${focusRing} ${theme === id ? 'border-brand-ink bg-brand-soft text-brand-ink font-semibold' : 'border-line hover:bg-subtle'}`}>
                  <span data-theme={id} className="w-5 h-5 shrink-0 rounded-full border border-line bg-page flex items-center justify-center" aria-hidden="true">
                    <span className="w-2.5 h-2.5 rounded-full bg-brand" />
                  </span>
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="border-t border-line mt-1 pt-1">
            {password.allowed
              ? <button type="button" className={item} disabled={disabled} onClick={() => { setOpen(false); onPassword(); }}>{password.exists ? 'Change password' : 'Create password'}</button>
              : <p className="px-3 py-2.5 text-sm text-muted">To change your password, log in using OTP.</p>}
            <button type="button" className={`${item} text-bad`} disabled={disabled} onClick={onLogout}>Logout</button>
          </div>
        </div>
      )}
    </div>
  );
}
