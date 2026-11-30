import { useProgress } from '@/store/useProgress';

/** אפקטים קוליים קצרים — מסונתזים (Web Audio), בלי קבצים. מכבדים את הגדרת "צלילים". */
let ctx: AudioContext | null = null;

function ac(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  try {
    ctx ??= new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

function tone(freq: number, start: number, dur: number, type: OscillatorType = 'sine', gain = 0.12) {
  const c = ac();
  if (!c) return;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.value = freq;
  g.gain.setValueAtTime(0, c.currentTime + start);
  g.gain.linearRampToValueAtTime(gain, c.currentTime + start + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + start + dur);
  o.connect(g).connect(c.destination);
  o.start(c.currentTime + start);
  o.stop(c.currentTime + start + dur + 0.02);
}

const on = () => useProgress.getState().settings.sound;

export const sfx = {
  correct() {
    if (!on()) return;
    tone(660, 0, 0.12, 'triangle');
    tone(990, 0.09, 0.18, 'triangle');
  },
  wrong() {
    if (!on()) return;
    tone(220, 0, 0.22, 'sawtooth', 0.06);
  },
  tick() {
    if (!on()) return;
    tone(880, 0, 0.05, 'square', 0.04);
  },
  win() {
    if (!on()) return;
    [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.11, 0.22, 'triangle'));
  },
};
