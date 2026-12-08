import { pdfTool } from './PdfTool.jsx';
import { recorder } from './Recorder.jsx';
import Metronome from './Metronome.jsx';

const RATE = 44100;
const tool = (group, id, name, desc, component) => ({ id, group, category: 'media', name, desc, component });

// ---------- audio helpers: a track is a list of channels (Float32Array) ----------
async function decode(file) {
  if (file.size > 50 * 1024 * 1024) throw new Error('Please use a file under 50 MB.');
  let buffer;
  try {
    buffer = await new OfflineAudioContext(1, 1, RATE).decodeAudioData(await file.arrayBuffer());
  } catch {
    throw new Error('No audio could be read from this file.');
  }
  if (buffer.duration > 900) throw new Error('Please use audio shorter than 15 minutes.');
  return Array.from({ length: buffer.numberOfChannels }, (_, i) => buffer.getChannelData(i));
}

function wav(channels) {
  const n = channels.length;
  const frames = channels[0].length;
  const view = new DataView(new ArrayBuffer(44 + frames * n * 2));
  const word = (at, s) => [...s].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  word(0, 'RIFF'); view.setUint32(4, 36 + frames * n * 2, true); word(8, 'WAVE');
  word(12, 'fmt '); view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, n, true);
  view.setUint32(24, RATE, true); view.setUint32(28, RATE * n * 2, true); view.setUint16(32, n * 2, true); view.setUint16(34, 16, true);
  word(36, 'data'); view.setUint32(40, frames * n * 2, true);
  let at = 44;
  for (let i = 0; i < frames; i++) {
    for (let c = 0; c < n; c++) {
      view.setInt16(at, Math.max(-1, Math.min(1, channels[c][i])) * 32767, true);
      at += 2;
    }
  }
  return view.buffer;
}
const output = (channels, name) => ({ files: [{ name, data: wav(channels), type: 'audio/wav' }] });

function number(text, min, max) {
  const n = Number(text);
  if (!String(text).trim() || !(n >= min && n <= max)) throw new Error(`Enter a number from ${min} to ${max}.`);
  return n;
}
const peak = (channels) => channels.reduce((m, c) => c.reduce((p, v) => Math.max(p, Math.abs(v)), m), 0);

function audio(id, name, desc, change, field) {
  return tool('Edit audio', id, name, desc, pdfTool({
    accept: 'audio/*,video/*', field, run: async ([f], v) => output(change(await decode(f), v), `${id}.wav`),
  }));
}

function resample(channels, speed) {
  const length = Math.max(1, Math.floor(channels[0].length / speed));
  return channels.map((c) => Float32Array.from({ length }, (_, i) => {
    const at = i * speed;
    const a = Math.floor(at);
    return c[a] + ((c[a + 1] ?? c[a]) - c[a]) * (at - a);
  }));
}

function fade(channels) {
  const n = Math.min(RATE / 2, Math.floor(channels[0].length / 2));
  return channels.map((c) => {
    const out = c.slice();
    for (let i = 0; i < n; i++) { out[i] *= i / n; out[out.length - 1 - i] *= i / n; }
    return out;
  });
}

// Drop 20 ms blocks that are nearly silent.
function trimSilence(channels) {
  const block = Math.round(RATE * 0.02);
  const keep = [];
  for (let at = 0; at < channels[0].length; at += block) {
    if (peak(channels.map((c) => c.subarray(at, at + block))) > 0.01) keep.push(at);
  }
  if (!keep.length) throw new Error('The whole file is silent.');
  return channels.map((c) => {
    const parts = keep.map((at) => c.subarray(at, at + block));
    const out = new Float32Array(parts.reduce((s, p) => s + p.length, 0));
    parts.reduce((at, p) => { out.set(p, at); return at + p.length; }, 0);
    return out;
  });
}

async function join(files) {
  if (files.length < 2) throw new Error('Choose at least two audio files.');
  const tracks = [];
  for (const f of files) tracks.push(await decode(f));
  const total = tracks.reduce((s, t) => s + t[0].length, 0);
  if (total > RATE * 900) throw new Error('The joined audio would be longer than 15 minutes.');
  const out = [new Float32Array(total), new Float32Array(total)];
  tracks.reduce((at, t) => {
    out[0].set(t[0], at);
    out[1].set(t[1] ?? t[0], at);
    return at + t[0].length;
  }, 0);
  return output(out, 'joined.wav');
}

