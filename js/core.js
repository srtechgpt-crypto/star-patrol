// 별빛 순찰대 — 순수 계산 모듈 (화면·브라우저와 무관, node로 시험)

export const W = 360;
export const H = 640;
export const STEP = 1 / 60;          // 고정 계산 단계(초)
export const MAX_STEPS = 5;          // 한 프레임에 계산할 최대 단계
export const STAGES = 5;
export const SAVE_KEY = 'srstar.v1';
export const DEFAULT_NAMES = ['아빠', '엄마', '첫째', '둘째', '막내', '할머니'];
export const NAME_MAX = 8;

export const DIFF = {
  easy: {
    label: '쉬움', hearts: 5, invuln: 2.0, hitR: 3,
    bulletSpeed: 90, bulletMul: 0.4, bossHpMul: 0.6, enemyHpMul: 0.8,
    stageTime: 60, heartItem: true, retry: true, fireGap: 0.12,
  },
  hard: {
    label: '어려움', hearts: 3, invuln: 1.5, hitR: 4,
    bulletSpeed: 170, bulletMul: 1.0, bossHpMul: 1.0, enemyHpMul: 1.0,
    stageTime: 75, heartItem: false, retry: false, fireGap: 0.12,
  },
};

export const SCORE = { boss: 5000, heartBonus: 500, item: 50 };
export const POWER_MAX = 4;
export const BOMB_MAX = 3;
export const BOMB_START = 2;
export const SHIELD_TIME = 10;

/** 판이 오를수록 적 탄 8%씩 빨라짐 (stage: 1~5) */
export function bulletSpeed(diffKey, stage) {
  const d = DIFF[diffKey];
  return d.bulletSpeed * (1 + 0.08 * (clampInt(stage, 1, STAGES) - 1));
}

/** 적 탄 개수: 기본 개수 × 배율, 최소 1 */
export function bulletCount(diffKey, base) {
  return Math.max(1, Math.round(base * DIFF[diffKey].bulletMul));
}

export function circleHit(ax, ay, ar, bx, by, br) {
  const dx = ax - bx, dy = ay - by, r = ar + br;
  return dx * dx + dy * dy <= r * r;
}

export function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
function clampInt(v, lo, hi) { return clamp(Math.round(Number(v) || 0), lo, hi); }

/** 기체를 화면 안에 가둔다 (반폭 m) */
export function clampPlayer(x, y, m = 14) {
  return [clamp(x, m, W - m), clamp(y, 60 + m, H - m)];
}

/** 강화 단계에 따른 총알 갈래: [{dx, angle}] (angle: 위쪽 기준 라디안) */
export function shotPattern(power) {
  switch (clampInt(power, 1, POWER_MAX)) {
    case 1: return [{ dx: 0, a: 0 }];
    case 2: return [{ dx: -6, a: 0 }, { dx: 6, a: 0 }];
    case 3: return [{ dx: 0, a: 0 }, { dx: -6, a: -0.18 }, { dx: 6, a: 0.18 }];
    default: return [{ dx: -5, a: 0 }, { dx: 5, a: 0 }, { dx: -8, a: -0.2 }, { dx: 8, a: 0.2 }, { dx: 0, a: 0 }];
  }
}

/** 판 성공 보너스 */
export function stageBonus(hearts) { return Math.max(0, hearts | 0) * SCORE.heartBonus; }

// ---------- 저장 자료 ----------

export function defaultSave() {
  return {
    ver: 1,
    names: DEFAULT_NAMES.slice(),
    best: DEFAULT_NAMES.map(() => ({ easy: 0, hard: 0 })),
    last: { p: 0, d: 'easy' },
    sound: true,
  };
}

function cleanScore(v) {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? Math.min(Math.floor(n), 99999999) : 0;
}

/** 깨진·옛 자료에서 살릴 수 있는 값만 살린다. 절대 예외를 던지지 않는다. */
export function sanitizeSave(raw) {
  const s = defaultSave();
  let o = raw;
  if (typeof o === 'string') {
    try { o = JSON.parse(o); } catch { return s; }
  }
  if (!o || typeof o !== 'object') return s;
  if (Array.isArray(o.names)) {
    for (let i = 0; i < 6; i++) {
      const n = typeof o.names[i] === 'string' ? o.names[i].trim().slice(0, NAME_MAX) : '';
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
  if (Array.isArray(o.best)) {
    for (let i = 0; i < 6; i++) {
      const b = o.best[i];
      if (b && typeof b === 'object') s.best[i] = { easy: cleanScore(b.easy), hard: cleanScore(b.hard) };
    }
  }
  if (o.last && typeof o.last === 'object') {
    const p = Number(o.last.p);
    if (Number.isInteger(p) && p >= 0 && p < 6) s.last.p = p;
    if (o.last.d === 'easy' || o.last.d === 'hard') s.last.d = o.last.d;
  }
  if (typeof o.sound === 'boolean') s.sound = o.sound;
  return s;
}

/** 최고 점수 갱신(높을 때만). 새 기록이면 true. save를 직접 바꾼다. */
export function recordBest(save, p, d, score) {
  if (!(p >= 0 && p < 6) || (d !== 'easy' && d !== 'hard')) return false;
  const sc = cleanScore(score);
  if (sc > save.best[p][d]) { save.best[p][d] = sc; return true; }
  return false;
}

/** 이름 바꾸기 검사: 고친 이름 또는 오류 문구 */
export function checkName(input, names, idx) {
  const n = String(input ?? '').trim();
  if (!n) return { ok: false, msg: '이름을 적어 주세요' };
  if (n.length > NAME_MAX) return { ok: false, msg: `${NAME_MAX}자까지 쓸 수 있어요` };
  if (names.some((x, i) => i !== idx && x === n)) return { ok: false, msg: '같은 이름이 있어요' };
  return { ok: true, name: n };
}

/** 난이도별 1등: {name, score} 또는 null. 동점이면 앞 칸 */
export function topOf(save, d) {
  let best = null;
  save.best.forEach((b, i) => {
    if (b[d] > 0 && (!best || b[d] > best.score)) best = { name: save.names[i], score: b[d] };
  });
  return best;
}

/**
 * 저장 문자열 읽기. status:
 *  empty(처음) / ok / repaired(일부 고침) / broken(못 읽음) / newer(새 버전 — 저장 금지)
 * backup: 원문을 따로 보관해야 하면 true
 */
export function loadSave(rawStr) {
  if (rawStr == null || rawStr === '') return { save: defaultSave(), status: 'empty', backup: false, readonly: false };
  let o;
  try { o = JSON.parse(rawStr); } catch { return { save: defaultSave(), status: 'broken', backup: true, readonly: false }; }
  if (!o || typeof o !== 'object' || Array.isArray(o)) return { save: defaultSave(), status: 'broken', backup: true, readonly: false };
  if (typeof o.ver === 'number' && o.ver > 1) return { save: sanitizeSave(o), status: 'newer', backup: false, readonly: true };
  const s = sanitizeSave(o);
  const same = JSON.stringify(s) === JSON.stringify({ ver: 1, names: o.names, best: o.best, last: o.last, sound: o.sound });
  return { save: s, status: same ? 'ok' : 'repaired', backup: !same, readonly: false };
}

/** 작은 난수기(시험 재현용) */
export function rng(seed = 1) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}
