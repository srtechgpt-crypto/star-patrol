// 별빛 순찰대 — 효과음·배경음(코드로 합성, 파일 없음)·진동
let ac = null, master = null, musicGain = null, on = true;
let musicTimer = null, musicStep = 0, nextNote = 0;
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

function noise(dur, vol = 0.3, delay = 0) {
  if (!ac || !on) return;
  const t = ac.currentTime + delay;
  const len = Math.floor(ac.sampleRate * dur);
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const s = ac.createBufferSource(), g = ac.createGain(), f = ac.createBiquadFilter();
  f.type = 'lowpass'; f.frequency.value = 1800;
  s.buffer = buf; g.gain.value = vol;
  s.connect(f); f.connect(g); g.connect(master);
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
    case 'item': tone(784, 0.08, 'square', 0.12); tone(1047, 0.08, 'square', 0.12, 0, 0.07); tone(1319, 0.12, 'square', 0.12, 0, 0.14); break;
    case 'hurt': tone(300, 0.25, 'sawtooth', 0.18, -200); noise(0.15, 0.15); break;
    case 'shield': tone(1200, 0.2, 'sine', 0.2, -600); break;
    case 'bomb': noise(0.6, 0.5); tone(200, 0.5, 'sine', 0.35, -150); break;
    case 'warn': for (let k = 0; k < 3; k++) tone(520, 0.18, 'square', 0.12, 0, k * 0.3); break;
    case 'boss': tone(130, 0.6, 'sawtooth', 0.15, 60); break;
    case 'win': [523, 659, 784, 1047].forEach((f, k) => tone(f, 0.18, 'square', 0.14, 0, k * 0.1)); break;
    case 'clear': [523, 659, 784, 659, 784, 1047].forEach((f, k) => tone(f, 0.2, 'triangle', 0.2, 0, k * 0.12)); break;
    case 'tap': tone(660, 0.05, 'sine', 0.12); break;
    case 'over': [392, 330, 262].forEach((f, k) => tone(f, 0.3, 'triangle', 0.18, 0, k * 0.22)); break;
  }
}

export function vibrate(ms) {
  if (on && navigator.vibrate) { try { navigator.vibrate(ms); } catch { /* 무시 */ } }
}

// 간단한 배경음: 밝은 8마디 반복
const MEL = [72, 76, 79, 76, 74, 77, 81, 77, 72, 76, 79, 84, 83, 79, 76, 74];
const BASS = [48, 48, 53, 53, 55, 55, 48, 48];
const mf = (m) => 440 * Math.pow(2, (m - 69) / 12);

export function startMusic() {
  if (!ac || musicTimer) return;
  nextNote = ac.currentTime + 0.05;
  musicTimer = setInterval(() => {
    if (!ac || ac.state !== 'running') return;
    while (nextNote < ac.currentTime + 0.25) {
      const st = musicStep % 16;
      if (on) {
        const t = nextNote - ac.currentTime;
        tone(mf(MEL[st]), 0.16, 'square', 0.5, 0, t, musicGain);
        if (st % 2 === 0) tone(mf(BASS[(st / 2) % 8]), 0.3, 'triangle', 0.9, 0, t, musicGain);
      }
      musicStep++;
      nextNote += 0.2;
    }
  }, 60);
}

export function stopMusic() {
  if (musicTimer) { clearInterval(musicTimer); musicTimer = null; }
}
