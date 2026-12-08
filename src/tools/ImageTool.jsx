import { useEffect, useState } from 'react';

const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

function Control({ c, value, onChange }) {
  const set = (e) => onChange(c.type === 'range' || c.type === 'number' ? Number(e.target.value) : e.target.value);
  return (
    <label>{c.label}{c.type === 'range' ? ` ${value}` : ''}{' '}
      {c.type === 'select' ? (
        <select value={value} onChange={set}>{c.options.map((o) => <option key={o}>{o}</option>)}</select>
      ) : (
        <input type={c.type} min={c.min} max={c.max} value={value} onChange={set} />
      )}
    </label>
  );
}

// One screen for every image tool. "spec" says which controls to show and how to draw.
function ImageTool({ spec }) {
  const [image, setImage] = useState(null);
  const [values, setValues] = useState(() => Object.fromEntries(spec.controls.map((c) => [c.key, c.value])));
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');

  async function pick(e) {
    const file = e.target.files[0];
    if (!file) return;
    try {
      // SVG files need an <img> element; other formats decode directly.
      let bitmap;
      if (file.type === 'image/svg+xml') {
        const url = URL.createObjectURL(file);
        bitmap = new Image();
        bitmap.src = url;
        await bitmap.decode();
        URL.revokeObjectURL(url);
      } else {
        bitmap = await createImageBitmap(file);
      }
      setImage({ bitmap, size: file.size, type: file.type });
      setError('');
    } catch {
      setImage(null);
      setResult(null);
      setError('This file could not be read as an image.');
    }
  }

  useEffect(() => {
    if (!image) return undefined;
    let cancelled = false;
    try {
      const canvas = spec.draw(image.bitmap, values);
      let type = spec.output?.(values, image.type) ?? (EXT[image.type] ? image.type : 'image/png');
      if (type === 'image/jpeg') {
        const ctx = canvas.getContext('2d');
        ctx.globalCompositeOperation = 'destination-over';
        ctx.fillStyle = 'white';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
      canvas.toBlob((blob) => {
        if (cancelled) return;
        if (!blob) return setError('The image is too large to process.');
        setError('');
        setResult({ url: URL.createObjectURL(blob), size: blob.size, type: blob.type, w: canvas.width, h: canvas.height });
      }, type, values.quality ? values.quality / 100 : 0.92);
    } catch {
      setError('The image could not be processed. Try a smaller one.');
    }
    return () => { cancelled = true; };
  }, [image, values, spec]);

  useEffect(() => () => { if (result) URL.revokeObjectURL(result.url); }, [result]);

  return (
    <>
      <div className="row">
        <input type="file" accept={spec.accept ?? 'image/*'} onChange={pick} aria-label="Choose an image" />
      </div>
      <div className="row">
        {spec.controls.map((c) => (
          <Control key={c.key} c={c} value={values[c.key]} onChange={(v) => setValues((old) => ({ ...old, [c.key]: v }))} />
        ))}
      </div>
      <div id="msg">
        {error || (result
          ? `${result.w} × ${result.h}. Before ${Math.round(image.size / 1024)} KB, after ${Math.round(result.size / 1024)} KB`
          : 'Choose an image. It stays on your device.')}
      </div>
      {result && !error && (
        <>
          <img id="preview" src={result.url} alt="Result" />
          <p><a href={result.url} download={`pocketbench.${EXT[result.type]}`}>Download image</a></p>
        </>
      )}
    </>
  );
}

export const imageTool = (spec) => function Tool() { return <ImageTool spec={spec} />; };
