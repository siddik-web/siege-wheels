// Looping background music synthesized with WebAudio: no audio files, works offline.
import { audioContext } from './audio';

export type Track = 'menu' | 'battle';

const KEY = 'siege-wheels-music-off';
const VOLUME = 0.5;
const LOOKAHEAD = 0.2; // seconds of notes queued ahead of the clock
const STEPS = 16; // sixteenth notes per bar

const TEMPO: Record<Track, number> = { menu: 90, battle: 116 };
// i - VI - III - VII in A minor, as MIDI notes
const CHORDS = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]];
// melody as chord-tone indices (3 = root an octave up), one bar per row, -1 = rest
const MELODY = [
  [0, -1, -1, 1, -1, -1, 2, -1, 3, -1, -1, 2, -1, -1, 1, -1],
  [2, -1, -1, -1, 1, -1, 0, -1, -1, -1, 1, -1, 2, -1, -1, -1],
  [0, -1, 1, -1, 2, -1, 3, -1, -1, -1, 2, -1, 1, -1, 2, -1],
  [3, -1, -1, 2, -1, -1, 1, -1, 2, -1, -1, -1, -1, -1, -1, -1]
];

let off = (() => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } })();
let wanted: Track | null = null;
let timer: number | undefined;
let bus: GainNode | null = null;
let hiss: AudioBuffer | null = null;
let step = 0;
let nextAt = 0;

const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

function note(c: AudioContext, out: GainNode, freq: number, at: number, dur: number, type: OscillatorType, vol: number, endFreq = freq) {
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, at);
  if (endFreq !== freq) o.frequency.exponentialRampToValueAtTime(endFreq, at + dur);
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(vol, at + Math.min(0.02, dur / 4));
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  o.connect(g).connect(out);
  o.start(at);
  o.stop(at + dur + 0.02);
}

function drum(c: AudioContext, out: GainNode, at: number, dur: number, highpass: number, vol: number) {
  if (!hiss) {
    hiss = c.createBuffer(1, Math.floor(c.sampleRate * 0.3), c.sampleRate);
    const d = hiss.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const src = c.createBufferSource();
  src.buffer = hiss;
  const f = c.createBiquadFilter();
  f.type = 'highpass';
  f.frequency.value = highpass;
  const g = c.createGain();
  g.gain.setValueAtTime(vol, at);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  src.connect(f).connect(g).connect(out);
  src.start(at);
  src.stop(at + dur);
}

function schedule(c: AudioContext, out: GainNode, track: Track, n: number, at: number, len: number) {
  const bar = Math.floor(n / STEPS), i = n % STEPS;
  const chord = CHORDS[bar % CHORDS.length];
  const battle = track === 'battle';
  if (i === 0) for (const m of chord) note(c, out, hz(m), at, len * STEPS, 'sine', 0.035);
  if (battle ? i % 4 === 0 || i === 14 : i === 0 || i === 8) note(c, out, hz(chord[0] - 12), at, len * 3, 'triangle', 0.12);
  // the tune sits out every fourth pass through the chords so the loop can breathe
  const tone = MELODY[(bar + Math.floor(bar / 8)) % MELODY.length][i];
  if (tone >= 0 && bar % 16 < 12) note(c, out, hz((tone === 3 ? chord[0] + 12 : chord[tone]) + 12), at, len * 2.4, battle ? 'square' : 'triangle', battle ? 0.03 : 0.055);
  if (!battle) return;
  if (i === 0 || i === 8 || (i === 11 && bar % 2 === 1)) note(c, out, 130, at, 0.16, 'sine', 0.3, 42);
  if (i === 4 || i === 12) drum(c, out, at, 0.12, 1400, 0.09);
  if (i % 2 === 0) drum(c, out, at, 0.035, 7000, i % 4 === 2 ? 0.05 : 0.025);
}

function tick() {
  const c = audioContext();
  if (!c || !wanted || off || c.state !== 'running') return;
  if (!bus) {
    bus = c.createGain();
    bus.gain.value = VOLUME;
    bus.connect(c.destination);
  }
  const len = 60 / TEMPO[wanted] / 4;
  if (nextAt < c.currentTime) nextAt = c.currentTime + 0.05;
  while (nextAt < c.currentTime + LOOKAHEAD) {
    schedule(c, bus, wanted, step++, nextAt, len);
    nextAt += len;
  }
}

/** Drop queued and ringing notes. */
function silence() {
  bus?.disconnect();
  bus = null;
  nextAt = 0;
}

export const Music = {
  isOff: () => off,
  /** Safe to call on every scene start: a track that is already playing carries on. */
  play(track: Track) {
    if (wanted !== track) { silence(); step = 0; wanted = track; }
    timer ??= window.setInterval(tick, 50);
  },
  stop() { wanted = null; silence(); },
  toggle() {
    off = !off;
    try { localStorage.setItem(KEY, off ? '1' : '0'); } catch { /* ignore */ }
    if (off) silence();
  }
};

/** Browsers only start audio after a gesture, and a hidden tab should be quiet. */
export function initAudioLifecycle() {
  const wake = () => { const c = audioContext(); if (c && c.state !== 'running' && !document.hidden) void c.resume(); };
  for (const type of ['pointerdown', 'pointerup', 'keydown']) window.addEventListener(type, wake, { capture: true });
  document.addEventListener('visibilitychange', () => {
    const c = audioContext();
    if (!c) return;
    if (document.hidden) void c.suspend(); else wake();
  });
}
