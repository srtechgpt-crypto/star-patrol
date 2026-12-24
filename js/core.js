// 별빛 순찰대 — 순수 계산 모듈 (화면·브라우저와 무관, node로 시험)

export const W = 360;
export const H = 640;
export const STEP = 1 / 60;          // 고정 계산 단계(초)
export const MAX_STEPS = 5;          // 한 프레임에 계산할 최대 단계
export const STAGES = 12;
export const ZONES = ['반짝 은하', '모험 은하', '깊은 우주'];
export const SAVE_KEY = 'srstar.v2';  // v2는 새 키에 저장 — 옛 앱(v1)이 어떤 경우에도 새 기록을 덮지 못하게(⑤ 검토 #1)
export const OLD_KEY = 'srstar.v1';   // v1 기록: 읽기만 하고 절대 고치지 않는다(그 자체가 보관본)
export const SAVE_VER = 2;
export const DEFAULT_NAMES = ['아빠', '엄마', '첫째', '둘째', '막내', '할머니'];
export const NAME_MAX = 8;
export const DIFF_KEYS = ['easy', 'normal', 'hard'];
export const ENDLESS_OPEN = 5;       // 열린 판이 이 값 이상이면(=4판 성공) 끝없는 순찰 열림

export const DIFF = {
  easy: {
    label: '쉬움', hearts: 5, invuln: 2.0, hitR: 3,
    bulletSpeed: 90, bulletMul: 0.4, bossHpMul: 0.6, enemyHpMul: 0.8,
    stageTime: 60, heartItem: true, retry: true, fireGap: 0.12, coinMul: 1, gap: 2.6,
  },
  normal: {
    label: '보통', hearts: 4, invuln: 1.7, hitR: 3.5,
    bulletSpeed: 130, bulletMul: 0.7, bossHpMul: 0.8, enemyHpMul: 0.9,
    stageTime: 65, heartItem: true, retry: false, fireGap: 0.12, coinMul: 1.5, gap: 2.2,
  },
  hard: {
    label: '어려움', hearts: 3, invuln: 1.5, hitR: 4,
    bulletSpeed: 170, bulletMul: 0.9, bossHpMul: 1.0, enemyHpMul: 1.0,
    stageTime: 75, heartItem: false, retry: false, fireGap: 0.12, coinMul: 2, gap: 1.9,
  },
};

export const SCORE = { boss: 5000, heartBonus: 500, item: 50 };
export const POWER_MAX = 5;
export const BOMB_MAX = 5;
export const BOMB_START = 2;
export const SHIELD_TIME = 10;
export const COIN_MAX = 999999;
export const RID_KEEP = 8;
export const COIN = { dropRate: 0.35, boss: 15, gem: 5, clear: 20, perStar: 10, firstStar: 15 };

/** 강화 6종: 이름, 설명, 단계별 값(별조각) */
export const UPG = {
  pow: { name: '총알 힘', desc: '적이 더 빨리 터져요', img: 'u_pow', cost: [50, 120, 250, 450, 700] },
  rate: { name: '빠른 발사', desc: '총알이 더 자주 나가요', img: 'u_rate', cost: [50, 120, 250, 450, 700] },
  heart: { name: '튼튼한 기체', desc: '하트가 1개 늘어요', img: 'i_heart', cost: [200, 600] },
  bomb: { name: '폭탄 주머니', desc: '폭탄을 1개 더 들고 출발', img: 'i_bomb', cost: [150, 400] },
  magnet: { name: '자석', desc: '멀리 있는 것도 끌어와요', img: 'i_magnet', cost: [80, 200, 400] },
  start: { name: '시작 강화', desc: '센 총알로 출발해요', img: 'u_start', cost: [300, 800] },
};
export const UPG_KEYS = Object.keys(UPG);

