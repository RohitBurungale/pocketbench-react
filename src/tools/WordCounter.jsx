import { useState } from 'react';

export default function WordCounter() {
  const [text, setText] = useState('Paste or type your text here.');
  const words = text.trim() ? text.trim().split(/\s+/).length : 0;

  return (
    <>
      <textarea value={text} onChange={(e) => setText(e.target.value)} aria-label="Your text" />
      <p id="msg">{words} words, {[...text].length} characters, about {Math.ceil(words / 200)} min to read</p>
    </>
  );
}
