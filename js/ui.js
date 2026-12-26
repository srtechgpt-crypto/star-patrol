// 별빛 순찰대 — 화면 전환·입력·저장·게임 루프
import {
  W, H, STEP, MAX_STEPS, STAGES, ZONES, SAVE_KEY, OLD_KEY, DIFF, DIFF_KEYS, UPG, UPG_KEYS, ACH, ENDLESS_OPEN,
  loadSave, checkName, topOf, ranking, totalStars, openOf, upgCost, buyUpgrade, applyResult, applyEndless,
} from './core.js';
import { Game, drawBackground, makePlanets } from './game.js';
import { V3_IMGS } from './v3.js';
import { STAGE_INFO, BOSS, ENEMY } from './stages.js';
import { initAudio, sfx, vibrate, setSound, startMusic, stopMusic, suspendAudio, resumeAudio } from './audio.js';

export const VERSION = '2.2.0';

const $ = (id) => document.getElementById(id);
const stageEl = $('stage');
const cv = $('cv');
const ctx = cv.getContext('2d');
const num = (n) => Number(n).toLocaleString('ko-KR');

// ---------- 그림 ----------
const IMG_NAMES = ['ship0', 'ship1', 'ship2', 'ship3', 'ship4', 'ship5',
  ...new Set(Object.values(ENEMY).map(e => e.img)),
  'i_power', 'i_shield', 'i_bomb', 'i_heart', 'i_coin', 'i_gem',
  ...Array.from({ length: 16 }, (_, k) => 'boss' + (k + 1)),
  ...Array.from({ length: 8 }, (_, k) => 'bg' + k), ...V3_IMGS];
