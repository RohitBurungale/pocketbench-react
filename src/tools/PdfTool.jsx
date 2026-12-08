import { useEffect, useState } from 'react';
import CopyButton from '../components/CopyButton.jsx';

// One screen for every PDF tool. The libraries load only when a PDF tool is used.
function PdfTool({ spec }) {
  const [files, setFiles] = useState([]);
  const [value, setValue] = useState(spec.field?.value ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [out, setOut] = useState(null);

  useEffect(() => () => out?.links?.forEach((l) => URL.revokeObjectURL(l.url)), [out]);
  useEffect(() => { setOut(null); setError(''); }, [files, value]);

  async function run() {
    setBusy(true);
    setError('');
    try {
      if (!spec.textOnly && !files.length) throw new Error('Choose a file first.');
      const result = await spec.run(files, value);
      setOut({
        text: result.text,
        links: result.files?.map((f) => ({ name: f.name, audio: f.type === 'audio/wav', url: URL.createObjectURL(new Blob([f.data], { type: f.type ?? 'application/pdf' })) })),
      });
    } catch (e) {
      setOut(null);
      setError(/encrypted/i.test(e.message) ? 'This PDF is password protected, so it cannot be edited here.'
        : /WinAnsi/i.test(e.message) ? 'Only English and Western European characters are supported for PDF text.'
        : e.message || 'This file could not be processed.');
    }
    setBusy(false);
  }

  return (
    <>
      {!spec.textOnly && (
        <div className="row">
          <input type="file" accept={spec.accept ?? 'application/pdf'} multiple={spec.multiple}
            onChange={(e) => setFiles(Array.from(e.target.files))} aria-label="Choose files" />
        </div>
      )}
      {spec.field && (spec.field.long
        ? <textarea value={value} onChange={(e) => setValue(e.target.value)} aria-label={spec.field.label} />
        : <div className="row"><label>{spec.field.label}{' '}<input type={spec.field.type ?? 'text'} autoComplete="off" value={value} onChange={(e) => setValue(e.target.value)} /></label></div>)}
      <div className="row"><button className="go" onClick={run} disabled={busy}>{busy ? 'Working…' : 'Run'}</button></div>
      <div id="msg">{error}</div>
      {out?.text !== undefined && <><pre id="out">{out.text}</pre><CopyButton text={out.text} /></>}
      {out?.links && <ul className="downloads">{out.links.map((l) => <li key={l.url}>{l.audio && <audio controls src={l.url} />} <a href={l.url} download={l.name}>Download {l.name}</a></li>)}</ul>}
    </>
  );
}

export const pdfTool = (spec) => function Tool() { return <PdfTool spec={spec} />; };
