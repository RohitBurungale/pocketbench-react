import { imageTool } from './ImageTool.jsx';
import { imageInfo } from './ImageInfo.jsx';
import { canvasOf, copy, pixels, light, kernel, scaled, caption } from './effects.js';

const range = (key, label, min, max, value) => ({ key, label, type: 'range', min, max, value });
const select = (key, label, options) => ({ key, label, type: 'select', options, value: options[0] });
const color = (key, label, value) => ({ key, label, type: 'color', value });
const text = (key, label, value) => ({ key, label, type: 'text', value });

const rgb = (hex) => [1, 3, 5].map((n) => parseInt(hex.slice(n, n + 2), 16));
const png = () => 'image/png';

const make = (group) => (id, name, desc, draw, controls = [], extra = {}) => ({
  id, group, category: 'images', name, desc,
  component: imageTool({ draw, controls, ...extra }),
});
const basic = make('Resize & crop');
const format = make('Convert');
const effect = make('Filters');
const words = make('Text & watermark');
const info = (id, name, desc, mode) => ({ id, group: 'Info', category: 'images', name, desc, component: imageInfo(mode) });

const converter = (from, to, mime) => format(
  `${from}-to-${to}`.toLowerCase(), `${from} to ${to}`, `Turn a ${from} file into ${to}.`, copy, [],
  { accept: { JPG: 'image/jpeg', PNG: 'image/png', WebP: 'image/webp', SVG: 'image/svg+xml', BMP: 'image/bmp' }[from], output: () => mime }
);

function clip(img, w, h, radius) {
  const [c, x] = canvasOf(w, h);
  x.beginPath();
  x.roundRect(0, 0, c.width, c.height, radius);
  x.clip();
  x.drawImage(img, (c.width - img.width) / 2, (c.height - img.height) / 2);
  return c;
}

