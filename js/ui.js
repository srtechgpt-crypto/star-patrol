// 별빛 순찰대 — 화면 전환·입력·저장·게임 루프
import {
  W, H, STEP, MAX_STEPS, STAGES, SAVE_KEY, DIFF, BOMB_START,
  loadSave, recordBest, checkName, topOf, stageBonus,
} from './core.js';
import { Game, drawBackground } from './game.js';
import { STAGE_INFO } from './stages.js';
import { initAudio, sfx, vibrate, setSound, startMusic, stopMusic, suspendAudio, resumeAudio } from './audio.js';

export const VERSION = '1.0.0';

const $ = (id) => document.getElementById(id);
const stageEl = $('stage');
const cv = $('cv');
const ctx = cv.getContext('2d');

// ---------- 그림 ----------
const IMG_NAMES = ['ship0', 'ship1', 'ship2', 'ship3', 'ship4', 'ship5', 'e_balloon', 'e_balloon2', 'e_drone', 'e_bug', 'e_star', 'e_jelly', 'e_cloud',
  'i_power', 'i_shield', 'i_bomb', 'i_heart', 'boss1', 'boss2', 'boss3', 'boss4', 'boss5'];
const img = {};
function loadImages() {
  return Promise.all(IMG_NAMES.map(n => new Promise(res => {
    const im = new Image();
    im.onload = () => { im.white = whiteOf(im); img[n] = im; res(); };
    im.onerror = () => res();       // 그림이 없어도 동그라미로 대신 그림
    im.src = `img/${n}.png`;
  })));
}
function whiteOf(im) {
  const c = document.createElement('canvas');
  c.width = im.width; c.height = im.height;
  const g = c.getContext('2d');
  g.drawImage(im, 0, 0);
  g.globalCompositeOperation = 'source-atop';
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, c.width, c.height);
  return c;
}

// ---------- 저장 ----------
let save, readonly = false, saveFailed = false;
function readSave() {
  let raw = null;
  try { raw = localStorage.getItem(SAVE_KEY); } catch {
    // 읽기 실패: 기존 기록을 기본값으로 덮지 않도록 이번 실행은 저장하지 않음
    save = loadSave(null).save; readonly = true;
    toast('기록을 읽지 못해 이번에는 저장하지 않아요');
    return;
  }
  const r = loadSave(raw);
  save = r.save;
  readonly = r.readonly;
  if (r.backup && raw) {
    // 고치기 전 원문을 시각 붙은 키에 보관하고, 다시 읽어 같을 때만 저장 허용
    const key = SAVE_KEY + '.bak.' + Date.now();
    let kept = false;
    try { localStorage.setItem(key, raw); kept = localStorage.getItem(key) === raw; } catch { kept = false; }
    if (!kept) { readonly = true; toast('예전 기록을 보관하지 못해 이번에는 저장하지 않아요'); }
  }
  if (r.status === 'newer') toast('새 버전 기록이라 이 앱에서는 저장하지 않아요');
}
function writeSave() {
  if (readonly) return true;
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(save));
    saveFailed = false;
  } catch {
    saveFailed = true;
  }
  $('saveFail').hidden = !saveFailed;
  return !saveFailed;
}
$('btnSaveRetry').onclick = () => { if (writeSave()) toast('저장했어요'); };

// ---------- 화면 크기 ----------
let scale = 1, dpr = 1;
function fit() {
  const vw = window.innerWidth, vh = window.innerHeight;
  scale = Math.min(vw / W, vh / H);
  const w = Math.floor(W * scale), h = Math.floor(H * scale);
  stageEl.style.width = w + 'px';
  stageEl.style.height = h + 'px';
  stageEl.style.left = Math.floor((vw - w) / 2) + 'px';
  stageEl.style.top = Math.floor((vh - h) / 2) + 'px';
  stageEl.style.fontSize = (16 * scale) + 'px';
  dpr = Math.min(window.devicePixelRatio || 1, 3);
  cv.width = Math.round(w * dpr);
  cv.height = Math.round(h * dpr);
  ctx.setTransform(cv.width / W, 0, 0, cv.height / H, 0, 0);
  ctx.imageSmoothingEnabled = false;
}
window.addEventListener('resize', fit);

