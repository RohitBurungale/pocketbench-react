import { useState } from 'react';
import CopyButton from '../components/CopyButton.jsx';

const encode = (s) => btoa(Array.from(new TextEncoder().encode(s), (b) => String.fromCharCode(b)).join(''));
const decode = (s) => new TextDecoder().decode(Uint8Array.from(atob(s.trim()), (c) => c.charCodeAt(0)));

export default function Base64Converter() {
  const [text, setText] = useState('Hello');
  const [msg, setMsg] = useState('');

  function run(convert, done) {
    try {
      setText(convert(text));
      setMsg(done);
    } catch {
      setMsg('That is not valid Base64.');
    }
  }

  return (
    <>
      <textarea value={text} onChange={(e) => setText(e.target.value)} aria-label="Your text" />
      <div className="row">
        <button className="go" onClick={() => run(encode, 'Encoded')}>Encode</button>
        <button onClick={() => run(decode, 'Decoded')}>Decode</button>
        <CopyButton text={text} />
      </div>
      <div id="msg">{msg}</div>
    </>
  );
}
