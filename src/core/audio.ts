/**
 * Zero-asset sound. Everything is synthesised with oscillators so the game ships
 * without audio files. Lazily created so we never touch AudioContext before a gesture.
 */

type SfxName =
  | 'click'
  | 'deploy'
  | 'switch'
  | 'hit'
  | 'crit'
  | 'ability'
  | 'death'
  | 'packOpen'
  | 'reveal'
  | 'legendary'
  | 'win'
  | 'lose'
  | 'error';

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let muted = false;
let volume = 0.6;

function ac(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!ctx) {
    const Ctor = window.AudioContext ?? (window as any).webkitAudioContext;
    if (!Ctor) return null;
    ctx = new Ctor();
    master = ctx.createGain();
    master.gain.value = volume;
    master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

export function setMuted(v: boolean): void {
  muted = v;
}

export function setVolume(v: number): void {
  volume = v;
  if (master) master.gain.value = v;
}

interface ToneOpts {
  freq: number;
  to?: number;
  dur: number;
  type?: OscillatorType;
  gain?: number;
  delay?: number;
  sweep?: 'exp' | 'lin';
}

function tone(o: ToneOpts): void {
  const c = ac();
  if (!c || !master) return;
  const t0 = c.currentTime + (o.delay ?? 0);
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = o.type ?? 'sine';
  osc.frequency.setValueAtTime(o.freq, t0);
  if (o.to !== undefined && o.to !== o.freq) {
    if (o.sweep === 'lin') osc.frequency.linearRampToValueAtTime(o.to, t0 + o.dur);
    else osc.frequency.exponentialRampToValueAtTime(Math.max(1, o.to), t0 + o.dur);
  }
  const peak = o.gain ?? 0.2;
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(peak, t0 + Math.min(0.015, o.dur * 0.3));
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + o.dur);
  osc.connect(g).connect(master);
  osc.start(t0);
  osc.stop(t0 + o.dur + 0.02);
}

function noise(dur: number, gain: number, filterHz: number, delay = 0): void {
  const c = ac();
  if (!c || !master) return;
  const t0 = c.currentTime + delay;
  const frames = Math.max(1, Math.floor(c.sampleRate * dur));
  const buf = c.createBuffer(1, frames, c.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < frames; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / frames);
  const src = c.createBufferSource();
  src.buffer = buf;
  const filt = c.createBiquadFilter();
  filt.type = 'lowpass';
  filt.frequency.value = filterHz;
  const g = c.createGain();
  g.gain.value = gain;
  src.connect(filt).connect(g).connect(master);
  src.start(t0);
}

export function sfx(name: SfxName): void {
  if (muted) return;
  switch (name) {
    case 'click':
      tone({ freq: 620, to: 880, dur: 0.06, type: 'triangle', gain: 0.09 });
      break;
    case 'deploy':
      tone({ freq: 180, to: 420, dur: 0.18, type: 'sawtooth', gain: 0.12 });
      tone({ freq: 520, to: 760, dur: 0.16, type: 'sine', gain: 0.09, delay: 0.04 });
      break;
    case 'switch':
      tone({ freq: 740, to: 1180, dur: 0.11, type: 'square', gain: 0.07 });
      tone({ freq: 1180, dur: 0.08, type: 'sine', gain: 0.06, delay: 0.07 });
      break;
    case 'hit':
      noise(0.09, 0.14, 1800);
      tone({ freq: 220, to: 90, dur: 0.09, type: 'square', gain: 0.06 });
      break;
    case 'crit':
      noise(0.14, 0.2, 3200);
      tone({ freq: 340, to: 110, dur: 0.16, type: 'sawtooth', gain: 0.1 });
      break;
    case 'ability':
      tone({ freq: 300, to: 900, dur: 0.24, type: 'triangle', gain: 0.11 });
      tone({ freq: 900, to: 300, dur: 0.2, type: 'sine', gain: 0.07, delay: 0.1 });
      break;
    case 'death':
      tone({ freq: 300, to: 60, dur: 0.34, type: 'sawtooth', gain: 0.1 });
      noise(0.22, 0.1, 900);
      break;
    case 'packOpen':
      tone({ freq: 160, to: 640, dur: 0.5, type: 'sawtooth', gain: 0.1 });
      noise(0.5, 0.09, 2600);
      break;
    case 'reveal':
      tone({ freq: 660, to: 990, dur: 0.14, type: 'triangle', gain: 0.1 });
      break;
    case 'legendary':
      [0, 0.09, 0.18, 0.3].forEach((d, i) =>
        tone({ freq: 523 * Math.pow(1.26, i), dur: 0.5, type: 'triangle', gain: 0.11, delay: d }),
      );
      noise(0.7, 0.07, 5200);
      break;
    case 'win':
      [523, 659, 784, 1047].forEach((f, i) =>
        tone({ freq: f, dur: 0.42, type: 'triangle', gain: 0.12, delay: i * 0.11 }),
      );
      break;
    case 'lose':
      [392, 349, 294, 220].forEach((f, i) =>
        tone({ freq: f, dur: 0.5, type: 'sine', gain: 0.12, delay: i * 0.14 }),
      );
      break;
    case 'error':
      tone({ freq: 200, to: 140, dur: 0.14, type: 'square', gain: 0.08 });
      break;
  }
}