const img = {};
function loadImages() {
  return Promise.all(IMG_NAMES.map(n => new Promise(res => {
    const im = new Image();
    im.onload = () => { if (!n.startsWith('bg') && (!n.startsWith('v3_') || n.startsWith('v3_boss') || n === 'v3_small')) im.white = whiteOf(im); img[n] = im; res(); };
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
// readonly: 이번 실행 동안 저장하지 않음(읽기 실패·새 버전 기록·보관 실패·다른 창에서 바뀜)
let save, readonly = false, saveFailed = false;
let writer = !(navigator.locks && navigator.locks.request);   // 기록을 쓸 수 있는 창인가(한 번에 한 창만). 잠금을 못 쓰는 환경이면 원문 비교로만 막는다
let pendingWrite = false;
let lastRaw = null;     // 우리가 마지막으로 읽거나 쓴 v2 원문. 저장 직전에 지금 원문과 다르면 다른 창이 바꾼 것 → 덮지 않는다
function setReadonly(msg) {
  readonly = true;
  $('roBar').textContent = msg;
  $('roBar').hidden = false;
  stageEl.classList.add('ro');
}
function readSave() {
  let raw = null, old = null;
  try { raw = localStorage.getItem(SAVE_KEY); old = localStorage.getItem(OLD_KEY); } catch {
    // 읽기 실패: 기존 기록을 기본값으로 덮지 않도록 이번 실행은 저장하지 않음
    save = loadSave(null).save;
    setReadonly('기록을 읽지 못했어요 · 이번에는 저장되지 않아요');
    return;
  }
  lastRaw = raw;
  const r = loadSave(raw, old);
  save = r.save;
  if (r.readonly) setReadonly('새 버전 기록이에요 · 이 앱에서는 저장되지 않아요');
  if (r.backup && raw) {
    // 고치기 전 원문을 시각 붙은 키에 보관하고, 다시 읽어 같을 때만 저장 허용
    const key = SAVE_KEY + '.bak.' + Date.now() + '.' + Math.floor(Math.random() * 1e6);
    let kept = false;
    try { localStorage.setItem(key, raw); kept = localStorage.getItem(key) === raw; } catch { kept = false; }
    if (!kept) setReadonly('예전 기록을 보관하지 못했어요 · 이번에는 저장되지 않아요');
  }
  if (r.status === 'migrated') { writeSave(); setTimeout(() => toast('예전 기록을 가져왔어요'), 600); }
}
/** 다른 창이 그사이 기록을 바꿨는가(바꿨으면 읽기 전용으로) */
function staleCheck() {
  let cur;
  try { cur = localStorage.getItem(SAVE_KEY); } catch { return false; }
  if (cur === lastRaw) return false;
  setReadonly('다른 창에서 기록이 바뀌었어요 · 이 창을 닫고 다시 열어 주세요');
  return true;
}
/** 저장. 성공하면 true. readonly면 아무것도 쓰지 않고 false */
function writeSave() {
  if (readonly) return false;
  if (!writer) { pendingWrite = true; return false; }   // 쓰기 잠금을 받는 중(켜고 나서 아주 잠깐) — 받으면 바로 저장
  try {
    if (staleCheck()) return false;
    const raw = JSON.stringify(save);
    localStorage.setItem(SAVE_KEY, raw);
    lastRaw = raw;
    saveFailed = false;
  } catch {
    saveFailed = true;
  }
  $('saveFail').hidden = !saveFailed;
  return !saveFailed;
}
$('btnSaveRetry').onclick = () => { if (writeSave()) toast('저장했어요'); };
window.addEventListener('storage', (e) => {
  // key가 null이면 다른 창이 저장소를 통째로 비운 것
  if (!readonly && (e.key === SAVE_KEY || e.key === null)) staleCheck();
});
// 기록을 쓰는 창은 한 번에 하나: 이 창이 열려 있는 동안 잠금을 쥐고 있는다(두 창이 동시에 확인·저장해 서로 덮는 일을 없앰)
if (!writer) {
  navigator.locks.request('srstar-writer', { ifAvailable: true }, (lock) => {
    if (!lock) { setReadonly('다른 창에서 게임이 열려 있어요 · 이 창에서는 저장되지 않아요'); return undefined; }
    writer = true;
    if (pendingWrite) { pendingWrite = false; writeSave(); }
    return new Promise(() => {});   // 창을 닫을 때까지 놓지 않음
  }).catch(() => { writer = true; });
}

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
const SCREENS = ['scrTitle', 'scrWho', 'scrDiff', 'scrMap', 'scrUp', 'scrRec', 'scrPause', 'scrClear', 'scrFail', 'scrEnd', 'scrEnding'];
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
let sess = null;      // {p, d, stage, endless, retries, rid}
let demo = null;      // 메뉴 배경용
let selStage = 1;     // 지도에서 고른 판
let whoNext = 'diff'; // 이름을 고른 뒤 갈 곳(처음엔 난이도, 지도에서 왔으면 지도)
let recDiff = 'easy';

const shipOf = (p) => p % 6;
const me = () => save.prog[save.last.p];
const zoneTrack = (stage) => STAGE_INFO[stage - 1].music || 'z' + (Math.floor((stage - 1) / 4) + 1);

function setSoundLabels() {
  const s = save.sound ? '🔊 소리 켜짐' : '🔇 소리 꺼짐';
  $('btnSound').textContent = s; $('btnPauseSound').textContent = s;
}
function toggleSound() {
  initAudio();
  save.sound = !save.sound; setSound(save.sound); writeSave(); setSoundLabels();
  if (save.sound) sfx('tap');
}

function renderTitle() {
  const tops = $('tops');
  tops.innerHTML = '';
  let any = false;
  for (const d of DIFF_KEYS) {
    const t = topOf(save, d);
    if (!t) continue;
    any = true;
    const el = document.createElement('div');
    el.innerHTML = `${DIFF[d].label} 1등 · <span></span> <b>★${t.stars}</b> ${num(t.score)}점`;
    el.querySelector('span').textContent = t.name;
    tops.appendChild(el);
  }
  if (!any) tops.innerHTML = '<div class="empty">아직 기록이 없어요. [시작]을 눌러 첫 별을 모아요!</div>';
  setSoundLabels();
  $('ver').textContent = 'v' + VERSION;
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
    const pr = save.prog[i];
    const stars = Math.max(...DIFF_KEYS.map(d => totalStars(pr, d)));
    b.innerHTML = `<img src="img/ship${shipOf(i)}.png" alt=""><span class="nm"></span><span class="bs">★ ${stars} · ${Math.min(STAGES, openOf(pr))}판까지 열림</span>`;
    b.querySelector('.nm').textContent = n;
    b.onclick = () => {
      sfx('tap');
      if (editing) { openNameDlg(i); return; }
      save.last.p = i; writeSave();
      if (whoNext === 'map') goMap(); else goDiff();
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
  startMusic('menu');
  mode = 'title';
  game = null; sess = null;
  editing = false;
  renderTitle();
  show('scrTitle');
}
function goWho(next) { mode = 'menu'; whoNext = next || 'diff'; editing = false; renderWho(); show('scrWho'); }
function goDiff() { mode = 'menu'; $('diffWho').textContent = save.names[save.last.p]; show('scrDiff'); }

$('btnStart').onclick = () => {
  initAudio(); setSound(save.sound); sfx('tap'); startMusic('menu');
  if (save.picked) goMap(); else goWho('diff');   // 두 번째부터는 바로 지도
};
$('btnSound').onclick = toggleSound;
$('btnPauseSound').onclick = toggleSound;
$('btnDiffBack').onclick = () => { sfx('tap'); goWho('diff'); };
document.querySelectorAll('.diff').forEach(b => {
  b.onclick = () => {
    sfx('tap');
    save.last.d = b.dataset.d; save.picked = true; writeSave();
    goMap();
  };
});

// ---------- 지도 ----------
function goMap(keepSel) {
  startMusic('menu');
  mode = 'menu';
  game = null; sess = null;
  const pr = me();
  if (!keepSel) selStage = Math.min(STAGES, openOf(pr));
  renderMap();
  show('scrMap');
}

function renderMap() {
  const p = save.last.p, d = save.last.d, pr = me();
  const open = openOf(pr);
  if (selStage > open) selStage = open;
  $('chipShip').src = `img/ship${shipOf(p)}.png`;
  $('chipName').textContent = save.names[p];
  $('chipDiffTxt').textContent = DIFF[d].label;
  $('mapCoins').textContent = num(pr.coins);
  const zones = $('zones');
  zones.innerHTML = '';
  for (let z = 0; z < 3; z++) {
    const zd = document.createElement('div');
    zd.className = 'zone';
    const zs = pr.st[d].slice(z * 4, z * 4 + 4).reduce((a, c) => a + c.s, 0);
    zd.innerHTML = `<h4>${z + 1}구역 · ${ZONES[z]}<small>★ ${zs}/12</small></h4><div class="nodes"></div>`;
    const nodes = zd.querySelector('.nodes');
    for (let k = 0; k < 4; k++) {
      const n = z * 4 + k + 1;
      const cell = pr.st[d][n - 1];
      const b = document.createElement('button');
      const locked = n > open;
      b.className = 'node' + (locked ? ' lock' : '') + (n === selStage ? ' sel' : '') + (n === open && cell.s === 0 ? ' next' : '');
      b.dataset.n = n;
      b.setAttribute('aria-label', `${n}판 ${STAGE_INFO[n - 1].name}${locked ? ' (잠김)' : ''}`);
      b.innerHTML = `<span class="no">${n}</span><img src="img/${BOSS[n - 1].img}.png" alt="">` +
        `<span class="st">${[1, 2, 3].map(i => i <= cell.s ? '<b>★</b>' : '★').join('')}</span>`;
      b.onclick = () => {
        if (locked) { sfx('no'); toast(`${n - 1}판을 깨면 열려요`); return; }
        sfx('tap'); selStage = n; renderMap();
      };
      nodes.appendChild(b);
    }
    zones.appendChild(zd);
  }
  const cell = pr.st[d][selStage - 1];
  $('mapInfo').innerHTML = `${STAGE_INFO[selStage - 1].name} · 보스 ${BOSS[selStage - 1].name}` + (cell.b ? ` · 최고 <b>${num(cell.b)}</b>` : '');
  $('btnGo').textContent = `${selStage}판 출발 ▶`;
  const endOpen = open >= ENDLESS_OPEN;
  $('btnEndless').classList.toggle('lock', !endOpen);
  $('endlessLabel').textContent = endOpen ? '끝없는 순찰' : '4판 깨면 열려요';
  $('upDot').hidden = !UPG_KEYS.some(k => { const c = upgCost(pr, k); return c != null && pr.coins >= c; });
}
$('btnGo').onclick = () => { sfx('tap'); startStage(selStage); };
$('chipWho').onclick = () => { sfx('tap'); goWho('map'); };
$('chipDiff').onclick = () => { sfx('tap'); goDiff(); };
$('btnMapHome').onclick = () => { sfx('tap'); goTitle(); };
$('btnEndless').onclick = () => {
  if (openOf(me()) < ENDLESS_OPEN) { sfx('no'); toast('4판을 깨면 열려요'); return; }
  sfx('tap'); startEndless();
};

// ---------- 강화 ----------
function renderUp() {
  const pr = me();
  $('upCoins').textContent = num(pr.coins);
  $('upHint').textContent = readonly ? '이번에는 저장이 안 돼서 강화할 수 없어요' : `${save.names[save.last.p]}의 비행기를 별조각으로 튼튼하게 해요`;
  const list = $('upList');
  list.innerHTML = '';
  for (const k of UPG_KEYS) {
    const u = UPG[k], lv = pr.up[k], cost = upgCost(pr, k);
    const row = document.createElement('div');
    row.className = 'uprow';
    const pips = u.cost.map((_, i) => `<i class="${i < lv ? 'on' : ''}"></i>`).join('');
    const cls = cost == null ? 'max' : pr.coins >= cost && !readonly ? '' : 'cant';
    row.innerHTML = `<img src="img/${u.img}.png" alt=""><div class="ut"><span class="un">${u.name}</span><span class="ud">${u.desc}</span><div class="pips">${pips}</div></div>` +
      `<button class="buy ${cls}" data-k="${k}" aria-label="${u.name} 올리기">${cost == null ? '끝!' : `<img src="img/i_coin.png" alt="">${num(cost)}`}</button>`;
    row.querySelector('.buy').onclick = () => buy(k);
    list.appendChild(row);
  }
}
function buy(k) {
  if (readonly) { sfx('no'); toast('이번에는 저장이 안 돼서 강화할 수 없어요'); return; }
  // 앞서 저장에 실패한 채면 먼저 다시 저장해 보고, 그래도 안 되면 더 사지 않는다
  if (saveFailed && !writeSave()) { sfx('no'); toast('저장이 안 돼요 · [다시 저장]을 먼저 눌러 주세요'); return; }
  if (staleCheck()) { sfx('no'); toast('이번에는 저장이 안 돼서 강화할 수 없어요'); renderUp(); return; }
  const before = JSON.stringify(save.prog[save.last.p]);
  const r = buyUpgrade(save, save.last.p, k);
  if (!r.ok) { sfx('no'); toast(r.msg); return; }
  if (!writeSave()) {
    // 저장이 안 되면 산 것을 되돌린다(화면에만 산 것처럼 보이지 않게)
    save.prog[save.last.p] = JSON.parse(before);
    sfx('no'); toast('저장이 안 돼서 강화하지 못했어요'); renderUp(); return;
  }
  sfx('buy'); vibrate(30);
  if (r.ach.length) toast(`업적 「${r.ach[0].name}」 · 별조각 +${r.ach[0].coins}`);
  renderUp();
}
$('btnUp').onclick = () => { sfx('tap'); mode = 'menu'; renderUp(); show('scrUp'); };
$('btnUpBack').onclick = () => { sfx('tap'); goMap(true); };

// ---------- 기록 ----------
function renderRec() {
  document.querySelectorAll('#recTabs button').forEach(b => b.classList.toggle('on', b.dataset.d === recDiff));
  const list = $('rankList');
  list.innerHTML = '';
  ranking(save, recDiff).forEach((r, idx) => {
    const row = document.createElement('div');
    row.className = 'rank' + (r.i === save.last.p ? ' me' : '');
    const leg = recDiff === 'normal' ? 0 : save.legacy[r.i][recDiff];
    const extra = [];
    if (r.endless) extra.push(`끝없는 순찰 ${num(r.endless)}`);
    if (leg) extra.push(`옛 기록 ${num(leg)}`);
    row.innerHTML = `<span class="rk">${r.stars > 0 ? idx + 1 : '-'}</span><img src="img/ship${shipOf(r.i)}.png" alt=""><span class="nm"></span>` +
      `<span class="sr">★${r.stars}</span><span class="sc">${num(r.score)}</span>` + (extra.length ? `<small>${extra.join(' · ')}</small>` : '');
    row.querySelector('.nm').textContent = r.name;
    list.appendChild(row);
  });
  const pr = me();
  $('achWho').textContent = save.names[save.last.p];
  $('achCount').textContent = `${ACH.filter(a => pr.ach[a.id]).length}/${ACH.length}`;
  const al = $('achList');
  al.innerHTML = '';
  for (const a of ACH) {
    const el = document.createElement('div');
    el.className = 'ach' + (pr.ach[a.id] ? ' got' : '');
    el.innerHTML = `<b>${a.name}</b><span>+${a.coins}</span>`;
    el.onclick = () => { sfx('tap'); toast(`${a.name}: ${a.desc}`); };
    al.appendChild(el);
  }
}
document.querySelectorAll('#recTabs button').forEach(b => { b.onclick = () => { sfx('tap'); recDiff = b.dataset.d; renderRec(); }; });
$('btnRec').onclick = () => { sfx('tap'); mode = 'menu'; recDiff = save.last.d; renderRec(); show('scrRec'); };
$('btnRecBack').onclick = () => { sfx('tap'); goMap(true); };

// ---------- 게임 진행 ----------
function newRid() { return Date.now().toString(36) + '-' + Math.floor(Math.random() * 1e9).toString(36); }

function startStage(n) {
  sess = { p: save.last.p, d: save.last.d, stage: n, endless: false, retries: 0 };
  launch();
}
function startEndless() {
  sess = { p: save.last.p, d: save.last.d, stage: 0, endless: true, retries: 0 };
  launch();
}
function launch() {
  const pr = save.prog[sess.p];
  sess.rid = newRid();    // 이 한 판의 결과 번호 — 같은 결과가 두 번 기록되지 않게
  sess.done = false;
  game = new Game({
    diff: sess.d, stage: sess.stage, endless: sess.endless, up: pr.up,
    ship: shipOf(sess.p), retries: sess.retries, tut: !pr.tut && !sess.endless,
    hooks: { sfx, vibrate },
  });
  mode = 'play';
  movePtr = null;
  acc = 0;
  show(null);
  updateBombBtn();
  startMusic(sess.endless ? 'endless' : zoneTrack(sess.stage));
}

function achLine(el, list) {
  el.hidden = !list.length;
  if (list.length) el.textContent = list.map(a => `🏅 ${a.name} +${a.coins}`).join(' · ');
}

/** 판이 끝났을 때(성공·실패·그만하기) 한 번만 기록에 반영 */
function finish(quit) {
  if (!game || !sess || sess.done) return null;
  sess.done = true;
  const sum = game.summary();
  sum.rid = sess.rid;
  const res = sess.endless ? applyEndless(save, sess.p, sess.d, sum) : applyResult(save, sess.p, sess.d, sess.stage, sum);
  if (res && sum.clear) save.prog[sess.p].tut = true;
  writeSave();
  return res ? { sum, res, quit } : null;
}

function onResult() {
  stopMusic();
  mode = 'result';
  movePtr = null;
  const f = finish(false);
  if (!f) { goMap(true); return; }
  const { sum, res } = f;
  if (sess.endless) {
    $('endScore').textContent = num(sum.score);
    $('endTime').textContent = `${Math.floor(sum.time / 60)}분 ${Math.floor(sum.time % 60)}초 · 보스 ${sum.bosses}`;
    $('endBestLabel').textContent = `${save.names[sess.p]} 최고 기록`;
    $('endBest').textContent = num(save.prog[sess.p].endless[sess.d]);
    $('endCoins').textContent = '+' + num(res.coins);
    $('endNew').hidden = !res.newBest;
    achLine($('endAch'), res.ach);
    sfx('over');
    show('scrEnd');
  } else if (sum.clear) {
    $('clearTitle').textContent = `${sess.stage}판 성공!`;
    document.querySelectorAll('#clearStars i').forEach((el, i) => el.classList.toggle('on', i < res.stars));
    $('clearBonus').textContent = '+' + num(sum.bonus);
    $('clearScore').textContent = num(sum.score);
    $('clearCoins').textContent = '+' + num(res.coins);
    $('clearBest').hidden = !res.newBest;
    achLine($('clearAch'), res.ach);
    $('btnNext').textContent = sess.stage >= STAGES ? '엔딩 보기 ▶' : '다음 판 ▶';
    sfx('clear');
    show('scrClear');
  } else {
    if (DIFF[sess.d].retry) {
      sess.retries++;
      const cut = Math.min(45, sess.retries * 15);
      $('failNote').innerHTML = `하트가 다시 가득 차요.<br>보스가 조금 약해졌어요 (-${cut}%)`;
    } else {
      $('failNote').innerHTML = '하트가 다시 가득 차요.<br>강화를 하면 더 쉬워져요!';
    }
    $('failCoins').textContent = '+' + num(res.coins);
    achLine($('failAch'), res.ach);
    sfx('over');
    show('scrFail');
  }
}

$('btnNext').onclick = () => {
  sfx('tap');
  if (sess.stage >= STAGES) { goEnding(); return; }
  startStage(sess.stage + 1);
};
$('btnClearMap').onclick = () => { sfx('tap'); goMap(); };
$('btnRetry').onclick = () => { sfx('tap'); launch(); };   // 쉬움은 sess.retries가 이어져 보스가 약해짐
$('btnFailMap').onclick = () => { sfx('tap'); selStage = sess.stage; goMap(true); };
$('btnEndAgain').onclick = () => { sfx('tap'); startEndless(); };
$('btnEndMap').onclick = () => { sfx('tap'); goMap(); };

function goEnding() {
  mode = 'result';
  $('endingWho').textContent = save.names[save.last.p];
  $('parade').innerHTML = BOSS.map(b => `<img src="img/${b.img}.png" alt="">`).join('');
  startMusic('z1');
  sfx('ending');
  show('scrEnding');
}
$('btnEndingOk').onclick = () => { sfx('tap'); goMap(); };

// 일시정지
function pause() {
  if (mode !== 'play') return;
  mode = 'pause';
  movePtr = null;
  keys.clear();
  stopMusic();
  suspendAudio();
  setSoundLabels();
  show('scrPause');
}
$('btnPause').onclick = (e) => { e.stopPropagation(); pause(); };
$('btnResume').onclick = () => {
  resumeAudio();
  mode = 'play';
  show(null);
  last = performance.now();
  wantTrack = null;
};
$('btnPauseHome').onclick = () => {
  resumeAudio();
  const stage = sess.stage;
  const f = finish(true);      // 그만해도 주운 별조각의 절반(끝없는 순찰은 전부)은 받는다
  if (f && f.res.coins) toast(`별조각 +${num(f.res.coins)}`);
  if (stage) selStage = stage;
  goMap(!!stage);
};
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
let last = performance.now(), acc = 0, wantTrack = null;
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
    // 보스가 나오면 보스 곡으로
    const tr = (game.phase === 'warn' || game.phase === 'boss') ? ((!sess.endless && STAGE_INFO[sess.stage - 1].boss) || 'boss') : sess.endless ? 'endless' : zoneTrack(sess.stage);
    if (tr !== wantTrack && !game.result) { wantTrack = tr; startMusic(tr); }
    if (game.result) { wantTrack = null; onResult(); }
  } else if (game) {
    game.draw(ctx, img, now / 1000);
  } else {
    drawDemo(now / 1000, dt);
  }
  requestAnimationFrame(frame);
}

function drawDemo(t, dt) {
  // 메뉴 배경: 지도에서는 고른 판의 하늘
  const info = (!$('scrMap').hidden || !$('scrUp').hidden || !$('scrRec').hidden) ? STAGE_INFO[selStage - 1] : STAGE_INFO[0];
  if (!demo || demo.info !== info) {
    demo = {
      info,
      stars: (demo && demo.stars) || Array.from({ length: 70 }, (_, k) => ({ x: Math.random() * W, y: Math.random() * H, v: [18, 40, 80][k % 3], z: k % 3, tw: Math.random() * 6 })),
      planets: makePlanets(info, Math.random).map((q, k) => ({ ...q, y: 120 + k * 260 })),
    };
  }
  for (const s of demo.stars) { s.y += s.v * dt; if (s.y > H) { s.y -= H; s.x = Math.random() * W; } }
  for (const q of demo.planets) { q.y += q.v * dt; if (q.y > H + q.size) { q.y = -q.size; q.x = 40 + Math.random() * (W - 80); } }
  drawBackground(ctx, info, demo.stars, t, img, demo.planets);
}

// ---------- 시작 ----------
readSave();
fit();
loadImages().then(() => { goTitle(); requestAnimationFrame(frame); });

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('sw.js').catch(() => { /* 오프라인 저장 실패해도 게임은 됨 */ });
}

// 시험용 창구 (자동 시험에서만 씀)
window.__srstar = {
  get game() { return game; }, get mode() { return mode; }, get save() { return save; }, get sess() { return sess; },
  get readonly() { return readonly; }, VERSION,
};
