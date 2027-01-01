import { useState } from 'react';
import { Field, focusRing, secondaryButton } from './ui';

// Gets the FG code and the other details of a machine from the Invoice Details tab of the sheet
export default function InvoiceLookup({ value, onChange, request, onFound, disabled }) {
  const [machines, setMachines] = useState([]);
  const [state, setState] = useState({ busy: false, type: '', text: '' });

  const choose = (machine) => {
    onFound(machine);
    setMachines([]);
    setState({ busy: false, type: 'success', text: `Filled in from invoice ${value.trim()}. Please check the details below.` });
  };

  const find = async () => {
    if (state.busy) return;
    if (!value.trim()) return setState({ busy: false, type: 'error', text: 'Enter the invoice number.' });
    setMachines([]); setState({ busy: true, type: 'loading', text: 'Looking for the invoice...' });
    try {
      const data = await request({ action: 'findInvoice', invoice: value.trim() });
      if (!data.success) return setState({ busy: false, type: 'error', text: data.message || data.error });
      if (data.machines.length === 1) return choose(data.machines[0]);
      setMachines(data.machines);
      setState({ busy: false, type: '', text: '' });
    } catch (err) {
      setState({ busy: false, type: 'error', text: 'Connection Error: ' + err.message });
    }
  };

  return (
    <div className="mb-5 pb-5 border-b border-line">
      <div className="flex flex-col md:flex-row md:items-end gap-3">
        <Field label="Invoice Number (optional)" name="invoiceNumber" value={value} disabled={disabled || state.busy} maxLength="60" className="grow md:max-w-sm"
          onChange={(e) => { setMachines([]); setState({ busy: false, type: '', text: '' }); onChange(e); }}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); find(); } }} />
        <button type="button" onClick={find} disabled={disabled || state.busy} className={`${secondaryButton} md:w-auto !py-2.5`}>Get Details</button>
      </div>
      {state.text && <p role={state.type === 'error' ? 'alert' : 'status'} className={`text-sm font-medium mt-2 ${{ error: 'text-bad', success: 'text-ok' }[state.type] || 'text-busy'}`}>{state.text}</p>}
      {machines.length > 0 && (
        <div className="mt-3">
          <p className="text-sm font-medium mb-2">This invoice has {machines.length} machines. Choose one:</p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2 max-h-72 overflow-y-auto p-1">
            {machines.map((machine, i) => (
              <button key={i} type="button" onClick={() => choose(machine)} className={`text-left border border-line rounded-lg px-3 py-2 hover:bg-subtle transition-colors ${focusRing}`}>
                <span className="block text-sm font-semibold">{machine.machineNumber || 'No machine number'}</span>
                <span className="block text-sm text-muted">FG Code: {machine.fgcode || 'missing'}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