export const imageTools = [
  basic('compress', 'Image Compressor', 'Make photos smaller with a quality slider.', copy,
    [range('quality', 'Quality', 10, 95, 70)], { output: () => 'image/jpeg' }),
  basic('resize', 'Image Resizer', 'Scale by percentage and keep the shape.', (img, v) => {
    const [c, x] = canvasOf((img.width * v.percent) / 100, (img.height * v.percent) / 100);
    x.drawImage(img, 0, 0, c.width, c.height);
    return c;
  }, [range('percent', 'Size %', 5, 200, 50)]),
  basic('crop', 'Image Cropper', 'Cut the centre to a chosen shape.', (img, v) => {
    const [a, b] = v.ratio.split(':').map(Number);
    const w = Math.min(img.width, (img.height * a) / b);
    return clip(img, w, (w * b) / a, 0);
  }, [select('ratio', 'Shape', ['1:1', '4:3', '3:4', '16:9', '9:16'])]),
  basic('rotate', 'Image Rotator', 'Turn a photo by quarter turns.', (img, v) => {
    const angle = Number(v.angle);
    const turned = angle !== 180;
    const [c, x] = canvasOf(turned ? img.height : img.width, turned ? img.width : img.height);
    x.translate(c.width / 2, c.height / 2);
    x.rotate((angle * Math.PI) / 180);
    x.drawImage(img, -img.width / 2, -img.height / 2);
    return c;
  }, [select('angle', 'Degrees', ['90', '180', '270'])]),
  basic('flip', 'Image Flipper', 'Mirror a photo sideways or upside down.', (img, v) => {
    const [c, x] = canvasOf(img.width, img.height);
    const side = v.direction === 'Sideways';
    x.translate(side ? c.width : 0, side ? 0 : c.height);
    x.scale(side ? -1 : 1, side ? 1 : -1);
    x.drawImage(img, 0, 0);
    return c;
  }, [select('direction', 'Direction', ['Sideways', 'Upside down'])]),
  basic('circle', 'Circle Crop', 'Make a round profile picture.', (img) => {
    const s = Math.min(img.width, img.height);
    return clip(img, s, s, s / 2);
  }, [], { output: png }),
  basic('rounded', 'Rounded Corners', 'Soften the corners of a picture.',
    (img, v) => clip(img, img.width, img.height, (Math.min(img.width, img.height) * v.radius) / 100),
    [range('radius', 'Radius %', 1, 50, 10)], { output: png }),
  basic('border', 'Image Border', 'Add a coloured frame.', (img, v) => {
    const b = (Math.min(img.width, img.height) * v.size) / 100;
    const [c, x] = canvasOf(img.width + b * 2, img.height + b * 2);
    x.fillStyle = v.color;
    x.fillRect(0, 0, c.width, c.height);
    x.drawImage(img, b, b);
    return c;
  }, [range('size', 'Width %', 1, 20, 4), color('color', 'Colour', '#ffffff')]),
  basic('clean', 'Metadata Remover', 'Save a fresh copy without camera and location data.', copy),

  format('convert', 'Image Converter', 'Switch between PNG, JPG and WebP.', copy,
    [select('to', 'Convert to', ['png', 'jpeg', 'webp'])], { output: (v) => `image/${v.to}` }),
  converter('JPG', 'PNG', 'image/png'),
  converter('PNG', 'JPG', 'image/jpeg'),
  converter('JPG', 'WebP', 'image/webp'),
  converter('PNG', 'WebP', 'image/webp'),
  converter('WebP', 'JPG', 'image/jpeg'),
  converter('WebP', 'PNG', 'image/png'),
  converter('SVG', 'PNG', 'image/png'),
  converter('BMP', 'PNG', 'image/png'),

  effect('grayscale', 'Grayscale', 'Turn a colour photo black and white.',
    pixels((d, i) => { d[i] = d[i + 1] = d[i + 2] = light(d, i); })),
  effect('sepia', 'Sepia', 'Give a photo a warm, old look.', pixels((d, i) => {
    const l = light(d, i);
    d[i] = l * 1.2; d[i + 1] = l; d[i + 2] = l * 0.8;
  })),
  effect('invert', 'Invert Colours', 'Make a negative of your picture.',
    pixels((d, i) => { for (let n = 0; n < 3; n++) d[i + n] = 255 - d[i + n]; })),
  effect('adjust', 'Brightness & Contrast', 'Fix photos that are dark or flat.',
    pixels((d, i, v) => { for (let n = 0; n < 3; n++) d[i + n] = (d[i + n] - 128) * (v.contrast / 100) + 128 + v.bright; }),
    [range('bright', 'Brightness', -100, 100, 15), range('contrast', 'Contrast', 50, 200, 110)]),
  effect('blur', 'Blur', 'Soften the whole picture.', (img, v) => scaled(img, v.amount, true),
    [range('amount', 'Strength', 2, 30, 6)]),
  effect('pixelate', 'Pixelate', 'Turn a picture into large blocks.', (img, v) => scaled(img, v.block, false),
    [range('block', 'Block size', 2, 60, 12)]),
  effect('sharpen', 'Sharpen', 'Bring out soft details.', kernel([0, -1, 0, -1, 5, -1, 0, -1, 0])),
  effect('emboss', 'Emboss', 'Create a raised, carved look.', kernel([-2, -1, 0, -1, 1, 1, 0, 1, 2])),
  effect('edges', 'Edge Detection', 'Show only the outlines.', kernel([-1, -1, -1, -1, 8, -1, -1, -1, -1])),
  effect('threshold', 'Threshold', 'Make pure black and white shapes.',
    pixels((d, i, v) => { d[i] = d[i + 1] = d[i + 2] = light(d, i) > v.cut ? 255 : 0; }),
    [range('cut', 'Cut-off', 0, 255, 128)]),
  effect('posterize', 'Posterize', 'Reduce colours for a poster style.',
    pixels((d, i, v) => { const s = 255 / (v.levels - 1); for (let n = 0; n < 3; n++) d[i + n] = Math.round(d[i + n] / s) * s; }),
    [range('levels', 'Levels', 2, 8, 4)]),
  effect('solarize', 'Solarize', 'Invert only the bright parts.',
    pixels((d, i, v) => { for (let n = 0; n < 3; n++) if (d[i + n] > v.cut) d[i + n] = 255 - d[i + n]; }),
    [range('cut', 'Cut-off', 0, 255, 128)]),
  effect('gamma', 'Gamma Correction', 'Adjust the middle tones.',
    pixels((d, i, v) => { for (let n = 0; n < 3; n++) d[i + n] = 255 * (d[i + n] / 255) ** (100 / v.gamma); }),
    [range('gamma', 'Gamma', 30, 250, 130)]),
  effect('duotone', 'Duotone', 'Recolour a photo with two colours.', (img, v) => {
    const a = rgb(v.dark);
    const b = rgb(v.bright);
    return pixels((d, i) => { const t = light(d, i) / 255; for (let n = 0; n < 3; n++) d[i + n] = a[n] + (b[n] - a[n]) * t; })(img);
  }, [color('dark', 'Shadows', '#1a237e'), color('bright', 'Highlights', '#ffcc80')]),
  effect('vignette', 'Vignette', 'Darken the edges of a photo.',
    pixels((d, i, v, x, y, c) => {
      const dist = Math.hypot(x / c.width - 0.5, y / c.height - 0.5) / 0.707;
      const f = 1 - dist ** 2 * (v.strength / 100);
      for (let n = 0; n < 3; n++) d[i + n] *= f;
    }), [range('strength', 'Strength', 10, 100, 60)]),
  effect('grain', 'Film Grain', 'Add a grainy film texture.',
    pixels((d, i, v) => { const r = (Math.random() - 0.5) * v.amount; for (let n = 0; n < 3; n++) d[i + n] += r; }),
    [range('amount', 'Amount', 5, 120, 40)]),
  effect('white-bg', 'Remove White Background', 'Make near-white areas transparent.',
    pixels((d, i, v) => { if (Math.min(d[i], d[i + 1], d[i + 2]) >= 255 - v.tolerance) d[i + 3] = 0; }),
    [range('tolerance', 'Tolerance', 0, 80, 20)], { output: png }),

  words('watermark', 'Watermark', 'Stamp your name on a picture.',
    (img, v) => caption(img, v.text, 0.9, v.size, v.color),
    [text('text', 'Text', '© Your name'), range('size', 'Size', 2, 15, 6), color('color', 'Colour', '#ffffff')]),
  words('meme', 'Meme Maker', 'Add top and bottom captions.',
    (img, v) => caption(caption(img, v.top, 0.1, v.size, '#ffffff'), v.bottom, 0.9, v.size, '#ffffff'),
    [text('top', 'Top', 'TOP TEXT'), text('bottom', 'Bottom', 'BOTTOM TEXT'), range('size', 'Size', 4, 18, 10)]),

  info('dimensions', 'Image Details', 'Check pixel size, file size and format.', 'size'),
  info('palette', 'Colour Palette', 'Find the main colours in a picture.', 'palette'),
  { ...info('ascii', 'Image to ASCII', 'Turn a picture into text art.', 'ascii'), also: 'text' },
  info('image-base64', 'Image to Base64', 'Get a data URL for your code.', 'base64'),
];
