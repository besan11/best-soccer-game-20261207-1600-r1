// Striker Valley — sound, synthesised live with WebAudio: no audio files
// to ship, no network. Whistle, boot-on-ball thump, crowd swell and the
// goal horn are all oscillators and filtered noise. Silent until the
// player first interacts (browser autoplay rules), and M mutes.

export function makeAudio() {
  return { ctx: null, muted: false, cheerNodes: null };
}

function ensure(a) {
  if (a.ctx) return a.ctx;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    a.ctx = new AC();
    return a.ctx;
  } catch {
    return null;
  }
}

export function unlockAudio(a) {
  const ctx = ensure(a);
  if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
}

function tone(a, freq, dur, type, gain, when = 0) {
  if (a.muted) return;
  const ctx = ensure(a);
  if (!ctx) return;
  try {
    const t0 = ctx.currentTime + when;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t0);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g).connect(ctx.destination);
    o.start(t0);
    o.stop(t0 + dur + 0.05);
  } catch {
    // Audio is decoration; a failure never breaks the game.
  }
}

function noiseBurst(a, dur, gain, filterFreq) {
  if (a.muted) return;
  const ctx = ensure(a);
  if (!ctx) return;
  try {
    const t0 = ctx.currentTime;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = filterFreq;
    f.Q.value = 0.8;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f).connect(g).connect(ctx.destination);
    src.start(t0);
  } catch {
    // Audio is decoration; a failure never breaks the game.
  }
}

// Boot on ball: a low thump, harder for a driven shot.
export function playKick(a, power) {
  tone(a, 90 + power * 40, 0.12, 'sine', 0.25 + power * 0.3);
  noiseBurst(a, 0.08, 0.12 + power * 0.15, 900);
}

// Pass: a softer, shorter thump.
export function playPass(a) {
  tone(a, 140, 0.08, 'sine', 0.18);
  noiseBurst(a, 0.05, 0.08, 1200);
}

// Referee whistle: one blast (kick-off / full time) or two (goal).
export function playWhistle(a, blasts = 1) {
  for (let i = 0; i < blasts; i++) {
    tone(a, 2350, 0.28, 'square', 0.06, i * 0.35);
    tone(a, 2480, 0.28, 'square', 0.05, i * 0.35);
  }
}

// Crowd swell on a goal: rising noise + a horn underneath.
export function playCheer(a) {
  noiseBurst(a, 2.4, 0.32, 700);
  tone(a, 220, 1.4, 'sawtooth', 0.05);
  tone(a, 277, 1.4, 'sawtooth', 0.05);
  tone(a, 330, 1.4, 'sawtooth', 0.04);
}

// Crowd murmur when the ball flies close to goal: a short "oooh".
export function playOooh(a) {
  noiseBurst(a, 0.7, 0.12, 500);
}