async function inspect([f]) {
  const channels = await decode(f);
  const c = document.createElement('canvas');
  c.width = 800;
  c.height = 160;
  const x = c.getContext('2d');
  x.fillStyle = 'white';
  x.fillRect(0, 0, 800, 160);
  x.fillStyle = '#1f4fd8';
  const step = Math.max(1, Math.floor(channels[0].length / 800));
  for (let i = 0; i < 800; i++) {
    const h = Math.max(1, peak([channels[0].subarray(i * step, (i + 1) * step)]) * 150);
    x.fillRect(i, 80 - h / 2, 1, h);
  }
  const blob = await new Promise((done) => c.toBlob(done, 'image/png'));
  return {
    text: `Length: ${(channels[0].length / RATE).toFixed(2)} seconds\nChannels: ${channels.length}\nPeak level: ${Math.round(peak(channels) * 100)}%\nSize: ${Math.round(f.size / 1024)} KB`,
    files: [{ name: 'waveform.png', data: blob, type: 'image/png' }],
  };
}

// ---------- sound generators ----------
const make = (seconds, fn) => Float32Array.from({ length: Math.round(seconds * RATE) }, (_, i) => fn(i / RATE, i));
const sine = (hz, t) => Math.sin(2 * Math.PI * hz * t);

function sound(id, name, desc, field, create) {
  return tool('Make sounds', id, name, desc, pdfTool({
    textOnly: true, field, run: (_, v) => output(fade2(create(v)), `${id}.wav`),
  }));
}
// A very short fade stops clicks at the start and end.
const fade2 = (channels) => channels.map((c) => {
  const n = Math.min(200, c.length >> 1);
  for (let i = 0; i < n; i++) { c[i] *= i / n; c[c.length - 1 - i] *= i / n; }
  return c;
});

function noise(kind) {
  let a = 0;
  let b = 0;
  let c = 0;
  return make(10, () => {
    const white = Math.random() * 2 - 1;
    if (kind === 'white') return white * 0.3;
    if (kind === 'brown') { a = (a + 0.02 * white) / 1.02; return a * 3.5; }
    a = 0.99765 * a + white * 0.099046;
    b = 0.963 * b + white * 0.2965164;
    c = 0.57 * c + white * 1.0526913;
    return (a + b + c + white * 0.1848) * 0.08;
  });
}

const ROWS = [697, 770, 852, 941];
const COLS = [1209, 1336, 1477];
function dtmf(text) {
  const keys = [...text.replace(/[\s-]/g, '')];
  if (!keys.length || keys.length > 40 || keys.some((k) => !'123456789*0#'.includes(k))) throw new Error('Use up to 40 of 0-9, * and #.');
  return make(keys.length * 0.3, (t) => {
    const i = Math.floor(t / 0.3);
    const at = '123456789*0#'.indexOf(keys[Math.min(i, keys.length - 1)]);
    return t % 0.3 < 0.2 ? 0.35 * (sine(ROWS[Math.floor(at / 3)], t) + sine(COLS[at % 3], t)) : 0;
  });
}

// ---------- video ----------
const wait = (el, event) => new Promise((done, fail) => {
  el.addEventListener(event, done, { once: true });
  el.addEventListener('error', () => fail(new Error('This browser cannot play that video.')), { once: true });
});

async function openVideo(file) {
  const v = document.createElement('video');
  v.muted = true;
  v.preload = 'auto';
  const url = URL.createObjectURL(file);
  const ready = wait(v, 'loadeddata');
  v.src = url;
  await ready;
  // Browser recordings often report no length until you jump to the end.
  if (!Number.isFinite(v.duration)) {
    const seeked = wait(v, 'seeked');
    v.currentTime = 1e7;
    await seeked;
  }
  return { v, close: () => { v.removeAttribute('src'); v.load(); URL.revokeObjectURL(url); } };
}

async function frames([f], count) {
  const n = Math.round(number(count, 1, 30));
  const { v, close } = await openVideo(f);
  try {
    const c = document.createElement('canvas');
    c.width = v.videoWidth;
    c.height = v.videoHeight;
    if (!c.width) throw new Error('This file has no picture.');
    const files = [];
    for (let i = 0; i < n; i++) {
      const seeked = wait(v, 'seeked');
      v.currentTime = (v.duration * (i + 0.5)) / n;
      await seeked;
      c.getContext('2d').drawImage(v, 0, 0);
      const blob = await new Promise((done) => c.toBlob(done, 'image/png'));
      files.push({ name: `frame-${i + 1}.png`, data: blob, type: 'image/png' });
    }
    return { files };
  } finally {
    close();
  }
}

async function videoInfo([f]) {
  const { v, close } = await openVideo(f);
  const text = `Size: ${v.videoWidth} × ${v.videoHeight}\nLength: ${v.duration.toFixed(2)} seconds\nFile: ${Math.round(f.size / 1024)} KB`;
  close();
  return { text };
}

const secondsField = (label, value) => ({ label, value });

