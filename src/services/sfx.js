// Sons 100% sintetizados (WebAudio): zero arquivos, zero peso de rede.
// Só toca após interação do usuário (política dos navegadores) e respeita as configurações.
import { store } from '../store.js';

let ctx = null;
let master = null;
let musicTimer = null;

function audio() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.6;
    master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, { at = 0, dur = 0.12, type = 'square', vol = 0.08, slide = 0 } = {}) {
  const a = audio();
  if (!a) return;
  const t0 = a.currentTime + at;
  const osc = a.createOscillator();
  const g = a.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slide) osc.frequency.linearRampToValueAtTime(freq + slide, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

const on = () => store.state.settings.sound;
const play = (fn) => () => { if (on()) fn(); };

export const sfx = {
  click: play(() => tone(520, { dur: 0.06, vol: 0.05 })),
  hover: play(() => tone(760, { dur: 0.03, vol: 0.02 })),
  open: play(() => { tone(440, { dur: 0.07 }); tone(660, { at: 0.07, dur: 0.1 }); }),
  step: play(() => tone(110 + Math.random() * 30, { dur: 0.04, vol: 0.03, type: 'triangle' })),
  correct: play(() => [523, 659, 784, 1046].forEach((f, i) => tone(f, { at: i * 0.07, dur: 0.14, type: 'triangle', vol: 0.09 }))),
  wrong: play(() => { tone(220, { dur: 0.18, type: 'sawtooth', vol: 0.06, slide: -60 }); tone(165, { at: 0.16, dur: 0.25, type: 'sawtooth', vol: 0.06, slide: -50 }); }),
  reward: play(() => [784, 988, 1175, 1568].forEach((f, i) => tone(f, { at: i * 0.08, dur: 0.16, type: 'square', vol: 0.07 }))),
  levelUp: play(() => [523, 659, 784, 1046, 784, 1046, 1318].forEach((f, i) => tone(f, { at: i * 0.09, dur: 0.18, type: 'triangle', vol: 0.1 }))),
};

// Música ambiente: arpejos suaves em escala pentatônica (opcional).
const SCALE = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33];
export function setMusic(enabled) {
  if (musicTimer) { clearInterval(musicTimer); musicTimer = null; }
  if (!enabled) return;
  let step = 0;
  musicTimer = setInterval(() => {
    if (document.hidden || !store.state.settings.music) return;
    const base = [0, 2, 4, 2, 3, 1, 4, 5][step % 8];
    tone(SCALE[base % SCALE.length], { dur: 0.5, type: 'sine', vol: 0.035 });
    if (step % 4 === 0) tone(SCALE[0] / 2, { dur: 1.1, type: 'triangle', vol: 0.03 });
    step++;
  }, 480);
}

// Mantém a música alinhada às configurações.
let lastMusic = false;
store.subscribe((s) => {
  if (s.settings.music !== lastMusic) {
    lastMusic = s.settings.music;
    if (lastMusic) audio();
    setMusic(lastMusic);
  }
});
