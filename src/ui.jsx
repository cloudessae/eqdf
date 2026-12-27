import { useState } from 'react';

const LOGO_URL = 'https://www.essae.com/wp-content/uploads/2025/07/Essae-logo-1-scaled-1536x697.webp';

// --- SHARED STYLES (colours are defined in index.css) ---
export const focusRing = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-ink';
export const card = 'bg-surface border border-line rounded-xl shadow-sm';
export const inputStyle = 'w-full bg-field text-ink border border-line rounded-lg px-3 py-2.5 text-base md:text-sm placeholder:text-muted/70 outline-none transition-colors focus:border-brand-ink focus:ring-2 focus:ring-brand-ink/25 disabled:bg-subtle disabled:text-muted read-only:bg-subtle read-only:text-muted';
export const labelStyle = 'block text-sm font-medium text-ink mb-1.5';
export const primaryButton = `w-full bg-brand hover:bg-brand-strong text-white font-semibold rounded-lg px-5 py-3 text-sm transition-colors disabled:opacity-50 ${focusRing}`;
export const secondaryButton = `w-full bg-surface hover:bg-subtle text-ink border border-line font-semibold rounded-lg px-5 py-3 text-sm transition-colors disabled:opacity-50 ${focusRing}`;
export const checkboxStyle = 'w-5 h-5 accent-brand cursor-pointer shrink-0';

export const Logo = ({ className }) => (
  <span className="inline-block bg-white rounded-md p-1.5">
    <img src={LOGO_URL} alt="Essae" className={`${className} object-contain`} />
  </span>
);

export const Field = ({ label, name, className = '', ...props }) => (
  <div className={className}>
    <label htmlFor={name} className={labelStyle}>{label}</label>
    <input id={name} name={name} className={inputStyle} {...props} />
  </div>
);

// Browse for a file; once chosen its name is shown with a button to remove it
export const FileField = ({ label, name, file, onChoose, onRemove, accept }) => {
  const [state, setState] = useState({ busy: false, error: '' });
  const choose = async (e) => {
    const chosen = e.target.files[0];
    e.target.value = ''; // So that the same file can be chosen again
    if (!chosen) return;
    setState({ busy: true, error: '' });
    try { await onChoose(chosen); setState({ busy: false, error: '' }); }
    catch (err) { setState({ busy: false, error: err.message }); }
  };
  return (
    <div className="min-w-0">
      {file ? (
        <>
          <p className={labelStyle}>{label}</p>
          <div className="flex items-center gap-2 border border-line rounded-lg pl-3 pr-1.5 py-1.5 bg-subtle">
            <span className="text-sm truncate grow" title={file.name}>{file.name}</span>
            <button type="button" onClick={onRemove} aria-label={`Remove ${file.name}`} className={`shrink-0 rounded-md px-2 py-1 text-sm font-semibold text-bad hover:bg-surface ${focusRing}`}>Remove</button>
          </div>
        </>
      ) : (
        <>
          <label htmlFor={name} className={labelStyle}>{label}</label>
          <input id={name} type="file" accept={accept} onChange={choose} disabled={state.busy}
            className={`w-full text-sm text-muted border border-line rounded-lg p-1 cursor-pointer file:mr-3 file:rounded-md file:border-0 file:bg-brand-soft file:text-brand-ink file:font-semibold file:px-3 file:py-1.5 file:cursor-pointer disabled:opacity-50 ${focusRing}`} />
        </>
      )}
      {state.busy && <p role="status" className="text-sm text-busy mt-1">Reading the file...</p>}
      {state.error && <p role="alert" className="text-sm text-bad mt-1">{state.error}</p>}
    </div>
  );
};

export const SelectField = ({ label, name, options, className = '', ...props }) => (
  <div className={className}>
    <label htmlFor={name} className={labelStyle}>{label}</label>
    <select id={name} name={name} className={inputStyle.replace(/ read-only:\S+/g, '')} {...props}>
      <option value="">Select</option>
      {options.map((option) => <option key={option} value={option}>{option}</option>)}
    </select>
  </div>
);

export const TextAreaField = ({ label, name, className = '', ...props }) => (
  <div className={className}>
    <label htmlFor={name} className={labelStyle}>{label}</label>
    <textarea id={name} name={name} className={inputStyle} {...props} />
  </div>
);

export const Section = ({ title, note, children }) => (
  <section className={`${card} p-4 md:p-6`}>
    <h2 className="text-base md:text-lg font-semibold text-ink">{title}</h2>
    {note && <p className="text-sm text-muted mt-0.5">{note}</p>}
    {children && <div className="mt-4">{children}</div>}
  </section>
);
