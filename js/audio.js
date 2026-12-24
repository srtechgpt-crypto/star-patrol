// 별빛 순찰대 — 효과음·배경음(코드로 합성, 파일 없음)·진동
let ac = null, master = null, musicGain = null, on = true;
let musicTimer = null, musicStep = 0, nextNote = 0, track = null;
const lastPlay = {};

export function initAudio() {
  if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ac = new AC();
  master = ac.createGain(); master.gain.value = on ? 0.5 : 0; master.connect(ac.destination);
  musicGain = ac.createGain(); musicGain.gain.value = 0.16; musicGain.connect(master);
}

export function setSound(v) {
  on = !!v;
  if (master) master.gain.value = on ? 0.5 : 0;
}
export function soundOn() { return on; }

export function suspendAudio() { if (ac && ac.state === 'running') ac.suspend(); }
export function resumeAudio() { if (ac && ac.state === 'suspended') ac.resume(); }

function tone(freq, dur, type = 'square', vol = 0.2, slide = 0, delay = 0, dest = master) {
  if (!ac || !on) return;
  const t = ac.currentTime + delay;
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
  o.connect(g); g.connect(dest);
  o.start(t); o.stop(t + dur + 0.02);
}

function noise(dur, vol = 0.3, delay = 0, dest = master, cut = 1800) {
  if (!ac || !on) return;
  const t = ac.currentTime + delay;
  const len = Math.max(1, Math.floor(ac.sampleRate * dur));
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const s = ac.createBufferSource(), g = ac.createGain(), f = ac.createBiquadFilter();
  f.type = cut > 4000 ? 'highpass' : 'lowpass'; f.frequency.value = cut;
  s.buffer = buf; g.gain.value = vol;
  s.connect(f); f.connect(g); g.connect(dest);
  s.start(t);
}

/** 같은 소리가 너무 자주 나지 않게 */
function gate(name, gap) {
  const now = performance.now();
  if (lastPlay[name] && now - lastPlay[name] < gap) return false;
  lastPlay[name] = now; return true;
}

export function sfx(name) {
  if (!ac || !on) return;
  switch (name) {
    case 'shot': if (gate(name, 110)) tone(880, 0.05, 'square', 0.035, 300); break;
    case 'eshot': if (gate(name, 140)) tone(420, 0.07, 'triangle', 0.05, -120); break;
    case 'pop': if (gate(name, 40)) { tone(660, 0.09, 'triangle', 0.18, 500); tone(990, 0.08, 'sine', 0.12, 400, 0.04); } break;
    case 'coin': if (gate(name, 50)) { tone(1319, 0.05, 'square', 0.07); tone(1760, 0.08, 'square', 0.07, 0, 0.05); } break;
    case 'item': tone(784, 0.08, 'square', 0.12); tone(1047, 0.08, 'square', 0.12, 0, 0.07); tone(1319, 0.12, 'square', 0.12, 0, 0.14); break;
    case 'hurt': tone(300, 0.25, 'sawtooth', 0.18, -200); noise(0.15, 0.15); break;
    case 'shield': tone(1200, 0.2, 'sine', 0.2, -600); break;
    case 'bomb': noise(0.6, 0.5); tone(200, 0.5, 'sine', 0.35, -150); break;
    case 'laser': tone(1400, 0.5, 'sawtooth', 0.12, -1100); noise(0.4, 0.12); break;
    case 'warn': for (let k = 0; k < 3; k++) tone(520, 0.18, 'square', 0.12, 0, k * 0.3); break;
    case 'boss': tone(130, 0.6, 'sawtooth', 0.15, 60); break;
    case 'win': [523, 659, 784, 1047].forEach((f, k) => tone(f, 0.18, 'square', 0.14, 0, k * 0.1)); break;
    case 'clear': [523, 659, 784, 659, 784, 1047].forEach((f, k) => tone(f, 0.2, 'triangle', 0.2, 0, k * 0.12)); break;
    case 'star': tone(1047, 0.12, 'triangle', 0.2); tone(1568, 0.2, 'triangle', 0.18, 0, 0.08); break;
    case 'buy': [659, 880, 1175, 1568].forEach((f, k) => tone(f, 0.1, 'square', 0.12, 0, k * 0.06)); break;
    case 'no': tone(220, 0.15, 'square', 0.1, -60); break;
    case 'tap': tone(660, 0.05, 'sine', 0.12); break;
    case 'over': [392, 330, 262].forEach((f, k) => tone(f, 0.3, 'triangle', 0.18, 0, k * 0.22)); break;
    case 'ending': [523, 659, 784, 1047, 784, 1047, 1319, 1568].forEach((f, k) => tone(f, 0.28, 'triangle', 0.2, 0, k * 0.16)); break;
  }
}

