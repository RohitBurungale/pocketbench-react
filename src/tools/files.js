import { pdfTool } from './PdfTool.jsx';
import { textTool } from './TextTool.jsx';

const zipLib = async () => (await import('jszip')).default;
const MB = 1024 * 1024;

const tool = (group, id, name, desc, spec) => ({ id, group, category: 'files', name, desc, component: pdfTool({ accept: '', ...spec }) });

function limit(files, max = 200) {
  const total = files.reduce((s, f) => s + f.size, 0);
  if (total > max * MB) throw new Error(`Please choose less than ${max} MB in total.`);
}
const nice = (n) => (n < 1024 ? `${n} B` : n < MB ? `${(n / 1024).toFixed(1)} KB` : `${(n / MB).toFixed(2)} MB`);
const sha = async (file) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', await file.arrayBuffer())),
  (b) => b.toString(16).padStart(2, '0')).join('');

// Never let two files share a name, or one would silently replace the other.
function unique() {
  const used = new Set();
  return (name) => {
    const dot = name.lastIndexOf('.');
    const [base, ext] = dot > 0 ? [name.slice(0, dot), name.slice(dot)] : [name, ''];
    let out = name;
    for (let n = 2; used.has(out.toLowerCase()); n++) out = `${base} (${n})${ext}`;
    used.add(out.toLowerCase());
    return out;
  };
}

async function zip(entries, name) {
  const JSZip = await zipLib();
  const archive = new JSZip();
  const rename = unique();
  entries.forEach((e) => archive.file(rename(e.name), e.data));
  return { name, data: await archive.generateAsync({ type: 'blob', compression: 'DEFLATE' }), type: 'application/zip' };
}

async function createZip(files) {
  limit(files);
  return { files: [await zip(files.map((f) => ({ name: f.name, data: f })), 'files.zip')] };
}

async function extractZip([file]) {
  limit([file]);
  const JSZip = await zipLib();
  let archive;
  try {
    archive = await JSZip.loadAsync(file);
  } catch {
    throw new Error('This ZIP could not be opened. It may be damaged or password protected.');
  }
  const entries = Object.values(archive.files).filter((e) => !e.dir);
  if (entries.length > 200) throw new Error('This ZIP has more than 200 files.');
  const total = entries.reduce((s, e) => s + (e._data?.uncompressedSize ?? 0), 0);
  if (total > 300 * MB) throw new Error('The unpacked files would be larger than 300 MB.');
  const files = [];
  for (const e of entries) {
    files.push({ name: e.name.split('/').pop(), data: await e.async('blob'), type: 'application/octet-stream' });
  }
  return { text: entries.map((e) => `${e.name}  (${nice(e._data?.uncompressedSize ?? 0)})`).join('\n') || 'The ZIP is empty.', files };
}

async function hexView([file]) {
  const bytes = new Uint8Array(await file.slice(0, 1024).arrayBuffer());
  const rows = [];
  for (let i = 0; i < bytes.length; i += 16) {
    const row = Array.from(bytes.slice(i, i + 16));
    rows.push(`${i.toString(16).padStart(4, '0')}  ${row.map((b) => b.toString(16).padStart(2, '0')).join(' ').padEnd(47)}  ${row.map((b) => (b > 31 && b < 127 ? String.fromCharCode(b) : '.')).join('')}`);
  }
  return { text: rows.join('\n') || 'The file is empty.' };
}

async function groups(files) {
  if (files.length < 2) throw new Error('Choose at least two files.');
  limit(files);
  const map = new Map();
  for (const f of files) {
    const key = await sha(f);
    map.set(key, [...(map.get(key) ?? []), f.name]);
  }
  return [...map.values()];
}

async function compare(files) {
  const found = await groups(files);
  return { text: found.length === 1 ? 'All files have exactly the same content.'
    : `The files are not all the same.\n\n${found.map((g, i) => `Content ${i + 1}: ${g.join(', ')}`).join('\n')}` };
}

async function duplicates(files) {
  const found = (await groups(files)).filter((g) => g.length > 1);
  return { text: found.map((g, i) => `Group ${i + 1}:\n  ${g.join('\n  ')}`).join('\n\n') || 'No duplicates found.' };
}

async function sizes(files) {
  const total = files.reduce((s, f) => s + f.size, 0);
  const rows = [...files].sort((a, b) => b.size - a.size)
    .map((f) => `${nice(f.size).padStart(10)}  ${total ? Math.round((f.size / total) * 100) : 0}%  ${f.name}`);
  return { text: `${files.length} files, ${nice(total)} in total\n\n${rows.join('\n')}` };
}

async function report(files) {
  limit(files);
  const rows = [];
  for (const f of files) rows.push(`${f.name}\n  ${nice(f.size)}, ${f.type || 'unknown type'}\n  SHA-256: ${await sha(f)}`);
  return { text: rows.join('\n\n') };
}

