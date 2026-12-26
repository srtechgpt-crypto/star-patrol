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
  // 1판 풍선 축제: 밝고 신나게 (16마디: 가락+화음 아르페지오+베이스+북)
  fest: { step: 0.165, wave: 'square', vol: 0.34, drum: true,
    mel: [76, 0, 79, 76, 72, 0, 74, 76, 74, 0, 79, 74, 71, 0, 72, 74, 72, 0, 76, 72, 69, 0, 71, 72, 69, 72, 77, 76, 74, 72, 69, 0, 76, 0, 79, 84, 79, 0, 76, 79, 79, 78, 79, 83, 79, 0, 74, 0, 81, 0, 77, 81, 84, 81, 77, 0, 83, 0, 81, 79, 74, 0, 79, 0, 81, 0, 0, 76, 72, 76, 81, 0, 79, 0, 0, 76, 71, 76, 79, 0, 77, 0, 0, 72, 69, 72, 77, 79, 76, 0, 72, 76, 79, 0, 0, 0, 77, 76, 74, 77, 81, 0, 77, 0, 79, 77, 74, 79, 83, 0, 79, 0, 84, 0, 79, 76, 84, 0, 79, 76, 74, 76, 77, 79, 81, 83, 0, 0],
    chords: [[48, 52, 55], [43, 47, 50], [45, 48, 52], [41, 45, 48], [48, 52, 55], [43, 47, 50], [41, 45, 48], [43, 47, 50], [45, 48, 52], [40, 43, 47], [41, 45, 48], [48, 52, 55], [38, 41, 45], [43, 47, 50], [48, 52, 55], [43, 47, 50]] },
  // 문어 비행접시: 쫓고 쫓기는 느낌 (16마디: 가락+화음 아르페지오+베이스+북)
  octo: { step: 0.13, wave: 'sawtooth', vol: 0.24, drum: true,
    mel: [69, 69, 81, 69, 76, 69, 74, 72, 69, 69, 81, 69, 72, 74, 76, 0, 65, 65, 77, 65, 72, 65, 71, 69, 67, 67, 79, 67, 74, 72, 71, 67, 69, 69, 81, 69, 76, 69, 74, 72, 81, 79, 76, 74, 72, 74, 76, 0, 74, 77, 81, 77, 74, 77, 81, 82, 80, 0, 76, 80, 83, 0, 80, 0, 81, 0, 84, 81, 77, 81, 84, 0, 83, 0, 86, 83, 79, 83, 86, 0, 88, 0, 84, 81, 84, 0, 81, 76, 81, 76, 72, 76, 81, 0, 0, 0, 74, 74, 86, 74, 81, 74, 77, 74, 76, 76, 88, 76, 80, 76, 83, 80, 81, 84, 88, 84, 81, 76, 72, 76, 80, 83, 88, 83, 80, 76, 71, 68],
    chords: [[45, 48, 52], [45, 48, 52], [41, 45, 48], [43, 47, 50], [45, 48, 52], [45, 48, 52], [38, 41, 45], [40, 44, 47], [41, 45, 48], [43, 47, 50], [45, 48, 52], [45, 48, 52], [38, 41, 45], [40, 44, 47], [45, 48, 52], [40, 44, 47]] },
  // ==== v3 새 곡(tools/compose_v3.py가 만듦) ====
  // 로봇 공장·구름 띠: 통통 튀는 행진
  star: { step: 0.17, wave: 'square', vol: 0.32, drum: true,
    mel: [77, 0, 72, 77, 81, 0, 77, 72, 77, 81, 84, 0, 81, 0, 77, 0, 82, 0, 77, 82, 86, 0, 82, 77, 79, 0, 84, 0, 88, 84, 79, 76, 74, 0, 69, 74, 77, 0, 74, 69, 74, 77, 81, 0, 77, 0, 74, 0, 86, 0, 82, 86, 79, 0, 74, 0, 79, 81, 84, 86, 88, 0, 79, 0, 89, 0, 0, 86, 89, 0, 86, 82, 91, 0, 0, 88, 91, 0, 88, 84, 84, 0, 0, 81, 84, 0, 81, 76, 77, 0, 0, 74, 77, 0, 74, 69, 86, 0, 0, 82, 86, 0, 82, 79, 84, 86, 88, 89, 91, 88, 84, 79, 77, 0, 84, 0, 77, 0, 0, 0, 79, 81, 84, 86, 88, 0, 79, 0],
    chords: [[41, 45, 48], [41, 45, 48], [46, 50, 53], [48, 52, 55], [38, 41, 45], [38, 41, 45], [43, 46, 50], [48, 52, 55], [46, 50, 53], [48, 52, 55], [45, 48, 52], [38, 41, 45], [43, 46, 50], [48, 52, 55], [41, 45, 48], [48, 52, 55]] },
  // 꽃게 소행성·토마토 농장: 씩씩한 모험
  drum: { step: 0.155, wave: 'square', vol: 0.3, drum: true,
    mel: [74, 74, 0, 74, 77, 74, 69, 0, 74, 74, 0, 77, 81, 0, 77, 74, 82, 82, 0, 82, 86, 82, 77, 0, 79, 84, 88, 0, 84, 0, 79, 0, 74, 74, 0, 74, 77, 74, 69, 0, 77, 77, 0, 81, 84, 0, 81, 77, 86, 82, 79, 0, 82, 79, 74, 0, 81, 0, 84, 0, 88, 0, 0, 0, 86, 0, 86, 89, 86, 0, 82, 0, 84, 0, 84, 88, 84, 0, 79, 0, 81, 0, 81, 84, 81, 0, 77, 0, 74, 0, 74, 77, 74, 0, 69, 0, 79, 82, 86, 82, 79, 82, 86, 0, 82, 86, 89, 86, 82, 86, 89, 0, 91, 91, 88, 88, 84, 84, 79, 79, 81, 0, 76, 0, 81, 82, 84, 0],
    chords: [[38, 41, 45], [38, 41, 45], [46, 50, 53], [48, 52, 55], [38, 41, 45], [41, 45, 48], [43, 46, 50], [45, 48, 52], [46, 50, 53], [48, 52, 55], [41, 45, 48], [38, 41, 45], [43, 46, 50], [46, 50, 53], [48, 52, 55], [45, 48, 52]] },
  // 용의 둥지·무지개 은하: 바람 타고 훨훨
  wind: { step: 0.17, wave: 'triangle', vol: 0.55, drum: true,
    mel: [74, 0, 79, 83, 0, 0, 79, 0, 78, 0, 74, 69, 0, 0, 74, 0, 76, 0, 79, 83, 0, 0, 79, 0, 84, 79, 84, 0, 79, 0, 0, 0, 74, 0, 79, 83, 0, 0, 79, 0, 78, 0, 74, 69, 0, 0, 74, 0, 84, 0, 86, 88, 0, 84, 79, 0, 69, 74, 78, 81, 0, 78, 74, 0, 83, 0, 0, 79, 76, 0, 79, 0, 90, 0, 0, 86, 83, 0, 86, 0, 88, 0, 0, 84, 79, 0, 84, 0, 79, 81, 83, 0, 86, 0, 0, 0, 84, 81, 76, 81, 84, 88, 0, 0, 69, 74, 78, 81, 0, 78, 74, 0, 79, 0, 0, 83, 79, 0, 0, 0, 69, 0, 74, 0, 78, 0, 74, 0],
    chords: [[43, 47, 50], [38, 42, 45], [40, 43, 47], [48, 52, 55], [43, 47, 50], [38, 42, 45], [48, 52, 55], [38, 42, 45], [40, 43, 47], [47, 50, 54], [48, 52, 55], [43, 47, 50], [45, 48, 52], [38, 42, 45], [43, 47, 50], [38, 42, 45]] },
  // 톱니 공장·수정 소행성: 쿵쿵 돌아가는 기계
  deep: { step: 0.15, wave: 'square', vol: 0.28, drum: true,
    mel: [76, 0, 76, 71, 76, 0, 83, 0, 76, 0, 76, 71, 76, 0, 83, 0, 84, 0, 88, 84, 79, 0, 76, 0, 69, 0, 74, 69, 78, 0, 74, 0, 76, 0, 76, 71, 76, 0, 83, 0, 79, 0, 79, 74, 79, 0, 86, 0, 81, 0, 84, 81, 76, 0, 72, 0, 86, 83, 78, 83, 86, 0, 0, 0, 88, 0, 84, 0, 88, 91, 88, 84, 78, 0, 74, 0, 78, 81, 78, 74, 90, 0, 86, 0, 83, 86, 83, 78, 76, 0, 0, 0, 76, 79, 83, 0, 88, 84, 81, 0, 88, 84, 81, 0, 86, 83, 79, 0, 86, 83, 79, 0, 84, 0, 86, 0, 88, 0, 90, 0, 90, 0, 86, 0, 78, 0, 0, 0],
    chords: [[40, 43, 47], [40, 43, 47], [48, 52, 55], [38, 42, 45], [40, 43, 47], [43, 47, 50], [45, 48, 52], [47, 50, 54], [48, 52, 55], [38, 42, 45], [47, 50, 54], [40, 43, 47], [45, 48, 52], [43, 47, 50], [48, 52, 55], [47, 50, 54]] },
  // 나비 성운·태양 궁전: 신비로운 마지막 여행
  moon: { step: 0.175, wave: 'triangle', vol: 0.55, drum: true,
    mel: [84, 0, 79, 0, 84, 87, 0, 0, 84, 0, 80, 0, 84, 87, 0, 0, 82, 0, 79, 0, 75, 79, 82, 0, 86, 0, 82, 0, 77, 0, 82, 0, 84, 0, 79, 0, 84, 87, 0, 0, 84, 0, 80, 0, 84, 87, 0, 0, 84, 80, 77, 0, 80, 0, 0, 0, 79, 0, 82, 0, 79, 0, 74, 0, 84, 0, 0, 87, 84, 0, 80, 0, 86, 0, 0, 89, 86, 0, 82, 0, 86, 0, 0, 82, 79, 0, 74, 0, 84, 0, 87, 0, 91, 0, 0, 0, 84, 0, 80, 77, 80, 0, 77, 0, 84, 0, 80, 75, 80, 0, 84, 0, 82, 84, 86, 87, 89, 0, 86, 0, 83, 0, 0, 0, 74, 0, 0, 0],
    chords: [[48, 51, 55], [44, 48, 51], [39, 43, 46], [46, 50, 53], [48, 51, 55], [44, 48, 51], [41, 44, 48], [43, 46, 50], [44, 48, 51], [46, 50, 53], [43, 46, 50], [48, 51, 55], [41, 44, 48], [44, 48, 51], [46, 50, 53], [43, 47, 50]] },
  // 모험 은하 보스: 우르르 돌진
  gear: { step: 0.125, wave: 'sawtooth', vol: 0.22, drum: true,
    mel: [76, 76, 83, 76, 79, 76, 71, 0, 76, 76, 83, 76, 79, 76, 71, 0, 81, 81, 84, 81, 88, 84, 81, 0, 78, 83, 87, 83, 78, 83, 87, 0, 76, 76, 83, 76, 79, 76, 71, 0, 84, 84, 91, 84, 88, 84, 79, 0, 88, 84, 81, 84, 88, 84, 81, 76, 78, 83, 87, 83, 78, 83, 87, 0, 88, 0, 88, 84, 81, 0, 81, 0, 83, 0, 83, 79, 76, 0, 76, 0, 81, 84, 88, 84, 81, 84, 88, 0, 87, 0, 83, 0, 78, 0, 0, 0, 84, 84, 84, 88, 91, 91, 91, 88, 81, 81, 81, 84, 88, 88, 88, 84, 78, 78, 83, 83, 87, 87, 90, 0, 90, 87, 83, 78, 87, 83, 78, 75],
    chords: [[40, 43, 47], [40, 43, 47], [45, 48, 52], [47, 51, 54], [40, 43, 47], [48, 52, 55], [45, 48, 52], [47, 51, 54], [45, 48, 52], [40, 43, 47], [45, 48, 52], [47, 51, 54], [48, 52, 55], [45, 48, 52], [47, 51, 54], [47, 51, 54]] },
  // 깊은 우주 보스: 웅장한 마지막 싸움
  sun: { step: 0.12, wave: 'sawtooth', vol: 0.22, drum: true,
    mel: [84, 79, 84, 87, 84, 79, 84, 0, 84, 87, 91, 0, 87, 0, 84, 0, 84, 80, 84, 87, 84, 80, 84, 0, 86, 0, 83, 0, 79, 0, 74, 0, 84, 79, 84, 87, 84, 79, 84, 0, 77, 80, 84, 0, 80, 0, 77, 0, 87, 87, 84, 84, 80, 80, 84, 0, 86, 0, 83, 0, 79, 0, 74, 0, 84, 0, 0, 80, 84, 0, 77, 0, 87, 0, 0, 84, 87, 0, 79, 0, 84, 0, 0, 80, 84, 0, 77, 0, 74, 79, 83, 0, 86, 83, 79, 0, 80, 84, 87, 84, 80, 84, 87, 84, 77, 80, 84, 80, 77, 80, 84, 80, 74, 0, 79, 0, 83, 0, 86, 0, 86, 83, 79, 74, 86, 83, 79, 74],
    chords: [[48, 51, 55], [48, 51, 55], [44, 48, 51], [43, 47, 50], [48, 51, 55], [41, 44, 48], [44, 48, 51], [43, 47, 50], [41, 44, 48], [48, 51, 55], [41, 44, 48], [43, 47, 50], [44, 48, 51], [41, 44, 48], [43, 47, 50], [43, 47, 50]] },
  // ==== 새 곡 끝 ====
};
const mf = (m) => 440 * Math.pow(2, (m - 69) / 12);