export function vibrate(ms) {
  if (on && navigator.vibrate) { try { navigator.vibrate(ms); } catch { /* 무시 */ } }
}

// ---------- 배경음: 곡마다 가락(16칸×2줄)·베이스(8칸)·빠르기 ----------
// 숫자는 미디 음 높이, 0은 쉼
const TRACKS = {
  // 첫 화면·지도: 느리고 포근하게
  menu: { step: 0.26, wave: 'triangle', vol: 0.45,
    mel: [72, 0, 76, 79, 0, 76, 74, 0, 72, 0, 74, 77, 0, 76, 72, 0, 69, 0, 72, 76, 0, 74, 72, 0, 67, 0, 71, 74, 0, 72, 72, 0],
    bass: [48, 55, 53, 55, 45, 52, 43, 55], drum: false },
  // 반짝 은하: 밝고 통통
  z1: { step: 0.2, wave: 'square', vol: 0.5,
    mel: [72, 76, 79, 76, 74, 77, 81, 77, 72, 76, 79, 84, 83, 79, 76, 74, 72, 76, 79, 76, 77, 81, 84, 81, 79, 77, 76, 74, 72, 0, 79, 0],
    bass: [48, 48, 53, 53, 55, 55, 48, 48], drum: true },
  // 모험 은하: 씩씩하게
  z2: { step: 0.18, wave: 'square', vol: 0.45,
    mel: [69, 0, 72, 76, 74, 72, 69, 72, 71, 0, 74, 77, 76, 74, 71, 74, 72, 0, 76, 79, 77, 76, 72, 76, 74, 76, 77, 79, 81, 0, 76, 0],
    bass: [45, 45, 43, 43, 48, 48, 50, 52], drum: true },
  // 깊은 우주: 살짝 신비롭게
  z3: { step: 0.19, wave: 'triangle', vol: 0.6,
    mel: [64, 67, 71, 74, 71, 67, 64, 0, 66, 69, 72, 76, 72, 69, 66, 0, 67, 71, 74, 79, 78, 74, 71, 0, 76, 74, 71, 69, 67, 0, 64, 0],
    bass: [40, 40, 42, 42, 43, 43, 47, 47], drum: true },
  // 보스: 빠르고 긴장되게
  boss: { step: 0.14, wave: 'sawtooth', vol: 0.32,
    mel: [64, 64, 76, 64, 67, 64, 75, 64, 64, 64, 76, 64, 70, 69, 67, 63, 64, 64, 79, 64, 76, 64, 75, 64, 72, 71, 69, 67, 66, 67, 69, 71],
    bass: [40, 40, 40, 40, 43, 43, 39, 39], drum: true },
  // 끝없는 순찰
  endless: { step: 0.17, wave: 'square', vol: 0.42,
    mel: [74, 0, 74, 77, 81, 0, 79, 77, 76, 0, 76, 79, 83, 0, 81, 79, 77, 0, 77, 81, 84, 0, 83, 81, 79, 77, 76, 74, 76, 0, 69, 0],
    bass: [50, 50, 48, 48, 53, 53, 45, 45], drum: true },
};
const mf = (m) => 440 * Math.pow(2, (m - 69) / 12);

/** 곡 틀기(같은 곡이면 그대로 이어 감) */
export function startMusic(name = 'z1') {
  if (!ac) return;
  if (musicTimer && track === name) return;
  stopMusic();
  track = name;
  const tr = TRACKS[name] || TRACKS.z1;
  musicStep = 0;
  nextNote = ac.currentTime + 0.05;
  musicTimer = setInterval(() => {
    if (!ac || ac.state !== 'running') return;
    while (nextNote < ac.currentTime + 0.25) {
      const st = musicStep % tr.mel.length;
      if (on) {
        const t = nextNote - ac.currentTime;
        const m = tr.mel[st];
        if (m) tone(mf(m), tr.step * 0.85, tr.wave, tr.vol, 0, t, musicGain);
        if (st % 2 === 0) tone(mf(tr.bass[(st / 2) % tr.bass.length]), tr.step * 1.6, 'triangle', 0.9, 0, t, musicGain);
        if (tr.drum) {
          if (st % 4 === 0) tone(110, 0.08, 'sine', 0.9, -70, t, musicGain);          // 쿵
          if (st % 4 === 2) noise(0.05, 0.5, t, musicGain, 6000);                      // 칙
        }
      }
      musicStep++;
      nextNote += tr.step;
    }
  }, 60);
}

export function stopMusic() {
  if (musicTimer) { clearInterval(musicTimer); musicTimer = null; }
  track = null;
}