// ---------- 화면 전환 ----------
const SCREENS = ['scrTitle', 'scrWho', 'scrDiff', 'scrPause', 'scrRetry', 'scrClear', 'scrOver'];
function show(id) {
  for (const s of SCREENS) $(s).hidden = s !== id;
  const playing = id === null;
  $('btnPause').hidden = !playing;
  $('btnBomb').hidden = !playing;
}
function toast(msg) {
  const t = $('toast');
  t.textContent = msg; t.hidden = false;
  clearTimeout(toast.tm);
  toast.tm = setTimeout(() => { t.hidden = true; }, 2200);
}

// ---------- 상태 ----------
let mode = 'title';   // title | menu | play | pause | result
let game = null;
let sess = null;      // {p, d, stage, snap:{score,hearts,power,bombs}, retries}
let demo = null;      // 첫 화면 배경용

function shipOf(p) { return p % 6; }

function renderTitle() {
  const tops = $('tops');
  tops.innerHTML = '';
  const e = topOf(save, 'easy'), h = topOf(save, 'hard');
  if (!e && !h) {
    tops.innerHTML = '<div class="empty">아직 기록이 없어요. [시작]을 눌러 첫 기록을 만들어요!</div>';
  } else {
    if (e) addTop(tops, '쉬움 1등', e);
    if (h) addTop(tops, '어려움 1등', h);
  }
  $('btnSound').textContent = save.sound ? '🔊 소리 켜짐' : '🔇 소리 꺼짐';
  $('ver').textContent = 'v' + VERSION;
}
function addTop(el, label, t) {
  const d = document.createElement('div');
  d.innerHTML = `${label} · <span></span> <b>${t.score.toLocaleString('ko-KR')}</b>`;
  d.querySelector('span').textContent = t.name;
  el.appendChild(d);
}

let editing = false;
function renderWho() {
  const box = $('cards');
  box.innerHTML = '';
  box.classList.toggle('editing', editing);
  $('editHint').hidden = !editing;
  $('btnEdit').textContent = editing ? '✔ 다 바꿨어요' : '✏️ 이름 바꾸기';
  $('whoTitle').textContent = editing ? '누구 이름을 바꿀까요?' : '누가 하나요?';
  save.names.forEach((n, i) => {
    const b = document.createElement('button');
    b.className = 'card' + (i === save.last.p ? ' last' : '');
    const best = save.best[i];
    b.innerHTML = `<img src="img/ship${shipOf(i)}.png" alt=""><span class="nm"></span><span class="bs">쉬움 ${best.easy.toLocaleString('ko-KR')} · 어려움 ${best.hard.toLocaleString('ko-KR')}</span>`;
    b.querySelector('.nm').textContent = n;
    b.onclick = () => {
      sfx('tap');
      if (editing) openNameDlg(i);
      else { save.last.p = i; writeSave(); goDiff(); }
    };
    box.appendChild(b);
  });
}

