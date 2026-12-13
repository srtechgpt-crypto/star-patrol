// 별빛 순찰대 — 5판 구성 (적 종류·등장표·보스)
import { W, DIFF, rng } from './core.js';

// 적 종류: hp, 속도, 점수, 그림, 반지름, 움직임, 쏘기
export const ENEMY = {
  balloon: { hp: 2, speed: 70, score: 100, img: 'e_balloon', r: 12, move: 'straight', fire: null },
  balloon2: { hp: 2, speed: 80, score: 100, img: 'e_balloon2', r: 12, move: 'straight', fire: null },
  drone: { hp: 3, speed: 60, score: 150, img: 'e_drone', r: 12, move: 'wave', fire: { kind: 'aim', n: 1, every: 2.6 } },
  bug: { hp: 2, speed: 150, score: 150, img: 'e_bug', r: 11, move: 'dive', fire: null },
  star: { hp: 4, speed: 55, score: 200, img: 'e_star', r: 12, move: 'stop', fire: { kind: 'aim', n: 3, every: 2.2 } },
  jelly: { hp: 7, speed: 50, score: 300, img: 'e_jelly', r: 13, move: 'stop', fire: { kind: 'ring', n: 10, every: 2.8 } },
  cloud: { hp: 9, speed: 35, score: 300, img: 'e_cloud', r: 14, move: 'straight', fire: { kind: 'fan', n: 5, every: 3.0 } },
};

// 보스: 그림, 크기(반지름), 기본 체력, 단계별 탄 패턴
export const BOSS = [
  { img: 'boss1', name: '문어 비행접시', r: 44, hp: 220, p1: ['fan', 'aim'], p2: ['ring', 'fan', 'aim'] },
  { img: 'boss2', name: '로봇 고양이', r: 44, hp: 300, p1: ['aim', 'rain'], p2: ['spiral', 'aim'] },
  { img: 'boss3', name: '해파리 여왕', r: 46, hp: 380, p1: ['ring', 'fan'], p2: ['spiral', 'ring'] },
  { img: 'boss4', name: '외계 모선', r: 48, hp: 460, p1: ['rain', 'fan', 'aim'], p2: ['spiral', 'ring', 'aim'] },
  { img: 'boss5', name: '무지개 고래', r: 50, hp: 560, p1: ['spiral', 'fan'], p2: ['ring', 'spiral', 'aim', 'rain'] },
];

export const STAGE_INFO = [
  { name: '풍선 별자리', sky: ['#1b1d4a', '#3a2a6b'], neb: '#ff8fc8', kinds: ['balloon', 'balloon2', 'drone'] },
  { name: '로봇 공장 위성', sky: ['#14284a', '#22507a'], neb: '#7fe3ff', kinds: ['drone', 'bug', 'balloon'] },
  { name: '해파리 바다 성운', sky: ['#1a1440', '#4a1f6e'], neb: '#c79bff', kinds: ['jelly', 'balloon2', 'bug'] },
  { name: '외계 구름 띠', sky: ['#132a32', '#1f5a5a'], neb: '#8dffc4', kinds: ['star', 'cloud', 'drone'] },
  { name: '무지개 은하', sky: ['#2a1238', '#5a2050'], neb: '#ffd36e', kinds: ['star', 'jelly', 'cloud', 'bug', 'drone'] },
];

/**
 * 판의 적 등장표: [{t, kind, x, y?, dir?}] (t 오름차순)
 * 같은 판·난이도면 늘 같은 표(재현 가능).
 */
export function buildWaves(stage, diffKey) {
  const info = STAGE_INFO[stage - 1];
  const d = DIFF[diffKey];
  const r = rng(stage * 977 + (diffKey === 'hard' ? 31 : 7));
  const out = [];
  const gap = diffKey === 'hard' ? (stage >= 4 ? 2.1 : 1.9) : 2.6;   // 무리 사이 간격(초)
  let t = 1.5;
  let i = 0;
  while (t < d.stageTime - 3) {
    const kind = info.kinds[i % info.kinds.length];
    const shape = Math.floor(r() * 3);
    pushFormation(out, t, kind, shape, r, diffKey, stage);
    t += gap * (0.85 + r() * 0.3);
    i++;
  }
  out.sort((a, b) => a.t - b.t);
  return out;
}

function pushFormation(out, t, kind, shape, r, diffKey, stage) {
  const many = diffKey === 'hard' ? 1 : 0;
  if (kind === 'balloon' || kind === 'balloon2') {
    const n = 4 + many + (stage > 2 ? 1 : 0);
    if (shape === 0) { // 가로 한 줄
      for (let k = 0; k < n; k++) out.push({ t, kind, x: (W / (n + 1)) * (k + 1) });
    } else if (shape === 1) { // 비스듬한 줄
      const left = r() < 0.5;
      for (let k = 0; k < n; k++) out.push({ t: t + k * 0.25, kind, x: left ? 40 + k * 45 : W - 40 - k * 45 });
    } else { // V자
      for (let k = 0; k < n; k++) {
        const off = (k - (n - 1) / 2);
        out.push({ t: t + Math.abs(off) * 0.3, kind, x: W / 2 + off * 50 });
      }
    }
  } else if (kind === 'drone') {
    const n = 3 + many;
    const x0 = 60 + r() * (W - 120);
    for (let k = 0; k < n; k++) out.push({ t: t + k * 0.45, kind, x: x0 });
  } else if (kind === 'bug') {
    const n = 3 + many;
    const left = r() < 0.5;
    for (let k = 0; k < n; k++) out.push({ t: t + k * 0.35, kind, x: left ? 30 : W - 30, dir: left ? 1 : -1 });
  } else if (kind === 'star') {
    const n = 2 + (shape === 2 ? 1 : 0);
    for (let k = 0; k < n; k++) out.push({ t: t + k * 0.2, kind, x: (W / (n + 1)) * (k + 1), y: 110 + r() * 60 });
  } else if (kind === 'jelly') {
    out.push({ t, kind, x: 80 + r() * (W - 160), y: 120 + r() * 70 });
    if (many) out.push({ t: t + 0.8, kind: 'balloon2', x: 60 + r() * (W - 120) });
  } else if (kind === 'cloud') {
    out.push({ t, kind, x: 70 + r() * (W - 140) });
  }
}
