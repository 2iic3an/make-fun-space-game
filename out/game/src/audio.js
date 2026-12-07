// Tiny synthesized sound effects (WebAudio, no assets). All sounds are short
// oscillator blips; the audio context starts on the first user gesture.

export function createAudio() {
  let ctx = null;
  let muted = false;
  const api = {
    get muted() { return muted; },
    toggleMute() { muted = !muted; return muted; },
    unlock() {
      if (!ctx) {
        try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { ctx = null; }
      }
      if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
    },
    blip(freq, dur, type = 'sine', vol = 0.12, slide = 0) {
      if (muted || !ctx) return;
      try {
        const t = ctx.currentTime;
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = type; o.frequency.setValueAtTime(freq, t);
        if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), t + dur);
        g.gain.setValueAtTime(vol, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        o.connect(g).connect(ctx.destination);
        o.start(t); o.stop(t + dur + 0.02);
      } catch { /* audio is cosmetic */ }
    },
    surveyTick() { api.blip(880, 0.07, 'sine', 0.06); },
    surveyDone() { api.blip(523, 0.12, 'sine', 0.12); setTimeout(() => api.blip(784, 0.18, 'sine', 0.12), 110); },
    dock() { api.blip(392, 0.1, 'triangle', 0.12); setTimeout(() => api.blip(523, 0.16, 'triangle', 0.12), 100); },
    mine() { api.blip(220 + Math.random() * 80, 0.05, 'square', 0.04); },
    damage() { api.blip(140, 0.2, 'sawtooth', 0.12, -60); },
    scan() { api.blip(660, 0.35, 'sine', 0.08, 440); },
    win() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => api.blip(f, 0.25, 'triangle', 0.12), i * 140)); },
    lose() { [392, 330, 262, 196].forEach((f, i) => setTimeout(() => api.blip(f, 0.3, 'triangle', 0.1), i * 160)); },
  };
  return api;
}
