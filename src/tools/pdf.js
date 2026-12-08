import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
import { pdfTool } from './PdfTool.jsx';

const lib = () => import('pdf-lib');
const load = async (file) => (await lib()).PDFDocument.load(await file.arrayBuffer());
const save = async (doc, name) => ({ files: [{ name, data: await doc.save() }] });

// "1,3,5-7" -> [0,2,4,5,6]
function pageList(text, total) {
  const out = [];
  for (const part of text.split(',').map((p) => p.trim()).filter(Boolean)) {
    const m = part.match(/^(\d+)(?:\s*-\s*(\d+))?$/);
    const a = m && Number(m[1]);
    const b = m && Number(m[2] ?? m[1]);
    if (!m || a < 1 || b < a || b > total) throw new Error(`"${part}" is not valid. This PDF has ${total} pages.`);
    for (let n = a; n <= b; n++) out.push(n - 1);
  }
  if (!out.length) throw new Error('Type some page numbers, for example 1,3-5');
  return out;
}

// Build a new PDF from chosen pages.
async function pick(file, choose, name) {
  const { PDFDocument } = await lib();
  const source = await load(file);
  const target = await PDFDocument.create();
  const pages = await target.copyPages(source, choose(source.getPageCount()));
  pages.forEach((p) => target.addPage(p));
  return save(target, name);
}
const all = (n) => Array.from({ length: n }, (_, i) => i);

// Draw text at a position measured on the page as the reader sees it, even if it is rotated.
function place(page, text, font, size, fx, fy, degrees, extra = {}) {
  const box = page.getCropBox();
  const r = ((page.getRotation().angle % 360) + 360) % 360;
  const sideways = r === 90 || r === 270;
  const vw = sideways ? box.height : box.width;
  const vh = sideways ? box.width : box.height;
  const x = vw * fx - (font.widthOfTextAtSize(text, size) / 2) * Math.cos((extra.tilt ?? 0) * Math.PI / 180);
  const y = vh * fy - (font.widthOfTextAtSize(text, size) / 2) * Math.sin((extra.tilt ?? 0) * Math.PI / 180);
  const [px, py] = r === 90 ? [box.width - y, x] : r === 180 ? [box.width - x, box.height - y] : r === 270 ? [y, box.height - x] : [x, y];
  page.drawText(text, { x: box.x + px, y: box.y + py, size, font, rotate: degrees(r + (extra.tilt ?? 0)), opacity: extra.opacity ?? 1 });
}

async function stamp(file, name, draw) {
  const { StandardFonts, degrees } = await lib();
  const doc = await load(file);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  doc.getPages().forEach((page, i, pages) => draw(page, i, pages.length, font, degrees));
  return save(doc, name);
}

async function textToPdf(text) {
  const { PDFDocument, StandardFonts } = await lib();
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const lines = [];
  for (const para of text.replace(/\t/g, '    ').split(/\r?\n/)) {
    let line = '';
    for (const word of para.split(' ')) {
      const next = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(next, 11) <= 495) { line = next; continue; }
      if (line) lines.push(line);
      line = '';
      for (const ch of word) {
        if (font.widthOfTextAtSize(line + ch, 11) > 495) { lines.push(line); line = ''; }
        line += ch;
      }
    }
    lines.push(line);
  }
  let page;
  lines.forEach((line, i) => {
    if (i % 48 === 0) page = doc.addPage([595, 842]);
    page.drawText(line, { x: 50, y: 790 - (i % 48) * 15.5, size: 11, font });
  });
  return save(doc, 'text.pdf');
}

async function openForReading(file) {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
  return pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
}

async function toText(file) {
  const pdf = await openForReading(file);
  const out = [];
  for (let n = 1; n <= pdf.numPages; n++) {
    const content = await (await pdf.getPage(n)).getTextContent();
    out.push(`--- Page ${n} ---\n` + content.items.map((i) => (i.str ?? '') + (i.hasEOL ? '\n' : '')).join(''));
  }
  return { text: out.join('\n\n') };
}