let dlgIdx = -1;
function openNameDlg(i) {
  dlgIdx = i;
  $('nameInput').value = save.names[i];
  $('nameErr').textContent = '';
  $('dlgName').hidden = false;
  setTimeout(() => $('nameInput').focus(), 50);
}
$('nameCancel').onclick = () => { $('dlgName').hidden = true; };
$('nameOk').onclick = () => {
  const r = checkName($('nameInput').value, save.names, dlgIdx);
  if (!r.ok) { $('nameErr').textContent = r.msg; return; }
  save.names[dlgIdx] = r.name;
  writeSave();
  $('dlgName').hidden = true;
  renderWho();
};
$('nameInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('nameOk').click(); });

$('btnEdit').onclick = () => { sfx('tap'); editing = !editing; renderWho(); };

function goTitle() {
  stopMusic();
  mode = 'title';
  game = null; sess = null;
  editing = false;
  renderTitle();
  show('scrTitle');
}
function goWho() { mode = 'menu'; editing = false; renderWho(); show('scrWho'); }
function goDiff() { mode = 'menu'; $('diffWho').textContent = save.names[save.last.p]; show('scrDiff'); }

$('btnStart').onclick = () => { initAudio(); setSound(save.sound); sfx('tap'); goWho(); };
$('btnSound').onclick = () => {
  initAudio();
  save.sound = !save.sound; setSound(save.sound); writeSave(); renderTitle();
  if (save.sound) sfx('tap');
};
$('btnDiffBack').onclick = () => { sfx('tap'); goWho(); };
document.querySelectorAll('.diff').forEach(b => {
  b.onclick = () => {
    sfx('tap');
    save.last.d = b.dataset.d; writeSave();
    newSession(save.last.p, save.last.d);
  };
});

// ---------- 게임 진행 ----------
function newSession(p, d) {
  sess = { p, d, stage: 1, retries: 0, snap: { score: 0, hearts: DIFF[d].hearts, power: 1, bombs: BOMB_START } };
  startStage();
}

function startStage() {
  const s = sess.snap;
  game = new Game({
    diff: sess.d, stage: sess.stage, score: s.score, hearts: s.hearts, power: s.power, bombs: s.bombs,
    ship: shipOf(sess.p), retries: sess.retries,
    hooks: { sfx, vibrate },
  });
  mode = 'play';
  movePtr = null;
  show(null);
  updateBombBtn();
  startMusic();
}

/** 확정 점수를 최고 기록에 올림 */
function commitScore(score) {
  const isNew = recordBest(save, sess.p, sess.d, score);
  writeSave();
  return isNew;
}

function onResult(r) {
  stopMusic();
  mode = 'result';
  movePtr = null;
  const p = game.player;
  if (r === 'clear') {
    const bonus = stageBonus(p.hearts);
    const score = game.score + bonus;
    const isNew = commitScore(score);
    const last = sess.stage >= STAGES;
    $('clearTitle').textContent = last ? '모두 구했어요!' : `${sess.stage}판 성공!`;
    $('clearBonus').textContent = '+' + bonus.toLocaleString('ko-KR');
    $('clearScore').textContent = score.toLocaleString('ko-KR');
    $('clearBest').hidden = !isNew;
    $('btnNext').textContent = last ? '처음으로 ▶' : '다음 판 ▶';
    // 다음 판 시작 상태
    const hearts = sess.d === 'easy' ? DIFF.easy.hearts : Math.min(DIFF.hard.hearts, p.hearts + 1);
    sess.next = { score, hearts, power: p.power, bombs: Math.max(p.bombs, 1) };
    sfx('clear');
    show('scrClear');
  } else if (DIFF[sess.d].retry) {
    // 쉬움: 판 시작 점수로 바로 되돌리고 다시
    sess.retries++;
    const cut = Math.min(45, sess.retries * 15);
    $('retryNote').textContent = `보스가 조금 약해졌어요 (-${cut}%)`;
    sfx('over');
    show('scrRetry');
  } else {
    const isNew = commitScore(game.score);
    $('overScore').textContent = game.score.toLocaleString('ko-KR');
    $('overBest').textContent = save.best[sess.p][sess.d].toLocaleString('ko-KR');
    $('overBestLabel').textContent = `${save.names[sess.p]} 최고 기록`;
    $('overNew').hidden = !isNew;
    sfx('over');
    show('scrOver');
  }
}

$('btnNext').onclick = () => {
  sfx('tap');
  if (sess.stage >= STAGES) { goTitle(); return; }
  sess.stage++;
  sess.retries = 0;
  sess.snap = sess.next;
  startStage();
};
$('btnRetry').onclick = () => {
  sfx('tap');
  const s = sess.snap;
  sess.snap = { score: s.score, hearts: DIFF[sess.d].hearts, power: s.power, bombs: Math.max(s.bombs, BOMB_START) };
  startStage();
};
$('btnRetryHome').onclick = () => { commitScore(sess.snap.score); goTitle(); };
$('btnAgain').onclick = () => { sfx('tap'); newSession(sess.p, sess.d); };
$('btnOverHome').onclick = () => goTitle();

// 일시정지
function pause() {
  if (mode !== 'play') return;
  mode = 'pause';
  movePtr = null;
  keys.clear();
  stopMusic();
  suspendAudio();
  show('scrPause');
}
$('btnPause').onclick = (e) => { e.stopPropagation(); pause(); };
$('btnResume').onclick = () => {
  resumeAudio();
  mode = 'play';
  show(null);
  last = performance.now();
  startMusic();
};
$('btnPauseHome').onclick = () => { resumeAudio(); commitScore(sess.snap.score); goTitle(); };
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
window.addEventListener('blur', pause);
window.addEventListener('pagehide', pause);

// 폭탄
function updateBombBtn() {
  if (!game) return;
  $('bombN').textContent = game.player.bombs;
  $('btnBomb').classList.toggle('empty', game.player.bombs <= 0);
}
$('btnBomb').addEventListener('pointerdown', (e) => {
  e.preventDefault(); e.stopPropagation();
  if (mode === 'play' && game) game.useBomb();
});

// ---------- 손가락·마우스·키보드 ----------
let movePtr = null;   // {id, x, y}
cv.addEventListener('pointerdown', (e) => {
  if (mode !== 'play' || movePtr) return;
  movePtr = { id: e.pointerId, x: e.clientX, y: e.clientY };
  try { cv.setPointerCapture(e.pointerId); } catch { /* 무시 */ }
});
cv.addEventListener('pointermove', (e) => {
  if (!movePtr || e.pointerId !== movePtr.id || mode !== 'play' || !game) return;
  const dx = (e.clientX - movePtr.x) / scale, dy = (e.clientY - movePtr.y) / scale;
  movePtr.x = e.clientX; movePtr.y = e.clientY;
  game.move(dx, dy);
});
const endPtr = (e) => { if (movePtr && e.pointerId === movePtr.id) movePtr = null; };
cv.addEventListener('pointerup', endPtr);
cv.addEventListener('pointercancel', endPtr);
cv.addEventListener('lostpointercapture', endPtr);

const keys = new Set();
window.addEventListener('keydown', (e) => {
  if (!$('dlgName').hidden) return;
  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) { keys.add(e.key); e.preventDefault(); }
  if (e.key === ' ' && mode === 'play' && game) { game.useBomb(); e.preventDefault(); }
  if ((e.key === 'Escape' || e.key === 'p') && mode === 'play') pause();
});
window.addEventListener('keyup', (e) => keys.delete(e.key));

