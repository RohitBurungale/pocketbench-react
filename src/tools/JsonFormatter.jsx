import { useState } from 'react';
import CopyButton from '../components/CopyButton.jsx';

export default function JsonFormatter() {
  const [text, setText] = useState('{"name":"PocketBench","tools":6}');
  const [msg, setMsg] = useState('');

  function format(spaces) {
    try {
      setText(JSON.stringify(JSON.parse(text), null, spaces));
      setMsg('Valid JSON');
    } catch (e) {
      setMsg(`Invalid JSON: ${e.message}`);
    }
  }

  return (
    <>
      <textarea value={text} onChange={(e) => setText(e.target.value)} aria-label="Your JSON" />
      <div className="row">
        <button className="go" onClick={() => format(2)}>Format</button>
        <button onClick={() => format(0)}>Minify</button>
        <CopyButton text={text} />
      </div>
      <div id="msg">{msg}</div>
    </>
  );
}