/** 업적: 달성하면 별조각 */
export const ACH = [
  { id: 'first', name: '첫 출발', desc: '아무 판이나 한 번 성공', coins: 30 },
  { id: 'zone1', name: '반짝 은하 지킴이', desc: '4판까지 성공', coins: 50 },
  { id: 'zone2', name: '모험 은하 지킴이', desc: '8판까지 성공', coins: 80 },
  { id: 'zone3', name: '우주의 영웅', desc: '12판 모두 성공', coins: 150 },
  { id: 'star12', name: '별 모으기', desc: '별 12개', coins: 40 },
  { id: 'star24', name: '별 부자', desc: '별 24개', coins: 80 },
  { id: 'star36', name: '별빛 대장', desc: '별 36개 모두', coins: 150 },
  { id: 'nohit', name: '요리조리', desc: '한 번도 안 맞고 성공', coins: 40 },
  { id: 'nobomb', name: '폭탄은 아껴야지', desc: '폭탄 없이 보스 이기기', coins: 40 },
  { id: 'kill500', name: '순찰 대원', desc: '적 500마리 돌려보내기', coins: 50 },
  { id: 'kill2000', name: '순찰 대장', desc: '적 2,000마리 돌려보내기', coins: 100 },
  { id: 'hard1', name: '용감한 도전', desc: '어려움으로 한 판 성공', coins: 60 },
  { id: 'endless3', name: '끝없는 순찰', desc: '끝없는 순찰에서 3분 버티기', coins: 60 },
  { id: 'maxup', name: '기술자', desc: '강화 한 가지를 끝까지', coins: 50 },
];

/** 판이 오를수록 적 탄 5%씩 빨라짐 (stage: 1~12), mul = 끝없는 순찰 추가 배수 */
export function bulletSpeed(diffKey, stage, mul = 1) {
  const d = DIFF[diffKey];
  return d.bulletSpeed * (1 + 0.05 * (clampInt(stage, 1, STAGES) - 1)) * mul;
}

/** 판이 오를수록 적 체력 6%씩 */
export function stageHpMul(stage) { return 1 + 0.06 * (clampInt(stage, 1, STAGES) - 1); }

/** 적 탄 개수: 기본 개수 × 배율, 최소 1 */
export function bulletCount(diffKey, base) {
  return Math.max(1, Math.round(base * DIFF[diffKey].bulletMul));
}

export function circleHit(ax, ay, ar, bx, by, br) {
  const dx = ax - bx, dy = ay - by, r = ar + br;
  return dx * dx + dy * dy <= r * r;
}

export function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
/** 숫자·숫자 글자만 숫자로(객체·배열은 Number()가 예외를 던질 수 있어 받지 않는다) */
function toNum(v) { return typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN; }
function clampInt(v, lo, hi) {
  const n = Math.round(toNum(v));
  return Number.isFinite(n) ? clamp(n, lo, hi) : lo;
}

/** 기체를 화면 안에 가둔다 (반폭 m) */
export function clampPlayer(x, y, m = 14) {
  return [clamp(x, m, W - m), clamp(y, 60 + m, H - m)];
}

/** 강화 단계에 따른 총알 갈래: [{dx, a}] (a: 위쪽 기준 라디안) */
export function shotPattern(power) {
  switch (clampInt(power, 1, POWER_MAX)) {
    case 1: return [{ dx: 0, a: 0 }];
    case 2: return [{ dx: -6, a: 0 }, { dx: 6, a: 0 }];
    case 3: return [{ dx: 0, a: 0 }, { dx: -6, a: -0.18 }, { dx: 6, a: 0.18 }];
    case 4: return [{ dx: -5, a: 0 }, { dx: 5, a: 0 }, { dx: -8, a: -0.2 }, { dx: 8, a: 0.2 }, { dx: 0, a: 0 }];
    default: return [{ dx: -5, a: 0 }, { dx: 5, a: 0 }, { dx: 0, a: 0 }, { dx: -9, a: -0.16 }, { dx: 9, a: 0.16 }, { dx: -12, a: -0.34 }, { dx: 12, a: 0.34 }];
  }
}

/** 판 성공 보너스 */
export function stageBonus(hearts) { return Math.max(0, hearts | 0) * SCORE.heartBonus; }

