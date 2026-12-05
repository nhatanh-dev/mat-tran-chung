/*
 * Âm thanh tổng hợp bằng WebAudio (docs/06 mục 8, dựa trên reference/audio.js): không tải file.
 * Trình duyệt chỉ cho phát sau thao tác của người dùng: armAudio() mở khóa ở lần bấm/gõ phím đầu tiên.
 * Mọi hàm phát im lặng khi chưa mở khóa hoặc đang tắt tiếng.
 */

const MUTE_KEY = 'mtc_mute';
let ctx: AudioContext | null = null,
  master: GainNode | null = null,
  volume = 0.5,
  muted = localStorage.getItem(MUTE_KEY) === '1',
  noise: AudioBuffer | null = null;

function unlock() {
  if (ctx) {
    if (ctx.state === 'suspended') void ctx.resume();
    return;
  }
  try {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : volume;
    master.connect(ctx.destination);
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  } catch {
    ctx = null;
  }
}

/** Âm lượng tổng (0..1) và mở khóa ở thao tác đầu tiên. Máy chiếu 0,5; laptop 0,3. */
export function armAudio(vol: number) {
  volume = vol;
  for (const ev of ['pointerdown', 'keydown'] as const) addEventListener(ev, unlock, { capture: true });
}
export const isMuted = () => muted;
export function setMuted(m: boolean) {
  muted = m;
  localStorage.setItem(MUTE_KEY, m ? '1' : '0');
  if (master) master.gain.value = m ? 0 : volume;
  if (m) music(false);
}

const ready = () => (ctx && master && !muted && ctx.state === 'running' ? ctx : null);

function env(g: GainNode, t: number, a: number, peak: number, d: number) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
}
function tone(type: OscillatorType, f: number, at: number, peak: number, d: number, to?: number) {
  const c = ready();
  if (!c) return;
  const t = c.currentTime + at,
    o = c.createOscillator(),
    g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, t);
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + d);
  env(g, t, 0.005, peak, d);
  o.connect(g).connect(master!);
  o.start(t);
  o.stop(t + d + 0.05);
}
function hiss(at: number, sec: number, filter: BiquadFilterType, f: number, peak: number) {
  const c = ready();
  if (!c) return;
  const t = c.currentTime + at,
    n = c.createBufferSource(),
    g = c.createGain(),
    flt = c.createBiquadFilter();
  n.buffer = noise;
  flt.type = filter;
  flt.frequency.value = f;
  env(g, t, 0.003, peak, sec);
  n.connect(flt).connect(g).connect(master!);
  n.start(t, 0, sec + 0.05);
}

/** Trống đồng: thân trầm + mặt ngân. */
export function drum(strength = 1, at = 0) {
  tone('sine', 110, at, 0.9 * strength, 0.6, 48);
  [420, 663, 911].forEach((f, i) => tone('sine', f, at, (0.08 * strength) / (i + 1), 1.2));
  hiss(at, 0.12, 'lowpass', 900, 0.25 * strength);
}

