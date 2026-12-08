import { useState } from 'react';

export default function CopyButton({ text }) {
  const [label, setLabel] = useState('Copy');

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setLabel('Copied');
    } catch {
      setLabel('Copy failed, select the text');
    }
    setTimeout(() => setLabel('Copy'), 2000);
  }

  return <button onClick={copy}>{label}</button>;
}