export const mediaTools = [
  tool('Record', 'screen-recorder', 'Screen Recorder', 'Record your screen, a window or a tab.', recorder('screen')),
  tool('Record', 'voice-recorder', 'Voice Recorder', 'Record from your microphone.', recorder('voice')),
  tool('Record', 'webcam-recorder', 'Webcam Recorder', 'Record video from your camera.', recorder('webcam')),
  tool('Record', 'webcam-photo', 'Webcam Photo', 'Take a picture with your camera.', recorder('photo')),

  audio('audio-wav', 'Audio to WAV', 'Convert audio, or pull sound from a video.', (c) => c),
  audio('audio-trim', 'Audio Trimmer', 'Keep one part. Times are in seconds.', (c, v) => {
    const m = v.match(/^\s*([\d.]+)\s*-\s*([\d.]+)\s*$/);
    const a = m && Math.round(Number(m[1]) * RATE);
    const b = m && Math.round(Number(m[2]) * RATE);
    if (!m || !(b > a) || a >= c[0].length) throw new Error(`Use start-end, for example 0-5. The audio is ${(c[0].length / RATE).toFixed(1)} seconds.`);
    return c.map((x) => x.subarray(a, b));
  }, secondsField('Start-end', '0-5')),
  audio('audio-volume', 'Audio Volume', 'Make audio louder or quieter.', (c, v) => { const g = number(v, 0.1, 3); return c.map((x) => x.map((s) => s * g)); }, secondsField('Volume (0.1 to 3)', '1.5')),
  audio('audio-normalize', 'Normalize Audio', 'Raise the loudest point to full level.', (c) => {
    const p = peak(c);
    if (!p) throw new Error('The whole file is silent.');
    return c.map((x) => x.map((s) => (s * 0.98) / p));
  }),
  audio('audio-fade', 'Audio Fade', 'Half-second fade in and fade out.', fade),
  audio('audio-reverse', 'Reverse Audio', 'Play it backwards.', (c) => c.map((x) => x.slice().reverse())),
  audio('audio-speed', 'Audio Speed', 'Faster or slower. The pitch changes too.', (c, v) => resample(c, number(v, 0.5, 2)), secondsField('Speed (0.5 to 2)', '1.25')),
  audio('audio-mono', 'Stereo to Mono', 'Mix all channels into one.', (c) => [c[0].map((_, i) => c.reduce((s, x) => s + x[i], 0) / c.length)]),
  audio('audio-silence', 'Remove Silence', 'Cut out very quiet parts.', trimSilence),
  tool('Edit audio', 'audio-join', 'Audio Joiner', 'Join files in the order you select them.', pdfTool({ accept: 'audio/*', multiple: true, run: join })),
  tool('Edit audio', 'audio-inspect', 'Audio Inspector', 'See length, level and a waveform.', pdfTool({ accept: 'audio/*,video/*', run: inspect })),

  tool('Make sounds', 'metronome', 'Metronome', 'A steady beat for practice.', Metronome),
  sound('tone', 'Tone Generator', 'A pure 3-second tone.', secondsField('Frequency in Hz', '440'), (v) => { const hz = number(v, 20, 20000); return [make(3, (t) => 0.4 * sine(hz, t))]; }),
  sound('noise', 'Noise Generator', 'Ten seconds of white, pink or brown noise.', secondsField('white, pink or brown', 'pink'), (v) => {
    const kind = v.trim().toLowerCase();
    if (!['white', 'pink', 'brown'].includes(kind)) throw new Error('Type white, pink or brown.');
    return [noise(kind)];
  }),
  sound('binaural', 'Binaural Beats', 'A slightly different tone in each ear.', secondsField('Difference in Hz', '8'), (v) => {
    const d = number(v, 1, 40);
    return [make(30, (t) => 0.3 * sine(200, t)), make(30, (t) => 0.3 * sine(200 + d, t))];
  }),
  sound('sweep', 'Frequency Sweep', 'From 20 Hz to 20 kHz. Start at low volume.', undefined, () => {
    const k = Math.log(1000) / 10;
    return [make(10, (t) => 0.25 * Math.sin((2 * Math.PI * 20 * (Math.exp(k * t) - 1)) / k))];
  }),
  sound('dtmf', 'Phone Keypad Tones', 'Turn digits into dialling sounds.', secondsField('Keys', '123#'), (v) => [dtmf(v)]),

  tool('Video', 'video-frames', 'Video Frames', 'Save evenly spaced pictures from a video.', pdfTool({ accept: 'video/*', field: secondsField('How many (1 to 30)', '6'), run: frames })),
  tool('Video', 'video-info', 'Video Inspector', 'See picture size and length.', pdfTool({ accept: 'video/*', run: videoInfo })),
];
