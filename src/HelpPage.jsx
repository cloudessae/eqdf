import { useState } from 'react';
import { card, focusRing } from './ui';
import helpContent from './helpContent.json';

const FOLDER = `${import.meta.env.BASE_URL}help/`;
const button = `px-3.5 py-2.5 rounded-lg border border-line bg-surface hover:bg-subtle text-sm font-semibold transition-colors disabled:opacity-50 ${focusRing}`;

// The texts mark button and tab names with <b>
const rich = (text) => text.split(/<b>(.*?)<\/b>/).map((part, i) => (i % 2 ? <strong key={i}>{part}</strong> : part));

const Table = ({ head, rows }) => (
  <table className="w-full text-left border-collapse">
    <thead><tr>{head.map((title) => <th key={title} className="border border-line bg-subtle px-3 py-2 font-semibold">{title}</th>)}</tr></thead>
    <tbody>{rows.map((row) => <tr key={row[0]}>{row.map((cell, i) => <td key={i} className="border border-line px-3 py-2 align-top">{rich(cell)}</td>)}</tr>)}</tbody>
  </table>
);

const Block = ({ block }) => {
  if (block.ol) return <ol className="list-decimal pl-5 space-y-1.5">{block.ol.map((text) => <li key={text}>{rich(text)}</li>)}</ol>;
  if (block.ul) return <ul className="list-disc pl-5 space-y-1.5">{block.ul.map((text) => <li key={text}>{rich(text)}</li>)}</ul>;
  if (block.img) return <img src={`${FOLDER}${block.img}.png`} alt={block.alt} loading="lazy" className="max-w-full max-h-[75vh] mx-auto border border-line rounded-lg" />;
  if (block.note) return <p className="bg-brand-soft border-l-4 border-brand px-3 py-2">{rich(block.note)}</p>;
  if (block.rows) return <Table {...block} />;
  return <p>{rich(block.p)}</p>;
};

const Topic = ({ title, open, children }) => (
  <details open={open} className={`${card} group`}>
    <summary className={`flex items-center justify-between gap-3 p-4 md:px-6 font-semibold cursor-pointer list-none [&::-webkit-details-marker]:hidden rounded-xl ${focusRing}`}>
      {title}
      <svg className="w-5 h-5 shrink-0 text-muted transition-transform group-open:rotate-180" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
    </summary>
    <div className="px-4 pb-4 md:px-6 md:pb-6 space-y-4 text-sm md:text-base leading-relaxed">{children}</div>
  </details>
);

// The operating procedure of one login. The same text is in its PDF in public/help.
export default function HelpPage({ login, saveFile, onBack }) {
  const [state, setState] = useState({ busy: false, error: '' });
  const help = helpContent[login];

  const download = async () => {
    setState({ busy: true, error: '' });
    try {
      const name = `EQDF_Operating_Procedure_${login}_Login.pdf`;
      const response = await fetch(FOLDER + name);
      if (!response.ok) throw new Error('The file was not found.');
      await saveFile(name, new Uint8Array(await response.arrayBuffer()), 'application/pdf');
      setState({ busy: false, error: '' });
    } catch (err) {
      setState({ busy: false, error: 'The procedure could not be downloaded: ' + err.message });
    }
  };

  return (
    <main className="max-w-4xl mx-auto px-4 py-5 md:py-8 space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h1 className="text-xl md:text-2xl font-semibold">Help – {login} Login</h1>
        <div className="flex gap-2">
          <button type="button" onClick={download} disabled={state.busy} className={button}>{state.busy ? 'Downloading...' : 'Download PDF'}</button>
          <button type="button" onClick={onBack} className={button}>Back</button>
        </div>
      </div>
      {state.error && <p role="alert" className="text-sm font-medium text-bad">{state.error}</p>}

      <Topic title="Keep ready" open><Block block={{ ul: help.need }} /></Topic>
      {help.steps.map(({ title, blocks }, i) => (
        <Topic key={title} title={`${i + 1}. ${title}`}>{blocks.map((block, n) => <Block key={n} block={block} />)}</Topic>
      ))}
      <Topic title="Messages and what to do"><Table head={['Message or problem', 'What to do']} rows={help.trouble} /></Topic>
    </main>
  );
}
