// Image processing helpers. Each effect takes (bitmap, values) and returns a canvas.
export function canvasOf(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return [c, c.getContext('2d', { willReadFrequently: true })];
}

export const copy = (img) => {
  const [c, x] = canvasOf(img.width, img.height);
  x.drawImage(img, 0, 0);
  return c;
};

// Change every pixel. fn edits d[i], d[i+1], d[i+2] (red, green, blue).
export const pixels = (fn) => (img, v) => {
  const c = copy(img);
  const x = c.getContext('2d');
  const data = x.getImageData(0, 0, c.width, c.height);
  const d = data.data;
  for (let i = 0; i < d.length; i += 4) fn(d, i, v, (i / 4) % c.width, Math.floor(i / 4 / c.width), c);
  x.putImageData(data, 0, 0);
  return c;
};

export const light = (d, i) => 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];

// 3x3 kernel, used by sharpen, emboss and edge detection.
export const kernel = (k, bias = 0) => (img) => {
  const c = copy(img);
  const x = c.getContext('2d');
  const { width: w, height: h } = c;
  const src = x.getImageData(0, 0, w, h).data;
  const out = x.createImageData(w, h);
  for (let y = 0; y < h; y++) {
    for (let px = 0; px < w; px++) {
      const i = (y * w + px) * 4;
      for (let ch = 0; ch < 3; ch++) {
        let sum = bias;
        for (let n = 0; n < 9; n++) {
          const sx = Math.min(w - 1, Math.max(0, px + (n % 3) - 1));
          const sy = Math.min(h - 1, Math.max(0, y + Math.floor(n / 3) - 1));
          sum += src[(sy * w + sx) * 4 + ch] * k[n];
        }
        out.data[i + ch] = sum;
      }
      out.data[i + 3] = src[i + 3];
    }
  }
  x.putImageData(out, 0, 0);
  return c;
};

// Shrink and enlarge again: smooth for blur, blocky for pixelate. Works in every browser.
export const scaled = (img, size, smooth) => {
  const [s, sx] = canvasOf(img.width / size, img.height / size);
  sx.imageSmoothingQuality = 'high';
  sx.drawImage(img, 0, 0, s.width, s.height);
  const [c, x] = canvasOf(img.width, img.height);
  x.imageSmoothingEnabled = smooth;
  x.imageSmoothingQuality = 'high';
  x.drawImage(s, 0, 0, c.width, c.height);
  return c;
};

export function caption(img, text, y, size, color) {
  const c = copy(img);
  const x = c.getContext('2d');
  const px = (c.width * size) / 100;
  x.font = `bold ${px}px Impact, sans-serif`;
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.lineWidth = px / 8;
  x.lineJoin = 'round';
  x.strokeStyle = 'black';
  x.fillStyle = color;
  x.strokeText(text, c.width / 2, c.height * y, c.width * 0.95);
  x.fillText(text, c.width / 2, c.height * y, c.width * 0.95);
  return c;
}
