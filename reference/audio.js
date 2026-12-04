// Âm thanh tổng hợp bằng WebAudio (không tải file). Tiếng trống đồng, chuông, sóng áp lực.
let ctx = null, master = null, muted = false;
try { muted = localStorage.getItem('tddk_mute') === '1'; } catch (e) {}

export function unlockAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume().catch(() => {}); return; }
  try {
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    ctx = new AC(); master = ctx.createGain(); master.gain.value = muted ? 0 : 0.5; master.connect(ctx.destination);
  } catch (e) { ctx = null; }
}
export function setMuted(m) { muted = m; try { localStorage.setItem('tddk_mute', m ? '1' : '0'); } catch (e) {} if (master) master.gain.value = m ? 0 : 0.5; }
export const isMuted = () => muted;

function env(g, t, a, peak, d) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); }
function noiseBuf(sec) { const b = ctx.createBuffer(1, ctx.sampleRate * sec, ctx.sampleRate); const d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b; }

// tiếng trống: thân trầm + mặt đồng ngân
export function drum(strength = 1) {
  if (!ctx || muted) return; const t = ctx.currentTime;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = 'sine'; o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(48, t + 0.35);
  env(g, t, 0.005, 0.9 * strength, 0.6); o.connect(g).connect(master); o.start(t); o.stop(t + 0.8);
  [420, 663, 911].forEach((f, i) => { const b = ctx.createOscillator(), bg = ctx.createGain(); b.type = 'sine'; b.frequency.value = f; env(bg, t, 0.002, 0.08 * strength / (i + 1), 1.4); b.connect(bg).connect(master); b.start(t); b.stop(t + 1.6); });
  const n = ctx.createBufferSource(), ng = ctx.createGain(), lp = ctx.createBiquadFilter();
  n.buffer = noiseBuf(0.2); lp.type = 'lowpass'; lp.frequency.value = 900; env(ng, t, 0.002, 0.25 * strength, 0.12);
  n.connect(lp).connect(ng).connect(master); n.start(t);
}
// chuông ngũ cung
const PENTA = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66];
export function chime(step = 0) {
  if (!ctx || muted) return; const t = ctx.currentTime; const f = PENTA[step % PENTA.length];
  [1, 2.76, 5.4].forEach((m, i) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine'; o.frequency.value = f * m; env(g, t, 0.003, 0.18 / (i + 1.5), 0.9 - i * 0.2); o.connect(g).connect(master); o.start(t); o.stop(t + 1.2); });
}
export function wrong() {
  if (!ctx || muted) return; const t = ctx.currentTime;
  const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'triangle';
  o.frequency.setValueAtTime(220, t); o.frequency.linearRampToValueAtTime(160, t + 0.25);
  env(g, t, 0.01, 0.25, 0.3); o.connect(g).connect(master); o.start(t); o.stop(t + 0.4);
}
export function rumble(sec = 2.5) {
  if (!ctx || muted) return; const t = ctx.currentTime;
  const n = ctx.createBufferSource(), g = ctx.createGain(), lp = ctx.createBiquadFilter();
  n.buffer = noiseBuf(sec); lp.type = 'lowpass'; lp.frequency.setValueAtTime(120, t); lp.frequency.linearRampToValueAtTime(380, t + sec);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.5, t + sec * 0.8); g.gain.exponentialRampToValueAtTime(0.0001, t + sec);
  n.connect(lp).connect(g).connect(master); n.start(t);
}
export function crack() {
  if (!ctx || muted) return; const t = ctx.currentTime;
  const n = ctx.createBufferSource(), g = ctx.createGain(), hp = ctx.createBiquadFilter();
  n.buffer = noiseBuf(0.35); hp.type = 'bandpass'; hp.frequency.value = 1800; hp.Q.value = 0.8; env(g, t, 0.002, 0.5, 0.3);
  n.connect(hp).connect(g).connect(master); n.start(t);
}
export function fanfare(ok = true) {
  if (!ctx || muted) return;
  const notes = ok ? [0, 2, 4, 5] : [3, 1, 0];
  notes.forEach((s, i) => setTimeout(() => chime(s), i * 120));
  if (ok) setTimeout(() => drum(1.2), 480);
}
