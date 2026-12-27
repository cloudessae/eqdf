import { focusRing, inputStyle } from './ui';

const MODES = [['all', 'All pages'], ['range', 'From - to'], ['single', 'Single page']];

// Which pages of one selected document to export
export default function PageChoice({ doc, choice, onChange, disabled }) {
  const number = (part, label) => (
    <label className="flex items-center gap-2 text-sm">
      {label}
      <input id={`${doc}-${part}`} aria-label={`${doc} ${label.toLowerCase()}`} type="number" min="1" max="999" inputMode="numeric" value={choice[part]} disabled={disabled}
        onChange={(e) => onChange({ ...choice, [part]: e.target.value })} className={`${inputStyle} !w-20 !py-1.5`} />
    </label>
  );
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line first:border-t-0 py-3">
      <span className="font-semibold text-sm w-24">{doc}</span>
      <div role="group" aria-label={`Pages of ${doc}`} className="flex gap-1 bg-subtle border border-line rounded-lg p-1">
        {MODES.map(([mode, label]) => (
          <button key={mode} type="button" aria-pressed={choice.mode === mode} disabled={disabled} onClick={() => onChange({ ...choice, mode })}
            className={`rounded-md px-2.5 py-1.5 text-sm font-semibold whitespace-nowrap transition-colors disabled:opacity-50 ${focusRing} ${choice.mode === mode ? 'bg-brand text-white' : 'text-muted hover:text-ink'}`}>
            {label}
          </button>
        ))}
      </div>
      {choice.mode === 'range' && <div className="flex gap-3">{number('from', 'From')}{number('to', 'To')}</div>}
      {choice.mode === 'single' && number('from', 'Page')}
    </div>
  );
}