async function toImages(file, type, ext) {
  const pdf = await openForReading(file);
  if (pdf.numPages > 50) throw new Error('Please use a PDF with 50 pages or fewer.');
  const files = [];
  for (let n = 1; n <= pdf.numPages; n++) {
    const page = await pdf.getPage(n);
    const viewport = page.getViewport({ scale: 2 });
    const canvas = document.createElement('canvas');
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    await page.render({ canvas, canvasContext: canvas.getContext('2d'), viewport }).promise;
    const blob = await new Promise((done) => canvas.toBlob(done, type, 0.92));
    if (!blob) throw new Error('A page is too large to turn into an image.');
    files.push({ name: `page-${n}.${ext}`, data: blob, type });
  }
  return { files };
}

async function imagesToPdf(images) {
  const { PDFDocument } = await lib();
  const doc = await PDFDocument.create();
  for (const file of images) {
    const bitmap = await createImageBitmap(file);
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0);
    const blob = await new Promise((done) => canvas.toBlob(done, 'image/jpeg', 0.92));
    const img = await doc.embedJpg(await blob.arrayBuffer());
    doc.addPage([img.width, img.height]).drawImage(img, { x: 0, y: 0, width: img.width, height: img.height });
  }
  return save(doc, 'images.pdf');
}

const tool = (group) => (id, name, desc, spec) => ({ id, group, category: 'pdf', name, desc, component: pdfTool(spec) });
const organise = tool('Organise');
const edit = tool('Edit');
const convert = tool('Convert');
const inspect = tool('Inspect');
const pages = (label, value) => ({ label, value });