async function batchRename(files, prefix) {
  limit(files);
  const clean = prefix.trim().replace(/[\\/:*?"<>|]/g, '');
  if (!clean) throw new Error('Type a name to start each file with.');
  const entries = files.map((f, i) => {
    const dot = f.name.lastIndexOf('.');
    return { name: `${clean}-${String(i + 1).padStart(3, '0')}${dot > 0 ? f.name.slice(dot) : ''}`, data: f, old: f.name };
  });
  return { text: entries.map((e) => `${e.old} → ${e.name}`).join('\n'), files: [await zip(entries, 'renamed.zip')] };
}

async function load(file) {
  try {
    return await createImageBitmap(file);
  } catch {
    throw new Error(`${file.name} is not a readable image.`);
  }
}
const blobOf = (canvas, type) => new Promise((done, fail) => canvas.toBlob((b) => (b ? done(b) : fail(new Error('An image is too large.'))), type, 0.9));

async function batchImages(files, widthText) {
  limit(files, 100);
  const width = Number(widthText);
  if (!(width >= 16 && width <= 6000)) throw new Error('Enter a width from 16 to 6000.');
  const entries = [];
  for (const f of files) {
    const img = await load(f);
    const w = Math.min(width, img.width); // never enlarge
    const c = document.createElement('canvas');
    c.width = w;
    c.height = Math.max(1, Math.round((img.height * w) / img.width));
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    entries.push({ name: `${f.name.replace(/\.[^.]+$/, '')}.webp`, data: await blobOf(c, 'image/webp') });
  }
  return { files: [await zip(entries, 'resized-images.zip')] };
}

async function contactSheet(files, columnsText) {
  limit(files, 100);
  const columns = Number(columnsText);
  if (!Number.isInteger(columns) || columns < 1 || columns > 8) throw new Error('Enter 1 to 8 columns.');
  if (files.length > 100) throw new Error('Please choose 100 images or fewer.');
  const cell = 300;
  const c = document.createElement('canvas');
  c.width = columns * cell;
  c.height = Math.ceil(files.length / columns) * (cell + 30);
  const x = c.getContext('2d');
  x.fillStyle = 'white';
  x.fillRect(0, 0, c.width, c.height);
  x.fillStyle = 'black';
  x.font = '14px sans-serif';
  x.textAlign = 'center';
  for (let i = 0; i < files.length; i++) {
    const img = await load(files[i]);
    const left = (i % columns) * cell;
    const top = Math.floor(i / columns) * (cell + 30);
    const scale = Math.min((cell - 20) / img.width, (cell - 20) / img.height);
    const w = img.width * scale;
    const h = img.height * scale;
    x.drawImage(img, left + (cell - w) / 2, top + (cell - h) / 2, w, h);
    x.fillText(files[i].name, left + cell / 2, top + cell + 10, cell - 20);
  }
  return { files: [{ name: 'contact-sheet.png', data: await blobOf(c, 'image/png'), type: 'image/png' }] };
}

const MIME = [['html', 'text/html'], ['css', 'text/css'], ['js', 'text/javascript'], ['json', 'application/json'], ['txt', 'text/plain'],
  ['csv', 'text/csv'], ['xml', 'application/xml'], ['pdf', 'application/pdf'], ['zip', 'application/zip'], ['png', 'image/png'],
  ['jpg', 'image/jpeg'], ['gif', 'image/gif'], ['webp', 'image/webp'], ['svg', 'image/svg+xml'], ['mp3', 'audio/mpeg'], ['wav', 'audio/wav'],
  ['mp4', 'video/mp4'], ['webm', 'video/webm'], ['woff2', 'font/woff2'],
  ['docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
  ['xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
  ['pptx', 'application/vnd.openxmlformats-officedocument.presentationml.presentation']];

export const fileTools = [
  tool('ZIP', 'zip-create', 'ZIP Creator', 'Pack several files into one ZIP.', { multiple: true, run: createZip }),
  tool('ZIP', 'zip-extract', 'ZIP Extractor', 'List and download the files inside a ZIP.', { accept: '.zip', run: extractZip }),
  tool('Check', 'hex-viewer', 'Hex Viewer', 'See the first 1,024 bytes of a file.', { run: hexView }),
  tool('Check', 'file-compare', 'File Compare', 'Check whether files have the same content.', { multiple: true, run: compare }),
  tool('Check', 'duplicate-files', 'Duplicate Finder', 'Find identical files in a selection.', { multiple: true, run: duplicates }),
  tool('Check', 'file-sizes', 'File Size Analyzer', 'See which files take the most space.', { multiple: true, run: sizes }),
  tool('Check', 'file-report', 'Multi-File Report', 'Size, type and SHA-256 for many files.', { multiple: true, run: report }),
  { id: 'mime', group: 'Check', category: 'files', name: 'MIME Lookup', desc: 'Search by extension or type.',
    component: textTool({ sample: 'image', run: (s) => MIME.filter(([e, m]) => `.${e} ${m}`.includes(s.trim().toLowerCase())).map(([e, m]) => `.${e}  ${m}`).join('\n') || 'Not in this short list.' }) },
  tool('Batch', 'batch-rename', 'Batch Rename', 'Get numbered copies in a ZIP.', { multiple: true, field: { label: 'New name', value: 'photo' }, run: batchRename }),
  tool('Batch', 'batch-images', 'Batch Image Resizer', 'Resize many pictures to WebP in a ZIP.', { accept: 'image/*', multiple: true, field: { label: 'Maximum width', value: '1200' }, run: batchImages }),
  tool('Batch', 'contact-sheet', 'Contact Sheet', 'Arrange pictures in a labelled grid.', { accept: 'image/*', multiple: true, field: { label: 'Columns', value: '4' }, run: contactSheet }),
];