// ---------- 루프 ----------
let last = performance.now(), acc = 0;
function frame(now) {
  let dt = (now - last) / 1000;
  last = now;
  if (dt > 0.1) dt = 0.1;
  if (dt < 0) dt = 0;
  if (mode === 'play' && game) {
    acc += dt;
    let n = 0;
    while (acc >= STEP && n < MAX_STEPS) {
      if (keys.size) {
        const sp = 240 * STEP;
        game.move((keys.has('ArrowRight') - keys.has('ArrowLeft')) * sp, (keys.has('ArrowDown') - keys.has('ArrowUp')) * sp);
      }
      game.update(STEP);
      acc -= STEP; n++;
      if (game.result) break;
    }
    if (n === MAX_STEPS) acc = 0;
    updateBombBtn();
    game.draw(ctx, img, now / 1000);
    if (game.result) onResult(game.result);
  } else if (game) {
    game.draw(ctx, img, now / 1000);
  } else {
    drawDemo(now / 1000, dt);
  }
  requestAnimationFrame(frame);
}

function drawDemo(t, dt) {
  if (!demo) demo = { stars: Array.from({ length: 70 }, (_, k) => ({ x: Math.random() * W, y: Math.random() * H, v: [18, 40, 80][k % 3], z: k % 3, tw: Math.random() * 6 })) };
  for (const s of demo.stars) { s.y += s.v * dt; if (s.y > H) { s.y -= H; s.x = Math.random() * W; } }
  drawBackground(ctx, STAGE_INFO[0], demo.stars, t);
}

// ---------- 시작 ----------
readSave();
fit();
loadImages().then(() => { goTitle(); requestAnimationFrame(frame); });

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('sw.js').catch(() => { /* 오프라인 저장 실패해도 게임은 됨 */ });
}

// 시험용 창구 (자동 시험에서만 씀)
window.__srstar = { get game() { return game; }, get mode() { return mode; }, get save() { return save; }, VERSION };
