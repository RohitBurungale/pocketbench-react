import { useState } from 'react';
import CopyButton from '../components/CopyButton.jsx';
import { canvasOf } from './effects.js';

const read = (file) => new Promise((resolve, reject) => {
  const r = new FileReader();
  r.onload = () => resolve(r.result);
  r.onerror = reject;
  r.readAsDataURL(file);
});

function palette(bitmap) {
  const [c, x] = canvasOf(80, 80);
  x.drawImage(bitmap, 0, 0, c.width, c.height);
  const d = x.getImageData(0, 0, 80, 80).data;
  const counts = {};
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 128) continue;
    const hex = '#' + [0, 1, 2].map((n) => Math.min(255, Math.round(d[i + n] / 32) * 32).toString(16).padStart(2, '0')).join('');
    counts[hex] = (counts[hex] || 0) + 1;
  }
  return Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([hex]) => hex);
}

function ascii(bitmap) {
  const w = Math.min(100, bitmap.width);
  const [c, x] = canvasOf(w, (bitmap.height / bitmap.width) * w * 0.5);
  x.fillStyle = 'white';
  x.fillRect(0, 0, c.width, c.height);
  x.drawImage(bitmap, 0, 0, c.width, c.height);
  const d = x.getImageData(0, 0, c.width, c.height).data;
  const chars = '@%#*+=-:. ';
  let out = '';
  for (let i = 0; i < d.length; i += 4) {
    out += chars[Math.round(((0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) / 255) * (chars.length - 1))];
    if ((i / 4 + 1) % c.width === 0) out += '\n';
  }
  return out;
}

function ImageInfo({ mode }) {
  const [info, setInfo] = useState(null);
  const [error, setError] = useState('');

  async function pick(e) {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const bitmap = await createImageBitmap(file);
      setInfo({ file, w: bitmap.width, h: bitmap.height, colors: palette(bitmap), art: ascii(bitmap), data: await read(file) });
      setError('');
    } catch {
      setInfo(null);
      setError('This file could not be read as an image.');
    }
  }

  return (
    <>
      <div className="row"><input type="file" accept="image/*" onChange={pick} aria-label="Choose an image" /></div>
      <div id="msg">{error || (!info && 'Choose an image. It stays on your device.')}</div>
      {info && mode === 'size' && (
        <p>{info.w} × {info.h} pixels, {Math.round(info.file.size / 1024)} KB, {info.file.type}, ratio {(info.w / info.h).toFixed(2)}:1</p>
      )}
      {info && mode === 'palette' && (
        <div className="row">
          {info.colors.map((c) => (
            <span key={c} className="swatch"><i style={{ background: c }} />{c}</span>
          ))}
        </div>
      )}
      {info && mode === 'ascii' && (
        <>
          <pre className="ascii">{info.art}</pre>
          <div className="row"><CopyButton text={info.art} /></div>
        </>
      )}
      {info && mode === 'base64' && (
        <>
          <textarea readOnly value={info.data} aria-label="Base64 result" />
          <div className="row"><CopyButton text={info.data} /></div>
        </>
      )}
    </>
  );
}

export const imageInfo = (mode) => function Tool() { return <ImageInfo mode={mode} />; };