export const pdfTools = [
  organise('pdf-merge', 'PDF Merge', 'Join files in the order you select them.', { multiple: true, run: async (files) => {
    if (files.length < 2) throw new Error('Choose at least two PDF files.');
    const { PDFDocument } = await lib();
    const doc = await PDFDocument.create();
    for (const f of files) {
      const src = await load(f);
      (await doc.copyPages(src, src.getPageIndices())).forEach((p) => doc.addPage(p));
    }
    return save(doc, 'merged.pdf');
  } }),
  organise('pdf-split', 'PDF Split', 'Save every page as its own file.', { run: async ([f]) => {
    const { PDFDocument } = await lib();
    const src = await load(f);
    if (src.getPageCount() > 100) throw new Error('Please use a PDF with 100 pages or fewer.');
    const files = [];
    for (const i of src.getPageIndices()) {
      const doc = await PDFDocument.create();
      doc.addPage((await doc.copyPages(src, [i]))[0]);
      files.push({ name: `page-${i + 1}.pdf`, data: await doc.save() });
    }
    return { files };
  } }),
  organise('pdf-extract', 'PDF Extract Pages', 'Keep or reorder the pages you list.', { field: pages('Pages in order', '1'), run: ([f], v) => pick(f, (n) => pageList(v, n), 'pages.pdf') }),
  organise('pdf-delete', 'PDF Delete Pages', 'Remove the pages you list.', { field: pages('Pages to remove', '1'), run: ([f], v) => pick(f, (n) => {
    const drop = new Set(pageList(v, n));
    const keep = all(n).filter((i) => !drop.has(i));
    if (!keep.length) throw new Error('You cannot remove every page.');
    return keep;
  }, 'pages-removed.pdf') }),
  organise('pdf-reverse', 'PDF Reverse', 'Put the last page first.', { run: ([f]) => pick(f, (n) => all(n).reverse(), 'reversed.pdf') }),
  organise('pdf-odd', 'PDF Odd Pages', 'Keep pages 1, 3, 5 and so on.', { run: ([f]) => pick(f, (n) => all(n).filter((i) => i % 2 === 0), 'odd.pdf') }),
  organise('pdf-even', 'PDF Even Pages', 'Keep pages 2, 4, 6 and so on.', { run: ([f]) => pick(f, (n) => {
    if (n < 2) throw new Error('This PDF has no even pages.');
    return all(n).filter((i) => i % 2 === 1);
  }, 'even.pdf') }),
  edit('pdf-rotate', 'PDF Rotate', 'Turn every page.', { field: pages('Degrees (90, 180, 270)', '90'), run: async ([f], v) => {
    if (!['90', '180', '270'].includes(v.trim())) throw new Error('Enter 90, 180 or 270.');
    const { degrees } = await lib();
    const doc = await load(f);
    doc.getPages().forEach((p) => p.setRotation(degrees((p.getRotation().angle + Number(v)) % 360)));
    return save(doc, 'rotated.pdf');
  } }),
  edit('pdf-watermark', 'PDF Watermark', 'Add faint diagonal text.', { field: pages('Text', 'CONFIDENTIAL'), run: ([f], v) =>
    stamp(f, 'watermarked.pdf', (p, i, n, font, degrees) => {
      const size = Math.min(60, (p.getWidth() * 0.9) / Math.max(1, font.widthOfTextAtSize(v, 1)));
      place(p, v, font, size, 0.5, 0.5, degrees, { tilt: 45, opacity: 0.25 });
    }) }),
  edit('pdf-numbers', 'PDF Page Numbers', 'Number every page at the bottom.', { run: ([f]) =>
    stamp(f, 'numbered.pdf', (p, i, n, font, degrees) => place(p, `${i + 1} / ${n}`, font, 11, 0.5, 0.03, degrees)) }),
  edit('pdf-header', 'PDF Header', 'Add a line of text at the top.', { field: pages('Header', 'My document'), run: ([f], v) =>
    stamp(f, 'header.pdf', (p, i, n, font, degrees) => place(p, v, font, 11, 0.5, 0.96, degrees)) }),
  edit('pdf-clean', 'PDF Remove Details', 'Clear title, author and similar fields.', { run: async ([f]) => {
    const { PDFDocument } = await lib();
    const src = await load(f);
    const doc = await PDFDocument.create();
    (await doc.copyPages(src, src.getPageIndices())).forEach((p) => doc.addPage(p));
    doc.setProducer('');
    doc.setCreator('');
    return save(doc, 'clean.pdf');
  } }),
  convert('images-pdf', 'Images to PDF', 'One page for each picture.', { accept: 'image/*', multiple: true, run: imagesToPdf }),
  convert('text-pdf', 'Text to PDF', 'Turn typed text into A4 pages.', { textOnly: true, field: { label: 'Your text', value: 'Hello from PocketBench', long: true }, run: (_, v) => textToPdf(v) }),
  convert('pdf-text', 'PDF to Text', 'Copy out selectable text. Scans will be empty.', { run: ([f]) => toText(f) }),
  convert('pdf-png', 'PDF to PNG', 'Save each page as a PNG picture.', { run: ([f]) => toImages(f, 'image/png', 'png') }),
  convert('pdf-jpg', 'PDF to JPG', 'Save each page as a JPG picture.', { run: ([f]) => toImages(f, 'image/jpeg', 'jpg') }),
  inspect('pdf-info', 'PDF Inspector', 'See page count, sizes and details.', { run: async ([f]) => {
    const { PDFDocument } = await lib();
    const doc = await PDFDocument.load(await f.arrayBuffer(), { updateMetadata: false });
    return { text: [`Pages: ${doc.getPageCount()}`, `Size: ${Math.round(f.size / 1024)} KB`, `Title: ${doc.getTitle() ?? '-'}`, `Author: ${doc.getAuthor() ?? '-'}`,
      ...doc.getPages().map((p, i) => `Page ${i + 1}: ${Math.round(p.getWidth())} × ${Math.round(p.getHeight())} pt`)].join('\n') };
  } }),
];

// These also appear in the Text category.
pdfTools.forEach((t) => { if (['pdf-text', 'text-pdf'].includes(t.id)) t.also = 'text'; });
