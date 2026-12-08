import { useEffect, useState } from 'react';
import CopyButton from '../components/CopyButton.jsx';
import { totp } from './totp.js';

export default function Totp() {
  const [secret, setSecret] = useState('');
  const [code, setCode] = useState('');
  const [left, setLeft] = useState(30);
  const [error, setError] = useState('');

  useEffect(() => {
    let old = false;
    async function tick() {
      const now = Math.floor(Date.now() / 1000);
      setLeft(30 - (now % 30));
      if (!secret.trim()) { setCode(''); setError(''); return; }
      try {
        const c = await totp(secret, now);
        if (!old) { setCode(c); setError(''); }
      } catch (e) {
        if (!old) { setCode(''); setError(e.message); }
      }
    }
    tick();
    const timer = setInterval(tick, 1000);
    return () => { old = true; clearInterval(timer); };
  }, [secret]);

  return (
    <>
      <div className="row">
        <label>Secret key{' '}
          <input type="password" value={secret} onChange={(e) => setSecret(e.target.value)} autoComplete="off" />
        </label>
      </div>
      <div id="msg">{error || (!code && 'Paste a Base32 secret. It is not saved.')}</div>
      {code && (
        <>
          <p className="code">{code}</p>
          <p className="muted">New code in {left} seconds</p>
          <CopyButton text={code} />
        </>
      )}
    </>
  );
}
