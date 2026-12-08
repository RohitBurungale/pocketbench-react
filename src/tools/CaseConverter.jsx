import { useState } from 'react';
import CopyButton from '../components/CopyButton.jsx';

const titleCase = (v) => v.toLowerCase().replace(/(^|\s)(\S)/g, (m, a, b) => a + b.toUpperCase());

export default function CaseConverter() {
  const [text, setText] = useState('make this a title');

  return (
    <>
      <textarea value={text} onChange={(e) => setText(e.target.value)} aria-label="Your text" />
      <div className="row">
        <button className="go" onClick={() => setText(text.toUpperCase())}>UPPERCASE</button>
        <button onClick={() => setText(text.toLowerCase())}>lowercase</button>
        <button onClick={() => setText(titleCase(text))}>Title Case</button>
        <CopyButton text={text} />
      </div>
    </>
  );
}
