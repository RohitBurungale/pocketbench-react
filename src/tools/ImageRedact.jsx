import { useEffect, useRef, useState } from 'react';

export default function ImageRedact() {
  const [image, setImage] = useState(null);
  const [boxes, setBoxes] = useState([]);
  const [drag, setDrag] = useState(null);
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');
  const canvas = useRef(null);

  async function pick(e) {
    const file = e.target.files[0];
    if (!file) return;
    try {
      setImage(await createImageBitmap(file));
      setBoxes([]);
      setError('');
    } catch {
      setImage(null);
      setError('This file could not be read as an image.');
    }
  }

  // Draw the picture and the boxes, then prepare the download.
  useEffect(() => {
    setUrl('');
    if (!image) return;
    const c = canvas.current;
    c.width = image.width;
    c.height = image.height;
    const x = c.getContext('2d');
    x.drawImage(image, 0, 0);
    x.fillStyle = 'black';
    [...boxes, drag].filter(Boolean).forEach((b) => x.fillRect(b.x, b.y, b.w, b.h));
    if (!drag && boxes.length) setUrl(c.toDataURL('image/png'));
  }, [image, boxes, drag]);

  const point = (e) => {
    const r = canvas.current.getBoundingClientRect();
    return { x: ((e.clientX - r.left) * image.width) / r.width, y: ((e.clientY - r.top) * image.height) / r.height };
  };
  const down = (e) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const p = point(e);
    setDrag({ ...p, w: 0, h: 0, sx: p.x, sy: p.y });
  };
  const move = (e) => {
    if (!drag) return;
    const p = point(e);
    setDrag({ ...drag, x: Math.min(p.x, drag.sx), y: Math.min(p.y, drag.sy), w: Math.abs(p.x - drag.sx), h: Math.abs(p.y - drag.sy) });
  };
  const up = () => {
    if (drag && drag.w > 2 && drag.h > 2) setBoxes([...boxes, drag]);
    setDrag(null);
  };

  return (
    <>
      <div className="row"><input type="file" accept="image/*" onChange={pick} aria-label="Choose an image" /></div>
      <div id="msg">{error || (image ? 'Drag over anything you want to hide.' : 'Choose an image. It stays on your device.')}</div>
      {image && (
        <>
          <canvas ref={canvas} className="redact" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => setDrag(null)} />
          <div className="row">
            <button onClick={() => setBoxes(boxes.slice(0, -1))} disabled={!boxes.length}>Undo</button>
            {url && <a href={url} download="redacted.png">Download image</a>}
          </div>
        </>
      )}
    </>
  );
}