/** 별: 성공 1 / 맞은 횟수 2번 이하 2 / 0번 3. 「한 번 더」를 썼으면 1 */
export function starsFor(hits, retries) {
  if (retries > 0) return 1;
  if (hits <= 0) return 3;
  return hits <= 2 ? 2 : 1;
}

/** 강화가 한 판에 주는 값 */
export function upgradeStats(up, diffKey) {
  const d = DIFF[diffKey];
  const u = cleanUp(up);
  return {
    hearts: d.hearts + u.heart,
    power: Math.min(POWER_MAX, 1 + u.start),
    bombs: Math.min(BOMB_MAX, BOMB_START + u.bomb),
    dmg: 1 + 0.15 * u.pow,
    fireGap: d.fireGap * (1 - 0.06 * u.rate),
    magnet: 70 + 25 * u.magnet,
  };
}

// ---------- 저장 자료 ----------

function blankStages() { return Array.from({ length: STAGES }, () => ({ s: 0, b: 0 })); }

export function defaultProg() {
  return {
    coins: 0,
    up: { pow: 0, rate: 0, heart: 0, bomb: 0, magnet: 0, start: 0 },
    st: { easy: blankStages(), normal: blankStages(), hard: blankStages() },
    open: 1,
    endless: { easy: 0, normal: 0, hard: 0 },
    ach: {},
    stat: { kills: 0, bosses: 0, plays: 0 },
    tut: false,
  };
}

export function defaultSave() {
  return {
    ver: SAVE_VER,
    names: DEFAULT_NAMES.slice(),
    last: { p: 0, d: 'easy' },
    sound: true,
    rids: [],                      // 최근에 기록에 반영한 판 결과 번호 8개(같은 결과를 두 번 반영하지 않게)
    picked: false,                 // 이름·난이도를 한 번이라도 골랐는가(두 번째부터 [시작] → 바로 지도)
    legacy: DEFAULT_NAMES.map(() => ({ easy: 0, hard: 0 })),   // v1(5판 이어 달리기) 최고점 — 지우지 않고 보여 주기만
    prog: DEFAULT_NAMES.map(() => defaultProg()),
  };
}

function cleanScore(v) {
  const n = toNum(v);
  return Number.isFinite(n) && n > 0 ? Math.min(Math.floor(n), 99999999) : 0;
}

function cleanUp(up) {
  const u = {};
  for (const k of UPG_KEYS) u[k] = clampInt(up && up[k], 0, UPG[k].cost.length);
  return u;
}

function cleanNames(src, s) {
  if (!Array.isArray(src)) return;
  for (let i = 0; i < 6; i++) {
    const n = typeof src[i] === 'string' ? src[i].trim().slice(0, NAME_MAX) : '';
    if (n && !s.names.slice(0, i).includes(n)) s.names[i] = n;
  }
  // 겹치는 칸은 겹치지 않는 이름이 나올 때까지 기본이름+번호
  const used = new Set();
  for (let i = 0; i < 6; i++) {
    let n = s.names[i], k = 2;
    while (used.has(n)) n = (DEFAULT_NAMES[i] + k++).slice(0, NAME_MAX);
    s.names[i] = n; used.add(n);
  }
}

function cleanLast(src, s) {
  if (!src || typeof src !== 'object') return;
  const p = toNum(src.p);
  if (Number.isInteger(p) && p >= 0 && p < 6) s.last.p = p;
  if (DIFF_KEYS.includes(src.d)) s.last.d = src.d;
}

/** 열린 판 = 1 + (1판부터 끊기지 않고 깬 판 수). 저장값을 믿지 않고 늘 다시 센다. */
export function openOf(prog) {
  let n = 0;
  while (n < STAGES && DIFF_KEYS.some(d => prog.st[d][n].s > 0)) n++;
  return Math.min(STAGES, n + 1);
}