const PENTA = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.5, 1568];
/** Chuông ngũ cung; step càng lớn càng cao. */
export function chime(step = 0, at = 0, k = 1) {
  const f = PENTA[Math.min(step, PENTA.length - 1)]!;
  [1, 2.76, 5.4].forEach((m, i) => tone('sine', f * m, at, (0.18 * k) / (i + 1.5), 0.9 - i * 0.2));
}
export const correct = () => (chime(2), chime(4, 0.09));
export const wrong = () => tone('triangle', 220, 0, 0.25, 0.3, 160);
/** Giao sợi chỉ: chuông cao dần theo số lần giao liên tiếp. */
export const deliver = (streak: number) => chime(streak + 1);
/** Bíp đếm ngược (last = tiếng cuối cao hơn) kèm trống. */
export function countdown(last: boolean) {
  tone('square', last ? 1320 : 880, 0, 0.12, 0.18);
  drum(last ? 1 : 0.6);
}
/** Báo động bắt đầu: còi hai nhịp + trống dồn (full = máy chiếu, mạnh hơn). */
export function alarm(full: boolean) {
  const k = full ? 1 : 0.6;
  for (let i = 0; i < (full ? 2 : 1); i++) {
    tone('sawtooth', 440, i * 0.7, 0.09 * k, 0.35, 880);
    tone('sawtooth', 880, i * 0.7 + 0.35, 0.09 * k, 0.35, 440);
  }
  for (let i = 0; i < (full ? 6 : 3); i++) drum(0.5 + i * 0.1 * k, i * 0.11);
}
/** Âm báo riêng từng đòn: đâm (chia để trị), khói rít (gieo thù hằn), còi + trống dồn (tổng tấn công). */
export function waveAlarm(rule: 'divide' | 'pairs' | 'surge', full: boolean) {
  const k = full ? 1 : 0.6;
  if (rule === 'divide') {
    for (let i = 0; i < 2; i++) {
      tone('sawtooth', 1400, i * 0.45, 0.1 * k, 0.32, 160);
      drum(0.9 * k, i * 0.45 + 0.3);
    }
  } else if (rule === 'pairs') {
    hiss(0, 1.1, 'bandpass', 700, 0.35 * k);
    tone('triangle', 311, 0.05, 0.12 * k, 0.9);
    tone('triangle', 330, 0.05, 0.12 * k, 0.9);
    drum(0.6 * k, 0.5);
  } else {
    alarm(full);
    tone('sine', 55, 0, 0.8 * k, 1.4, 35);
    for (let i = 0; i < (full ? 8 : 4); i++) drum(0.6 + i * 0.06, 0.8 + i * 0.09);
  }
}
/** Tích tắc 5 s cuối cửa sổ cảnh báo: left = 5..1, càng gần càng dồn. */
export function tick(left: number, full: boolean) {
  const k = full ? 1 : 0.5,
    n = left <= 2 ? 3 : left <= 3 ? 2 : 1;
  for (let i = 0; i < n; i++) tone('square', 1800, i * 0.16, 0.06 * k, 0.05);
}
/** Chặn được: hợp âm sáng. */
export function blocked() {
  [0, 2, 4].forEach((s) => chime(s + 2, 0, 1.3));
  chime(7, 0.25);
}
/** Bị đánh trúng: nổ trầm + nứt. */
export function hit() {
  tone('sine', 90, 0, 1, 0.9, 30);
  hiss(0, 0.6, 'lowpass', 300, 0.6);
  hiss(0.08, 0.3, 'bandpass', 1800, 0.45);
}
/** Tổng kết: mỗi sao một tiếng, cuối là fanfare (≥ 2 sao) hoặc giai điệu nhẹ. */
export function stars(n: number) {
  for (let i = 0; i < n; i++) chime(3 + i * 2, i * 0.5, 1.4);
  const at = n * 0.5 + 0.3,
    notes = n >= 2 ? [0, 2, 4, 5] : [3, 1, 0];
  notes.forEach((s, i) => chime(s + 2, at + i * 0.14));
  if (n >= 2) drum(1.2, at + 0.56);
}

// Nhạc nền nhẹ: một vòng ngũ cung 8 nốt, lặp lại (máy chiếu, LOBBY và PLAY).
const LOOP = [0, 2, 4, 2, 3, 1, 4, 2],
  BEAT = 0.42;
let musicTimer = 0,
  beat = 0;
export function music(on: boolean) {
  if (!on) {
    clearInterval(musicTimer);
    musicTimer = 0;
    return;
  }
  if (musicTimer) return;
  musicTimer = window.setInterval(() => {
    const c = ready();
    if (!c) return;
    const step = LOOP[beat % LOOP.length]!;
    tone('triangle', PENTA[step]! / 2, 0, 0.05, BEAT * 0.9);
    if (beat % 4 === 0) tone('sine', PENTA[0]! / 4, 0, 0.07, BEAT * 3);
    beat++;
  }, BEAT * 1000);
}
