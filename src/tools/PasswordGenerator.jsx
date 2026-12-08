import { useState } from 'react';
import CopyButton from '../components/CopyButton.jsx';

const CHARS = 'abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789!@#$%&*?';

function makePassword(length) {
  const limit = 256 - (256 % CHARS.length); // avoids favouring some characters
  const byte = new Uint8Array(1);
  let result = '';
  while (result.length < length) {
    crypto.getRandomValues(byte);
    if (byte[0] < limit) result += CHARS[byte[0] % CHARS.length];
  }
  return result;
}

export default function PasswordGenerator() {
  const [length, setLength] = useState(16);
  const [password, setPassword] = useState(() => makePassword(16));

  function changeLength(e) {
    const n = Number(e.target.value);
    setLength(n);
    setPassword(makePassword(n));
  }

  return (
    <>
      <div className="row">
        <label htmlFor="len">Length: {length}</label>
        <input id="len" type="range" min="8" max="64" value={length} onChange={changeLength} />
      </div>
      <input readOnly value={password} aria-label="Password" style={{ width: '100%' }} />
      <div className="row">
        <button className="go" onClick={() => setPassword(makePassword(length))}>New password</button>
        <CopyButton text={password} />
      </div>
    </>
  );
}