function cleanProg(o) {
  const g = defaultProg();
  if (!o || typeof o !== 'object') return g;
  g.coins = clampInt(o.coins, 0, COIN_MAX);
  g.up = cleanUp(o.up);
  for (const d of DIFF_KEYS) {
    const arr = o.st && Array.isArray(o.st[d]) ? o.st[d] : [];
    for (let i = 0; i < STAGES; i++) {
      const c = arr[i];
      if (c && typeof c === 'object') {
        const s = clampInt(c.s, 0, 3), b = cleanScore(c.b);
        g.st[d][i] = { s, b: s > 0 ? b : 0 };   // 별이 없으면(못 깼으면) 점수도 없음
      }
    }
    g.endless[d] = cleanScore(o.endless && o.endless[d]);
  }
  g.open = openOf(g);
  if (o.ach && typeof o.ach === 'object') for (const a of ACH) if (o.ach[a.id] === true) g.ach[a.id] = true;
  if (o.stat && typeof o.stat === 'object') {
    g.stat.kills = cleanScore(o.stat.kills);
    g.stat.bosses = cleanScore(o.stat.bosses);
    g.stat.plays = cleanScore(o.stat.plays);
  }
  g.tut = o.tut === true;
  return g;
}

/** v2 자료에서 살릴 수 있는 값만 살린다. 절대 예외를 던지지 않는다. */
export function sanitizeSave(raw) {
  const s = defaultSave();
  let o = raw;
  if (typeof o === 'string') {
    try { o = JSON.parse(o); } catch { return s; }
  }
  if (!o || typeof o !== 'object') return s;
  cleanNames(o.names, s);
  cleanLast(o.last, s);
  if (typeof o.sound === 'boolean') s.sound = o.sound;
  if (Array.isArray(o.rids)) s.rids = o.rids.filter(x => typeof x === 'string').map(x => x.slice(0, 40)).slice(-RID_KEEP);
  s.picked = o.picked === true;
  if (Array.isArray(o.legacy)) {
    for (let i = 0; i < 6; i++) {
      const b = o.legacy[i];
      if (b && typeof b === 'object') s.legacy[i] = { easy: cleanScore(b.easy), hard: cleanScore(b.hard) };
    }
  }
  if (Array.isArray(o.prog)) for (let i = 0; i < 6; i++) s.prog[i] = cleanProg(o.prog[i]);
  return s;
}

/** v1 자료(이름·5판 최고점·마지막 사람·소리)를 v2로. 옛 최고점은 legacy에 그대로. */
export function migrateV1(o) {
  const s = defaultSave();
  if (!o || typeof o !== 'object') return s;
  cleanNames(o.names, s);
  cleanLast(o.last, s);
  if (typeof o.sound === 'boolean') s.sound = o.sound;
  if (Array.isArray(o.best)) {
    for (let i = 0; i < 6; i++) {
      const b = o.best[i];
      if (b && typeof b === 'object') s.legacy[i] = { easy: cleanScore(b.easy), hard: cleanScore(b.hard) };
    }
  }
  return s;
}

/**
 * 저장 읽기. rawStr = v2 키의 원문, oldStr = v1 키의 원문(있으면).
 * status: empty(처음) / ok / repaired(일부 고침) / migrated(v1에서 가져옴) / broken(못 읽음) / newer(새 버전 — 저장 금지)
 * backup: v2 원문을 따로 보관해야 하면 true (보관에 성공해야 저장 허용). v1 원문은 건드리지 않으므로 보관이 필요 없다.
 */
export function loadSave(rawStr, oldStr = null) {
  if (rawStr == null || rawStr === '') {
    if (oldStr == null || oldStr === '') return { save: defaultSave(), status: 'empty', backup: false, readonly: false };
    let old;
    try { old = JSON.parse(oldStr); } catch { old = null; }
    if (!old || typeof old !== 'object' || Array.isArray(old)) return { save: defaultSave(), status: 'empty', backup: false, readonly: false };
    try { return { save: migrateV1(old), status: 'migrated', backup: false, readonly: false }; }
    catch { return { save: defaultSave(), status: 'empty', backup: false, readonly: false }; }
  }
  let o;
  try { o = JSON.parse(rawStr); } catch { return { save: defaultSave(), status: 'broken', backup: true, readonly: false }; }
  if (!o || typeof o !== 'object' || Array.isArray(o)) return { save: defaultSave(), status: 'broken', backup: true, readonly: false };
  let s;
  try { s = sanitizeSave(o); } catch { return { save: defaultSave(), status: 'broken', backup: true, readonly: false }; }
  // 버전이 2가 아니면(더 새 버전, 글자로 적힌 버전 등) 모르는 자료 — 읽기만 하고 절대 덮지 않는다. 버전이 아예 없으면 고쳐 쓴다(원문 보관 뒤).
  if (o.ver !== undefined && o.ver !== SAVE_VER) return { save: s, status: 'newer', backup: false, readonly: true };
  const same = JSON.stringify(s) === JSON.stringify(o);
  return { save: s, status: same ? 'ok' : 'repaired', backup: !same, readonly: false };
}