/** 새 곡(chords가 있는 곡)의 한 칸: 가락 겹침 + 아르페지오 + 튀는 베이스 + 북 */
function richStep(tr, st, t, m) {
  const ch = tr.chords[Math.floor(st / 8) % tr.chords.length], k = st % 8;
  if (m) tone(mf(m) * 1.005, tr.step * 1.4, 'triangle', tr.vol * 0.7, 0, t + 0.012, musicGain);   // 가락 뒤에 살짝 겹친 소리
  tone(mf(ch[[0, 1, 2, 1][k % 4]] + 24), tr.step * 0.9, 'triangle', 0.22, 0, t, musicGain);
  if (k === 0 || k === 3 || k === 6) tone(mf(ch[0] - (k === 3 ? 0 : 12)), tr.step * 1.7, 'triangle', 0.85, 0, t, musicGain);
  if (k === 0) for (const n of ch) tone(mf(n + 12), tr.step * 7.5, 'sine', 0.13, 0, t, musicGain);
  if (k === 0 || k === 4) tone(130, 0.11, 'sine', 0.85, -90, t, musicGain);
  if (k === 2 || k === 6) noise(0.09, 0.32, t, musicGain, 3200);
  noise(0.03, k % 2 ? 0.2 : 0.1, t, musicGain, 8000);
}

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
        if (tr.chords) { richStep(tr, st, t, m); musicStep++; nextNote += tr.step; continue; }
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
