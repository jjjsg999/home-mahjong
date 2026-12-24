// The tiles sound like pool balls. The sound is made in code: two hard balls touch for a fraction of a millisecond, which gives one very
// short knock near 1.6 kHz, a little brightness above it, and a faint room behind. Calls use the phone's own Cantonese voice.
const get = (k, d) => { try { return localStorage.getItem('hjw-' + k) ?? d; } catch { return d; } }, put = (k, v) => { try { localStorage.setItem('hjw-' + k, v); } catch {} };
export const sound = {
  get tiles() { return get('tiles', '1') === '1'; }, set tiles(v) { put('tiles', v ? '1' : '0'); },
  get calls() { return get('calls', '') === '1'; }, set calls(v) { put('calls', v ? '1' : '0'); }, get chosen() { return get('calls', '') !== ''; },
};
// One collision as samples. pitch: 1 is a normal ball. hard: 0 to 1, how firmly they meet (harder is brighter).
export function collision(rate, pitch = 1, hard = .7, rnd = Math.random) {
  const n = Math.floor(rate * .085), y = new Float32Array(n), w = 2 * Math.PI / rate, ball = (t0, gain, p) => {
    for (let i = Math.max(0, Math.ceil(t0 * rate)); i < n; i++) { const t = i / rate - t0; if (t > .02) break; const rise = Math.min(1, t / (.00016 - .00007 * hard));
      y[i] += gain * rise * (Math.exp(-t / .0011) * Math.sin(w * 1620 * p * t * rate) + (.16 + .3 * hard) * Math.exp(-t / .0007) * Math.sin(w * 3650 * p * t * rate) + .16 * hard * Math.exp(-t / .0005) * Math.sin(w * 6100 * p * t * rate) + .05 * Math.exp(-t / .006) * Math.sin(w * 2140 * p * t * rate)); }
  };
  ball(0, 1, pitch); ball(.00021, -.55, pitch * 1.07); ball(.0021, .2, pitch * .97); ball(.0047, .1, pitch * .92); // the two balls, then the table and the wall
  let a = 0, b = 0; for (let i = 0; i < n; i++) { const t = i / rate, x = (rnd() * 2 - 1); a += (x - a) * .22; b += (a - b) * .07; y[i] += (a - b) * .11 * Math.min(1, t / .002) * Math.exp(-t / .024); }
  let top = 0; for (const v of y) top = Math.max(top, Math.abs(v)); for (let i = 0; i < n; i++) y[i] *= .95 / top * Math.min(1, (n - i) / (rate * .01));
  return y;
}
let ctx = null, bank = null, bus = null;
export function wake() {
  try {
    if (!ctx) {
      ctx = new (window.AudioContext || window.webkitAudioContext)(); bus = ctx.createDynamicsCompressor(); bus.threshold.value = -8; bus.connect(ctx.destination);
      bank = Array.from({ length: 10 }, (_, i) => { const b = ctx.createBuffer(1, Math.floor(ctx.sampleRate * .085), ctx.sampleRate); b.copyToChannel(collision(ctx.sampleRate, .93 + i % 5 * .035, i < 5 ? .85 : .35).subarray(0, b.length), 0); return b; });
    }
    if (ctx.state !== 'running') ctx.resume();
  } catch {}
}
// v: loudness. A soft touch uses the duller half of the bank.
export function clack(v = 1, at = 0) { if (!ctx || !sound.tiles) return; const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = bank[(v > .5 ? 0 : 5) + Math.floor(Math.random() * 5)]; s.playbackRate.value = .98 + Math.random() * .04; g.gain.value = .9 * v; s.connect(g).connect(bus); s.start(ctx.currentTime + at); }
// A new hand opens like a break shot: one hard hit, then the balls scatter.
export function breakShot() { clack(1); let t = .035; for (let i = 0; i < 24 && t < 1.5; i++) { clack(Math.max(.07, .75 * Math.exp(-t * 2.1) * (.5 + Math.random() * .6)), t); t += .012 + Math.random() * .05 * (1 + t * 2.6); } }
export function chime(good) { if (!ctx || !sound.tiles) return; (good ? [523, 659, 784, 1047] : [392, 440, 523]).forEach((f, i) => { const t = ctx.currentTime + i * .11, o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'triangle'; o.frequency.value = f; g.gain.setValueAtTime(.16, t); g.gain.exponentialRampToValueAtTime(.001, t + .7); o.connect(g).connect(bus); o.start(t); o.stop(t + .72); }); }
const voice = () => { try { return speechSynthesis.getVoices().find(x => /zh[-_]HK|yue/i.test(x.lang)); } catch { return null; } };
try { speechSynthesis.getVoices(); } catch {}
export const hasVoice = () => !!voice();
export function speak(txt, call = false) { if (!sound.calls || !ctx) return; try { const y = speechSynthesis, v = voice(); if (!v) return; if (call || y.pending) y.cancel(); const u = new SpeechSynthesisUtterance(txt); u.voice = v; u.lang = v.lang; u.rate = 1.15; u.volume = call ? 1 : .8; y.speak(u); } catch {} }