/** 이름 바꾸기 검사: 고친 이름 또는 오류 문구 */
export function checkName(input, names, idx) {
  const n = String(input ?? '').trim();
  if (!n) return { ok: false, msg: '이름을 적어 주세요' };
  if (n.length > NAME_MAX) return { ok: false, msg: `${NAME_MAX}자까지 쓸 수 있어요` };
  if (names.some((x, i) => i !== idx && x === n)) return { ok: false, msg: '같은 이름이 있어요' };
  return { ok: true, name: n };
}

// ---------- 기록 계산 ----------

export function totalStars(prog, d) { return prog.st[d].reduce((a, c) => a + c.s, 0); }
export function totalScore(prog, d) { return prog.st[d].reduce((a, c) => a + c.b, 0); }
/** 판마다 가장 좋은 별(난이도 통틀어)의 합, 최대 36 */
export function bestStars(prog) {
  let n = 0;
  for (let i = 0; i < STAGES; i++) n += Math.max(...DIFF_KEYS.map(d => prog.st[d][i].s));
  return n;
}
export function clearedCount(prog) { return openOf(prog) - 1 + (DIFF_KEYS.some(d => prog.st[d][STAGES - 1].s > 0) ? 1 : 0); }

/** 가족 순위(난이도별): 별 많은 순 → 점수 높은 순 → 앞 칸. 한 판도 안 한 사람은 뒤에 */
export function ranking(save, d) {
  return save.names.map((name, i) => ({
    i, name, stars: totalStars(save.prog[i], d), score: totalScore(save.prog[i], d), endless: save.prog[i].endless[d],
  })).sort((a, b) => b.stars - a.stars || b.score - a.score || a.i - b.i);
}

/** 난이도별 1등: {name, stars, score} 또는 null */
export function topOf(save, d) {
  const r = ranking(save, d)[0];
  return r && r.stars > 0 ? r : null;
}

/** 결과 번호를 적어 둔다. 이미 반영한 번호면 false(최근 8개까지 기억) */
function markRid(save, rid) {
  if (!rid) return true;
  const id = String(rid).slice(0, 40);
  if (save.rids.includes(id)) return false;
  save.rids.push(id);
  if (save.rids.length > RID_KEEP) save.rids.splice(0, save.rids.length - RID_KEEP);
  return true;
}

function addCoins(prog, n) {
  prog.coins = clampInt(prog.coins + Math.max(0, Math.ceil(n)), 0, COIN_MAX);
}

/** 새로 달성한 업적을 표시하고 별조각을 준다. 돌려주는 값: 새 업적 목록 */
export function grantAch(prog, ctx = {}) {
  const got = [];
  const cleared = clearedCount(prog), stars = bestStars(prog);
  const test = {
    first: cleared >= 1,
    zone1: cleared >= 4, zone2: cleared >= 8, zone3: cleared >= 12,
    star12: stars >= 12, star24: stars >= 24, star36: stars >= 36,
    nohit: !!ctx.clear && ctx.hits === 0 && !ctx.retries,
    nobomb: !!ctx.clear && ctx.bombsUsed === 0,
    kill500: prog.stat.kills >= 500, kill2000: prog.stat.kills >= 2000,
    hard1: !!ctx.clear && ctx.diff === 'hard',
    endless3: !!ctx.endless && ctx.time >= 180,
    maxup: UPG_KEYS.some(k => prog.up[k] >= UPG[k].cost.length),
  };
  for (const a of ACH) {
    if (!prog.ach[a.id] && test[a.id]) { prog.ach[a.id] = true; addCoins(prog, a.coins); got.push(a); }
  }
  return got;
}

