// Tiny synthesized sound effects (no audio files). All calls are safe no-ops if audio is unavailable.
let ac = null, noise = null;

function ctx() {
  try {
    ac ||= new (window.AudioContext || window.webkitAudioContext)();
    if (ac.state === 'suspended') ac.resume();
    if (!noise) {
      noise = ac.createBuffer(1, ac.sampleRate * 0.25, ac.sampleRate);
      const d = noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    return ac;
  } catch { return null; }
}
export const unlock = () => { ctx(); };

function burst({ freq, q = 6, dur = 0.06, gain = 0.4, type = 'bandpass', delay = 0 }) {
  const a = ctx(); if (!a) return;
  const t = a.currentTime + delay;
  const src = a.createBufferSource(); src.buffer = noise;
  const f = a.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = a.createGain();
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.003); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(a.destination);
  src.start(t, Math.random() * 0.1); src.stop(t + dur + 0.02);
}
function tone({ freq, to, dur = 0.12, gain = 0.2, type = 'sine', delay = 0 }) {
  const a = ctx(); if (!a) return;
  const t = a.currentTime + delay;
  const o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination); o.start(t); o.stop(t + dur + 0.02);
}

export const sfx = {
  clack: (v = 0.5) => { burst({ freq: 3200, q: 9, dur: 0.05, gain: 0.15 + 0.5 * v }); tone({ freq: 1500, to: 900, dur: 0.04, gain: 0.05 + 0.1 * v, type: 'triangle' }); },
  rail: (v = 0.5) => burst({ freq: 260, q: 1.2, dur: 0.09, gain: 0.12 + 0.35 * v, type: 'lowpass' }),
  pocket: () => { burst({ freq: 180, q: 1, dur: 0.18, gain: 0.5, type: 'lowpass' }); tone({ freq: 220, to: 90, dur: 0.2, gain: 0.18 }); },
  drop: () => { tone({ freq: 520, to: 300, dur: 0.1, gain: 0.18, type: 'triangle' }); },
  land: () => { burst({ freq: 900, q: 2, dur: 0.07, gain: 0.45 }); tone({ freq: 240, to: 160, dur: 0.08, gain: 0.15, type: 'triangle' }); },
  slide: () => burst({ freq: 700, q: 2, dur: 0.08, gain: 0.25 }),
  jump: (i = 0) => { burst({ freq: 2200 + i * 300, q: 5, dur: 0.05, gain: 0.5 }); },
  win: () => [523, 659, 784, 1047].forEach((f, i) => tone({ freq: f, dur: 0.22, gain: 0.16, type: 'triangle', delay: i * 0.1 })),
};
