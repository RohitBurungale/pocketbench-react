import { useEffect, useState } from 'react';

export default function Metronome() {
  const [bpm, setBpm] = useState(90);
  const [beats, setBeats] = useState(4);
  const [on, setOn] = useState(false);

  useEffect(() => {
    if (!on) return undefined;
    const ctx = new AudioContext();
    let next = ctx.currentTime + 0.05;
    let beat = 0;
    // Schedule clicks slightly ahead so the timing stays steady.
    const timer = setInterval(() => {
      while (next < ctx.currentTime + 0.2) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.frequency.value = beat % beats === 0 ? 1500 : 1000;
        gain.gain.setValueAtTime(0.4, next);
        gain.gain.exponentialRampToValueAtTime(0.001, next + 0.05);
        osc.connect(gain).connect(ctx.destination);
        osc.start(next);
        osc.stop(next + 0.06);
        next += 60 / bpm;
        beat++;
      }
    }, 25);
    return () => { clearInterval(timer); ctx.close(); };
  }, [on, bpm, beats]);

  return (
    <>
      <div className="row">
        <label>Speed {bpm} BPM <input type="range" min="30" max="240" value={bpm} onChange={(e) => setBpm(Number(e.target.value))} /></label>
        <label>Beats per bar{' '}
          <select value={beats} onChange={(e) => setBeats(Number(e.target.value))}>
            {[2, 3, 4, 6].map((n) => <option key={n}>{n}</option>)}
          </select>
        </label>
      </div>
      <button className="go" onClick={() => setOn(!on)}>{on ? 'Stop' : 'Start'}</button>
    </>
  );
}
