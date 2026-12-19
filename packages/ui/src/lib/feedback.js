// Sound (synthesised with Web Audio, no assets) and haptics.
// Fired on the same frame as the visual change they accompany.
import { usePrefs } from './prefs.js';

let ctx = null;
function audio() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

// Unlock audio on the first gesture (iOS requires it).
if (typeof window !== 'undefined') {
  const unlock = () => { audio(); window.removeEventListener('pointerdown', unlock); };
  window.addEventListener('pointerdown', unlock);
}

function tone(ac, { freq, type = 'sine', at = 0, dur = 0.12, gain = 0.15, slideTo }) {
  const t = ac.currentTime + at;
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(ac.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

function click(ac, { at = 0, freq = 2400, gain = 0.25, dur = 0.035 }) {
  const t = ac.currentTime + at;
  const len = Math.floor(ac.sampleRate * dur);
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3;
  const src = ac.createBufferSource();
  src.buffer = buf;
  const bp = ac.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = freq;
  bp.Q.value = 1.2;
  const g = ac.createGain();
  g.gain.value = gain;
  src.connect(bp).connect(g).connect(ac.destination);
  src.start(t);
}

/** Filtered noise burst: splashes, explosions, rumbles. */
function noise(ac, { at = 0, dur = 0.5, freq = 1000, type = 'lowpass', gain = 0.2, q = 0.8 }) {
  const t = ac.currentTime + at;
  const len = Math.floor(ac.sampleRate * dur);
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 2;
  const src = ac.createBufferSource();
  src.buffer = buf;
  const f = ac.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  const g = ac.createGain();
  g.gain.value = gain;
  src.connect(f).connect(g).connect(ac.destination);
  src.start(t);
}

const SOUNDS = {
  // Wooden tile set down on the board
  place: (ac, at = 0) => { click(ac, { at, freq: 1800 }); tone(ac, { at, freq: 190, slideTo: 120, dur: 0.07, gain: 0.12 }); },
  pick: (ac) => click(ac, { freq: 3200, gain: 0.12, dur: 0.02 }),
  back: (ac) => click(ac, { freq: 1200, gain: 0.14, dur: 0.03 }),
  shuffle: (ac) => { for (let i = 0; i < 5; i++) click(ac, { at: i * 0.035, freq: 2000 + i * 200, gain: 0.1, dur: 0.02 }); },
  turn: (ac) => { tone(ac, { freq: 659, dur: 0.16, gain: 0.08 }); tone(ac, { freq: 988, at: 0.11, dur: 0.24, gain: 0.08 }); },
  success: (ac) => [523, 659, 784].forEach((f, i) => tone(ac, { freq: f, at: i * 0.07, dur: 0.22, gain: 0.08, type: 'triangle' })),
  bingo: (ac) => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(ac, { freq: f, at: i * 0.08, dur: 0.35, gain: 0.08, type: 'triangle' })),
  error: (ac) => { tone(ac, { freq: 180, type: 'square', dur: 0.09, gain: 0.04 }); tone(ac, { freq: 150, type: 'square', at: 0.1, dur: 0.12, gain: 0.04 }); },
  tick: (ac) => click(ac, { freq: 4200, gain: 0.08, dur: 0.015 }),
  join: (ac) => tone(ac, { freq: 740, dur: 0.14, gain: 0.06, slideTo: 880 }),
  // Naval: a distant gun, water, an explosion, a ship going down.
  cannon: (ac) => { noise(ac, { freq: 380, dur: 0.35, gain: 0.35 }); tone(ac, { freq: 90, slideTo: 45, dur: 0.25, gain: 0.12 }); },
  splash: (ac) => { noise(ac, { freq: 1600, type: 'bandpass', dur: 0.55, gain: 0.3, q: 0.6 }); noise(ac, { at: 0.05, freq: 3200, type: 'highpass', dur: 0.35, gain: 0.06 }); },
  boom: (ac) => { noise(ac, { freq: 700, dur: 0.8, gain: 0.5 }); tone(ac, { freq: 70, slideTo: 32, dur: 0.6, gain: 0.2 }); },
  sink: (ac) => { tone(ac, { freq: 220, slideTo: 55, dur: 1.4, gain: 0.08, type: 'triangle' }); noise(ac, { at: 0.2, freq: 500, dur: 1.2, gain: 0.18 }); },
  // Dutch: a card turned over, a card burnt, the call.
  flip: (ac, at = 0) => { noise(ac, { at, freq: 3800, type: 'highpass', dur: 0.06, gain: 0.12 }); click(ac, { at: at + 0.04, freq: 2600, gain: 0.1, dur: 0.02 }); },
  // a soft "fwoosh": a short airy breath and a small rising glint
  burn: (ac) => { noise(ac, { freq: 2600, type: 'bandpass', dur: 0.2, gain: 0.06, q: 0.6 }); tone(ac, { freq: 660, slideTo: 990, at: 0.04, dur: 0.16, gain: 0.03 }); },
  cactus: (ac) => { [392, 523, 784].forEach((f, i) => tone(ac, { freq: f, at: i * 0.1, dur: 0.5, gain: 0.07, type: 'triangle' })); tone(ac, { freq: 1568, at: 0.3, dur: 0.5, gain: 0.03 }); },
  dutch: (ac) => [784, 1175, 1568].forEach((f, i) => tone(ac, { freq: f, at: i * 0.09, dur: 0.6, gain: 0.07, type: 'triangle' })),
  // Mind: a glass bead pressed into bakelite, a small key pin, the brass shield.
  peg: (ac, at = 0) => { click(ac, { at, freq: 3000, gain: 0.16, dur: 0.025 }); tone(ac, { at, freq: 1760, slideTo: 1500, dur: 0.06, gain: 0.04 }); },
  pin: (ac, at = 0) => click(ac, { at, freq: 5200, gain: 0.1, dur: 0.012 }),
  shield: (ac) => { click(ac, { freq: 900, gain: 0.2, dur: 0.05 }); tone(ac, { freq: 220, slideTo: 160, dur: 0.12, gain: 0.08 }); tone(ac, { at: 0.03, freq: 1320, dur: 0.25, gain: 0.025, type: 'triangle' }); },
  // Blackjack: a clay chip set down on the felt.
  // UINIO: an enamelled ceramic plaque set down on the tray, and the last-card call.
  clink: (ac, at = 0) => { click(ac, { at, freq: 4600, gain: 0.15, dur: 0.018 }); tone(ac, { at, freq: 2490, slideTo: 2440, dur: 0.22, gain: 0.03 }); tone(ac, { at: at + 0.005, freq: 3730, dur: 0.12, gain: 0.012 }); tone(ac, { at, freq: 240, slideTo: 170, dur: 0.05, gain: 0.06 }); },
  uinio: (ac) => { [659, 880, 1319].forEach((f, i) => tone(ac, { freq: f, at: i * 0.07, dur: 0.32, gain: 0.07, type: 'triangle' })); tone(ac, { freq: 2637, at: 0.2, dur: 0.4, gain: 0.02 }); },
  // DekouIO: a unit dropping into earth, a concrete block, a throw gone wide, the shell's
  // whistle, the rally call of a unit coming home, rubble.
  thud: (ac) => { noise(ac, { freq: 260, dur: 0.18, gain: 0.45 }); tone(ac, { freq: 120, slideTo: 60, dur: 0.12, gain: 0.12 }); },
  concrete: (ac) => { click(ac, { freq: 1300, gain: 0.22, dur: 0.04 }); noise(ac, { freq: 900, type: 'bandpass', dur: 0.12, gain: 0.18, q: 1.4 }); },
  whiff: (ac) => noise(ac, { freq: 2400, type: 'highpass', dur: 0.28, gain: 0.07 }),
  whistle: (ac) => tone(ac, { freq: 1900, slideTo: 700, dur: 0.6, gain: 0.035, type: 'sine' }),
  rally: (ac) => [392, 523, 659, 784].forEach((f, i) => tone(ac, { freq: f, at: i * 0.09, dur: i === 3 ? 0.4 : 0.12, gain: 0.06, type: 'square' })),
  rubble: (ac) => { for (let i = 0; i < 4; i++) click(ac, { at: i * 0.05, freq: 700 + i * 260, gain: 0.14, dur: 0.03 }); noise(ac, { freq: 600, dur: 0.3, gain: 0.12 }); },
  chip: (ac, at = 0) => { click(ac, { at, freq: 3600, gain: 0.14, dur: 0.02 }); click(ac, { at: at + 0.045, freq: 2900, gain: 0.08, dur: 0.018 }); tone(ac, { at, freq: 2100, slideTo: 1800, dur: 0.05, gain: 0.025 }); },
  // RepudIO, a hushed 1925 den: felt, leather and wood. Low, quiet; no bright clicks, no noise bursts.
  denRattle: (ac, at = 0) => { for (let i = 0; i < 7; i++) click(ac, { at: at + i * 0.06 + (i % 3) * 0.014, freq: 650 + ((i * 7) % 5) * 140, gain: 0.04, dur: 0.03 }); },
  denSet: (ac, at = 0) => { click(ac, { at, freq: 520, gain: 0.05, dur: 0.03 }); tone(ac, { at, freq: 110, slideTo: 72, dur: 0.14, gain: 0.05 }); },
  denPeek: (ac) => { click(ac, { freq: 800, gain: 0.03, dur: 0.025 }); tone(ac, { at: 0.04, freq: 160, slideTo: 120, dur: 0.08, gain: 0.03 }); },
  denLift: (ac) => tone(ac, { freq: 140, slideTo: 190, dur: 0.25, gain: 0.025 }),
  denCount: (ac, at = 0) => { tone(ac, { at, freq: 784, dur: 0.16, gain: 0.03 }); tone(ac, { at, freq: 1568, dur: 0.08, gain: 0.006 }); },
  denChip: (ac, at = 0) => { click(ac, { at, freq: 1100, gain: 0.05, dur: 0.025 }); tone(ac, { at, freq: 440, slideTo: 392, dur: 0.07, gain: 0.025 }); },
  denTurn: (ac) => { tone(ac, { freq: 523, dur: 0.35, gain: 0.03 }); tone(ac, { freq: 784, at: 0.14, dur: 0.45, gain: 0.025 }); },
  denTick: (ac) => tone(ac, { freq: 1046, dur: 0.035, gain: 0.015 }),
  denPick: (ac) => { click(ac, { freq: 1400, gain: 0.03, dur: 0.018 }); tone(ac, { freq: 659, dur: 0.06, gain: 0.015 }); },
  denError: (ac) => tone(ac, { freq: 233, slideTo: 196, dur: 0.18, gain: 0.04, type: 'triangle' }),
  denGain: (ac) => [523, 659, 784].forEach((f, i) => tone(ac, { freq: f, at: i * 0.09, dur: 0.4, gain: 0.03, type: 'triangle' })),
  denLose: (ac) => tone(ac, { freq: 196, slideTo: 147, dur: 0.55, gain: 0.05, type: 'triangle' }),
  denOther: (ac) => tone(ac, { freq: 330, slideTo: 294, dur: 0.3, gain: 0.025, type: 'triangle' }),
  denOut: (ac) => tone(ac, { freq: 220, slideTo: 110, dur: 1.1, gain: 0.04, type: 'triangle' }),
  // PresidIO, a carpeted palace: cards on velvet, wax, a small bell. Soft, no noise bursts.
  palCard: (ac, at = 0) => { click(ac, { at, freq: 900, gain: 0.06, dur: 0.03 }); tone(ac, { at, freq: 150, slideTo: 100, dur: 0.07, gain: 0.04 }); },
  palDeal: (ac) => { for (let i = 0; i < 12; i++) click(ac, { at: i * 0.085, freq: 1000 + (i % 3) * 160, gain: 0.035, dur: 0.022 }); },
  palPick: (ac) => { click(ac, { freq: 1500, gain: 0.03, dur: 0.016 }); tone(ac, { freq: 698, dur: 0.05, gain: 0.012 }); },
  palPass: (ac) => tone(ac, { freq: 294, slideTo: 262, dur: 0.12, gain: 0.025, type: 'triangle' }),
  palSkip: (ac, at = 0) => { tone(ac, { at, freq: 120, slideTo: 80, dur: 0.14, gain: 0.07 }); tone(ac, { at: at + 0.02, freq: 466, slideTo: 349, dur: 0.22, gain: 0.03, type: 'triangle' }); },
  palSweep: (ac, at = 0) => { for (let i = 0; i < 4; i++) click(ac, { at: at + i * 0.05, freq: 800 - i * 90, gain: 0.04, dur: 0.03 }); tone(ac, { at: at + 0.3, freq: 130, slideTo: 90, dur: 0.1, gain: 0.04 }); },
  palTurn: (ac) => { tone(ac, { freq: 587, dur: 0.3, gain: 0.03 }); tone(ac, { freq: 880, at: 0.12, dur: 0.45, gain: 0.025 }); },
  palError: (ac) => tone(ac, { freq: 233, slideTo: 196, dur: 0.18, gain: 0.04, type: 'triangle' }),
  palOut: (ac, at = 0) => [587, 740, 880].forEach((f, i) => tone(ac, { freq: f, at: at + i * 0.08, dur: 0.35, gain: 0.03, type: 'triangle' })),
  palRise: (ac, at = 0) => [392, 523, 659, 784, 1047].forEach((f, i) => tone(ac, { freq: f, at: at + i * 0.1, dur: i === 4 ? 0.8 : 0.25, gain: 0.035, type: 'triangle' })),
  palFour: (ac, at = 0) => [523, 659, 784, 1047].forEach((f, i) => tone(ac, { freq: f, at: at + i * 0.07, dur: 0.4, gain: 0.03, type: 'triangle' })),
  palUnroll: (ac, at = 0) => { for (let i = 0; i < 6; i++) click(ac, { at: at + i * 0.07, freq: 700 + i * 70, gain: 0.025, dur: 0.035 }); },
  palStamp: (ac, at = 0) => { tone(ac, { at, freq: 105, slideTo: 55, dur: 0.22, gain: 0.13 }); click(ac, { at, freq: 480, gain: 0.07, dur: 0.04 }); },
  palSeat: (ac, at = 0) => { tone(ac, { at, freq: 140, slideTo: 90, dur: 0.1, gain: 0.04 }); click(ac, { at, freq: 620, gain: 0.03, dur: 0.025 }); },
  palFall: (ac, at = 0) => [330, 294, 247, 196].forEach((f, i) => tone(ac, { freq: f, at: at + i * 0.15, dur: i === 3 ? 0.7 : 0.2, gain: 0.04, type: 'triangle' })),
  // MetropolIO, a retro-futuristic city: synth blips, a register, a gavel. Square and saw, short.
  metDice: (ac) => { for (let i = 0; i < 7; i++) click(ac, { at: i * 0.055 + (i % 2) * 0.012, freq: 1700 - i * 120, gain: 0.05, dur: 0.02 }); click(ac, { at: 0.5, freq: 700, gain: 0.07, dur: 0.03 }); },
  metStep: (ac, at = 0) => tone(ac, { at, freq: 880, slideTo: 660, dur: 0.05, gain: 0.018, type: 'square' }),
  metPick: (ac) => tone(ac, { freq: 1175, dur: 0.04, gain: 0.015, type: 'square' }),
  metTurn: (ac) => { tone(ac, { freq: 659, dur: 0.12, gain: 0.025, type: 'square' }); tone(ac, { freq: 988, at: 0.1, dur: 0.3, gain: 0.022, type: 'square' }); },
  metCoin: (ac, at = 0) => { tone(ac, { at, freq: 988, dur: 0.06, gain: 0.03, type: 'square' }); tone(ac, { at: at + 0.06, freq: 1319, dur: 0.22, gain: 0.03, type: 'square' }); },
  metPay: (ac, at = 0) => { tone(ac, { at, freq: 523, slideTo: 392, dur: 0.16, gain: 0.03, type: 'sawtooth' }); tone(ac, { at: at + 0.14, freq: 330, dur: 0.18, gain: 0.025, type: 'triangle' }); },
  metBuy: (ac) => { click(ac, { freq: 2600, gain: 0.05, dur: 0.02 }); [784, 988, 1175].forEach((f, i) => tone(ac, { freq: f, at: 0.05 + i * 0.06, dur: 0.18, gain: 0.025, type: 'square' })); },
  metBuild: (ac) => [392, 523, 659, 784].forEach((f, i) => tone(ac, { freq: f, at: i * 0.05, dur: 0.12, gain: 0.022, type: 'square' })),
  metSell: (ac) => [784, 659, 523].forEach((f, i) => tone(ac, { freq: f, at: i * 0.05, dur: 0.12, gain: 0.02, type: 'square' })),
  metCard: (ac) => { tone(ac, { freq: 300, slideTo: 1200, dur: 0.25, gain: 0.025, type: 'sawtooth' }); tone(ac, { freq: 1568, at: 0.22, dur: 0.3, gain: 0.02, type: 'sine' }); },
  metJail: (ac) => { tone(ac, { freq: 1568, slideTo: 196, dur: 0.6, gain: 0.03, type: 'sawtooth' }); for (let i = 0; i < 5; i++) tone(ac, { at: 0.1 + i * 0.07, freq: 2093 - i * 180, dur: 0.05, gain: 0.012 }); },
  metFree: (ac) => [523, 784, 1047].forEach((f, i) => tone(ac, { freq: f, at: i * 0.07, dur: 0.2, gain: 0.025, type: 'triangle' })),
  metBid: (ac) => tone(ac, { freq: 740, dur: 0.07, gain: 0.025, type: 'square' }),
  metSold: (ac) => { tone(ac, { freq: 130, slideTo: 70, dur: 0.16, gain: 0.12 }); click(ac, { freq: 900, gain: 0.08, dur: 0.03 }); tone(ac, { at: 0.12, freq: 1047, dur: 0.35, gain: 0.025, type: 'square' }); },
  metError: (ac) => tone(ac, { freq: 220, slideTo: 165, dur: 0.18, gain: 0.04, type: 'square' }),
  metBankrupt: (ac) => [392, 349, 311, 262, 196].forEach((f, i) => tone(ac, { freq: f, at: i * 0.14, dur: i === 4 ? 0.7 : 0.16, gain: 0.03, type: 'sawtooth' })),
  metWin: (ac) => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(ac, { freq: f, at: i * 0.1, dur: i === 4 ? 0.9 : 0.2, gain: 0.03, type: 'square' })),
  // a die hitting the board: a woody knock, softer at each bounce (`at` in seconds)
  metBounce: (ac, at = 0) => { click(ac, { at, freq: 900, gain: 0.12, dur: 0.03 }); tone(ac, { at, freq: 210, slideTo: 140, dur: 0.06, gain: 0.05 }); },
  metThrow: (ac) => { noise(ac, { dur: 0.22, freq: 2400, type: 'bandpass', gain: 0.05, q: 0.6 }); for (let i = 0; i < 4; i++) click(ac, { at: 0.02 + i * 0.035, freq: 2200 - i * 200, gain: 0.04, dur: 0.02 }); },
  metDouble: (ac) => { [784, 1047, 1319, 1568].forEach((f, i) => tone(ac, { freq: f, at: i * 0.06, dur: 0.14, gain: 0.025, type: 'square' })); tone(ac, { at: 0.26, freq: 2093, dur: 0.4, gain: 0.018, type: 'sine' }); },
  metDistrict: (ac) => { [523, 659, 784].forEach((f, i) => tone(ac, { freq: f, at: i * 0.11, dur: 0.12, gain: 0.028, type: 'square' })); [1047, 1319, 1568].forEach((f) => tone(ac, { freq: f, at: 0.36, dur: 0.8, gain: 0.016, type: 'triangle' })); noise(ac, { at: 0.36, dur: 0.6, freq: 6000, type: 'highpass', gain: 0.025 }); },
  metRegister: (ac) => { click(ac, { freq: 3200, gain: 0.06, dur: 0.02 }); click(ac, { at: 0.07, freq: 2600, gain: 0.05, dur: 0.02 }); tone(ac, { at: 0.12, freq: 2637, dur: 0.5, gain: 0.03, type: 'sine' }); tone(ac, { at: 0.12, freq: 3951, dur: 0.35, gain: 0.012, type: 'sine' }); },
  metWhoosh: (ac) => noise(ac, { dur: 0.45, freq: 900, type: 'bandpass', gain: 0.09, q: 0.5 }),
  metShatter: (ac) => { noise(ac, { dur: 0.5, freq: 5000, type: 'highpass', gain: 0.07 }); for (let i = 0; i < 8; i++) click(ac, { at: 0.03 + i * 0.045, freq: 3500 + (i % 3) * 700, gain: 0.05, dur: 0.02 }); },
  metDanger: (ac) => { tone(ac, { freq: 196, dur: 0.14, gain: 0.04, type: 'sawtooth' }); tone(ac, { at: 0.16, freq: 185, dur: 0.2, gain: 0.035, type: 'sawtooth' }); },
};

export function sound(name, at) {
  if (!usePrefs.getState().sound) return;
  try {
    const ac = audio();
    if (ac) SOUNDS[name]?.(ac, at);
  } catch { /* audio is a nicety */ }
}

const HAPTICS = { light: 8, medium: 15, success: [10, 40, 18], error: [25, 40, 25], turn: [12, 60, 12], celebrate: [14, 40, 14, 40, 30], thud: [22] };

export function haptic(kind = 'light') {
  if (!usePrefs.getState().haptics) return;
  try { navigator.vibrate?.(HAPTICS[kind] ?? 10); } catch { /* unsupported (iOS) */ }
}
