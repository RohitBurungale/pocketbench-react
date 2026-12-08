import { useEffect, useState } from 'react';
import CopyButton from '../components/CopyButton.jsx';

// One screen for every text tool: input boxes on top, live result below.
function TextTool({ sample, second, run }) {
  const [a, setA] = useState(sample);
  const [b, setB] = useState(second ?? '');
  const [out, setOut] = useState('');
  const [error, setError] = useState('');
  const [again, setAgain] = useState(0);

  useEffect(() => {
    let old = false;
    Promise.resolve()
      .then(() => run(a, b))
      .then((r) => { if (!old) { setOut(String(r)); setError(''); } })
      .catch((e) => { if (!old) { setOut(''); setError(e.message || 'That input is not valid.'); } });
    return () => { old = true; };
  }, [a, b, again, run]);

  return (
    <>
      <textarea value={a} onChange={(e) => setA(e.target.value)} aria-label="Input" spellCheck="false" />
      {second !== undefined && (
        <textarea value={b} onChange={(e) => setB(e.target.value)} aria-label="Second input" spellCheck="false" />
      )}
      <div className="row">
        <CopyButton text={out} />
        <button onClick={() => setAgain((n) => n + 1)}>Run again</button>
      </div>
      <div id="msg">{error}</div>
      <pre id="out">{out}</pre>
    </>
  );
}

export const textTool = (spec) => function Tool() { return <TextTool {...spec} />; };