/**
 * 한 판 결과를 기록에 반영. r.rid(결과 번호)가 이미 반영한 것과 같으면 아무것도 하지 않고 null.
 * r: {clear, score, hits, retries, picked(주운 별조각), kills, boss(이겼는가), bombsUsed}
 * 돌려줌: {stars, prevStars, coins(이번에 받은 별조각, 업적 제외), newBest, opened(새로 열린 판 또는 0), ach:[…]}
 */
export function applyResult(save, p, d, stage, r) {
  if (!markRid(save, r.rid)) return null;
  const prog = save.prog[p];
  const cell = prog.st[d][stage - 1];
  const out = { stars: 0, prevStars: cell.s, coins: 0, newBest: false, opened: 0, ach: [] };
  const mul = DIFF[d].coinMul;
  const picked = cleanScore(r.picked);
  prog.stat.plays++;
  prog.stat.kills = cleanScore(prog.stat.kills + cleanScore(r.kills));
  if (r.boss) prog.stat.bosses++;
  const before = openOf(prog);
  if (r.clear) {
    out.stars = starsFor(r.hits, r.retries);
    const firsts = Math.max(0, out.stars - cell.s);
    out.coins = Math.ceil((picked + COIN.clear + out.stars * COIN.perStar + firsts * COIN.firstStar) * mul);
    const sc = cleanScore(r.score);
    if (sc > cell.b) { cell.b = sc; out.newBest = true; }
    if (out.stars > cell.s) cell.s = out.stars;
    prog.open = openOf(prog);
    if (prog.open > before) out.opened = prog.open;
  } else {
    out.coins = Math.ceil(Math.ceil(picked / 2) * mul);   // 실패해도 주운 것의 절반
  }
  addCoins(prog, out.coins);
  out.ach = grantAch(prog, { clear: r.clear, hits: r.hits, retries: r.retries, bombsUsed: r.bombsUsed, diff: d });
  return out;
}

/** 끝없는 순찰 결과. r: {score, time, picked, kills, bosses} */
export function applyEndless(save, p, d, r) {
  if (!markRid(save, r.rid)) return null;
  const prog = save.prog[p];
  const out = { coins: 0, newBest: false, ach: [] };
  prog.stat.plays++;
  prog.stat.kills = cleanScore(prog.stat.kills + cleanScore(r.kills));
  prog.stat.bosses = cleanScore(prog.stat.bosses + cleanScore(r.bosses));
  out.coins = Math.ceil(cleanScore(r.picked) * DIFF[d].coinMul);
  addCoins(prog, out.coins);
  const sc = cleanScore(r.score);
  if (sc > prog.endless[d]) { prog.endless[d] = sc; out.newBest = true; }
  out.ach = grantAch(prog, { endless: true, time: r.time });
  return out;
}

/** 다음 단계 값(별조각). 끝까지 올렸으면 null */
export function upgCost(prog, key) {
  const u = UPG[key];
  if (!u) return null;
  const lv = prog.up[key] | 0;
  return lv < u.cost.length ? u.cost[lv] : null;
}

/** 강화 사기: 별조각 차감과 단계 올림을 함께. 모자라면 아무것도 바꾸지 않음 */
export function buyUpgrade(save, p, key) {
  const prog = save.prog[p];
  const cost = upgCost(prog, key);
  if (cost == null) return { ok: false, msg: '끝까지 올렸어요' };
  if (prog.coins < cost) return { ok: false, msg: `별조각이 ${cost - prog.coins}개 모자라요` };
  prog.coins -= cost;
  prog.up[key]++;
  const ach = grantAch(prog, {});
  return { ok: true, ach };
}

/** 작은 난수기(시험 재현용) */
export function rng(seed = 1) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}
