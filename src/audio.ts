// Tiny synthesized sound kit (WebAudio, no asset files). Browsers need a user gesture before audio
// can start; every sound is triggered from taps, so the context is created lazily on first use.

const KEY = 'siege-wheels-muted';

let ctx: AudioContext | null = null;
let muted = (() => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } })();
let lastThud = 0;

/** The one context shared by effects and music. */
export function audioContext(): AudioContext | null {
  if (!ctx) {
    const C = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!C) return null;
    ctx = new C();
  }
  return ctx;
}

function ac(): AudioContext | null {
  if (muted) return null;
  const c = audioContext();
  if (c?.state === 'suspended') void c.resume();
  return c;
}

function tone(f0: number, f1: number, dur: number, type: OscillatorType = 'sine', vol = 0.2, delay = 0) {
  const c = ac();
  if (!c) return;
  const t = c.currentTime + delay;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(c.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}

function noise(dur: number, cutoff: number, vol: number, delay = 0) {
  const c = ac();
  if (!c) return;
  const t = c.currentTime + delay;
  const n = Math.floor(c.sampleRate * dur);
  const buf = c.createBuffer(1, n, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const src = c.createBufferSource();
  src.buffer = buf;
  const f = c.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = cutoff;
  const g = c.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  src.connect(f).connect(g).connect(c.destination);
  src.start(t);
}

export const Sfx = {
  isMuted: () => muted,
  toggle(): boolean {
    muted = !muted;
    try { localStorage.setItem(KEY, muted ? '1' : '0'); } catch { /* ignore */ }
    if (!muted) this.click();
    return muted;
  },
  click() { tone(520, 380, 0.07, 'square', 0.06); },
  fire() { tone(420, 110, 0.22, 'sawtooth', 0.12); noise(0.12, 2500, 0.18); },
  boom() { noise(0.55, 700, 0.5); tone(130, 38, 0.45, 'sine', 0.55); },
  tick() { tone(900, 500, 0.05, 'square', 0.07); noise(0.05, 4000, 0.12); },
  heal() { tone(520, 520, 0.18, 'sine', 0.12); tone(780, 780, 0.22, 'sine', 0.12, 0.09); tone(1040, 1040, 0.3, 'sine', 0.1, 0.18); },
  rally() { tone(300, 600, 0.22, 'triangle', 0.16); tone(450, 900, 0.28, 'triangle', 0.12, 0.1); },
  thud() {
    const now = performance.now();
    if (now - lastThud < 90) return; // many blocks land at once
    lastThud = now;
    noise(0.14, 380, 0.22);
  },
  coin() { tone(990, 990, 0.07, 'square', 0.07); tone(1480, 1480, 0.16, 'square', 0.06, 0.07); },
  cheer(level: number) { [523, 659, 784, 1047, 1319].slice(0, 2 + Math.min(3, level)).forEach((f, i) => tone(f, f, 0.14, 'triangle', 0.14, i * 0.07)); },
  win() { [392, 494, 587, 784].forEach((f, i) => tone(f, f, 0.28, 'triangle', 0.16, i * 0.13)); },
  lose() { [392, 330, 262, 196].forEach((f, i) => tone(f, f * 0.97, 0.34, 'sawtooth', 0.1, i * 0.17)); }
};
