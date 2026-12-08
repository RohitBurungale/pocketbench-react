import { useEffect, useRef, useState } from 'react';

const SOURCES = {
  voice: () => navigator.mediaDevices.getUserMedia({ audio: true }),
  webcam: () => navigator.mediaDevices.getUserMedia({ audio: true, video: true }),
  screen: () => navigator.mediaDevices.getDisplayMedia({ audio: true, video: true }),
  photo: () => navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1920 } } }),
};

function Recorder({ mode }) {
  const [state, setState] = useState('idle'); // idle, starting, live
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');
  const video = useRef(null);
  const stream = useRef(null);
  const recorder = useRef(null);
  const alive = useRef(true);

  const stop = () => {
    if (recorder.current?.state === 'recording') recorder.current.stop();
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
  };

  // Switch the camera and microphone off when you leave the page.
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; stop(); };
  }, []);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);

  async function start() {
    setError('');
    setUrl('');
    setState('starting');
    try {
      const media = await SOURCES[mode]();
      if (!alive.current) { media.getTracks().forEach((t) => t.stop()); return; }
      stream.current = media;
      if (video.current) { video.current.srcObject = media; await video.current.play(); }
      if (mode !== 'photo') {
        const parts = [];
        const rec = new MediaRecorder(media);
        rec.ondataavailable = (e) => parts.push(e.data);
        rec.onstop = () => {
          media.getTracks().forEach((t) => t.stop());
          if (!alive.current) return;
          setUrl(URL.createObjectURL(new Blob(parts, { type: rec.mimeType })));
          setState('idle');
        };
        // Also finish when the browser's "Stop sharing" button is used.
        media.getVideoTracks()[0]?.addEventListener('ended', () => { if (rec.state === 'recording') rec.stop(); });
        recorder.current = rec;
        rec.start();
      }
      setState('live');
    } catch {
      stop();
      setState('idle');
      setError('Could not start. Allow access when the browser asks. Screen recording does not work on most phones.');
    }
  }

  function capture() {
    const c = document.createElement('canvas');
    c.width = video.current.videoWidth;
    c.height = video.current.videoHeight;
    c.getContext('2d').drawImage(video.current, 0, 0);
    c.toBlob((blob) => { if (blob) setUrl(URL.createObjectURL(blob)); }, 'image/png');
  }

  const ext = mode === 'photo' ? 'png' : /mp4/.test(recorder.current?.mimeType) ? (mode === 'voice' ? 'm4a' : 'mp4') : 'webm';

  return (
    <>
      <div className="row">
        {state !== 'live' && <button className="go" onClick={start} disabled={state === 'starting'}>{mode === 'photo' ? 'Start camera' : 'Start recording'}</button>}
        {state === 'live' && mode === 'photo' && <button className="go" onClick={capture}>Take photo</button>}
        {state === 'live' && (
          <button onClick={() => { stop(); if (mode === 'photo') setState('idle'); }}>{mode === 'photo' ? 'Stop camera' : 'Stop recording'}</button>
        )}
      </div>
      <div id="msg">{error || (state === 'live' && mode !== 'photo' ? 'Recording…' : '')}</div>
      {mode !== 'voice' && <video ref={video} className="live" muted playsInline hidden={state !== 'live'} />}
      {url && (
        <div className="result">
          {mode === 'photo' ? <img src={url} alt="Your photo" /> : mode === 'voice' ? <audio controls src={url} /> : <video controls src={url} />}
          <p><a href={url} download={`pocketbench.${ext}`}>Download</a></p>
        </div>
      )}
    </>
  );
}

export const recorder = (mode) => function Tool() { return <Recorder mode={mode} />; };
