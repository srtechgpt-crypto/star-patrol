// 별빛 순찰대 — 12판 구성 (적 종류·등장표·보스) + 끝없는 순찰
import { W, DIFF, rng } from './core.js';

// 적 종류: hp, 속도, 점수, 그림, 반지름, 움직임, 쏘기, 무리 모양(form)
//  move: straight 곧장 / wave 흔들 / dive 비스듬 / stop 멈춰서 쏨 / zig 지그재그 / side 옆으로 지나감 / chase 따라옴 / swoop 휘어 내려옴
//  form: line 가로 줄 / file 한 줄로 차례차례 / flank 옆에서 차례차례 / pair 둘·셋 / solo 하나
//  split: 터지면 나오는 적, boom: 터지면 둥근 탄 개수, fade: 가끔 투명(안 맞음), gem: 터지면 보석
export const ENEMY = {
  balloon: { hp: 2, speed: 70, score: 100, img: 'e_balloon', r: 12, move: 'straight', fire: null, form: 'line' },
  balloon2: { hp: 2, speed: 80, score: 100, img: 'e_balloon2', r: 12, move: 'straight', fire: null, form: 'line' },
  drone: { hp: 3, speed: 60, score: 150, img: 'e_drone', r: 12, move: 'wave', fire: { kind: 'aim', n: 1, every: 2.6 }, form: 'file' },
  bug: { hp: 2, speed: 150, score: 150, img: 'e_bug', r: 11, move: 'dive', fire: null, form: 'flank' },
  star: { hp: 4, speed: 55, score: 200, img: 'e_star', r: 12, move: 'stop', fire: { kind: 'aim', n: 3, every: 2.2 }, form: 'pair' },
  jelly: { hp: 7, speed: 50, score: 300, img: 'e_jelly', r: 13, move: 'stop', fire: { kind: 'ring', n: 10, every: 2.8 }, form: 'solo' },
  cloud: { hp: 9, speed: 35, score: 300, img: 'e_cloud', r: 14, move: 'straight', fire: { kind: 'fan', n: 5, every: 3.0 }, form: 'solo' },
  // ---- v2.0 새 적 ----
  ufo: { hp: 3, speed: 65, score: 150, img: 'e_ufo', r: 12, move: 'zig', fire: { kind: 'aim', n: 1, every: 2.4 }, form: 'file' },
  crab: { hp: 4, speed: 85, score: 200, img: 'e_crab', r: 12, move: 'side', fire: { kind: 'down', n: 1, every: 1.3 }, form: 'flank' },
  slime: { hp: 5, speed: 45, score: 200, img: 'e_slime', r: 13, move: 'straight', fire: null, form: 'pair', split: 'mini' },
  mini: { hp: 1, speed: 105, score: 50, img: 'e_mini', r: 9, move: 'wave', fire: null, form: 'line', size: 24 },
  mine: { hp: 3, speed: 42, score: 150, img: 'e_mine', r: 12, move: 'straight', fire: null, form: 'pair', boom: 8 },
  bat: { hp: 2, speed: 165, score: 150, img: 'e_bat', r: 11, move: 'swoop', fire: null, form: 'flank' },
  eye: { hp: 6, speed: 55, score: 250, img: 'e_eye', r: 12, move: 'stop', fire: { kind: 'aim', n: 3, every: 2.4 }, form: 'pair' },
  ghost: { hp: 4, speed: 58, score: 250, img: 'e_ghost', r: 12, move: 'wave', fire: { kind: 'aim', n: 1, every: 3.0 }, form: 'file', fade: true },
  bee: { hp: 3, speed: 115, score: 150, img: 'e_bee', r: 11, move: 'chase', fire: null, form: 'file' },
  rock: { hp: 10, speed: 30, score: 300, img: 'e_rock', r: 16, move: 'straight', fire: null, form: 'solo', gem: true, size: 42 },
  robot: { hp: 8, speed: 50, score: 300, img: 'e_robot', r: 13, move: 'stop', fire: { kind: 'fan', n: 5, every: 2.6 }, form: 'solo' },
  starfish: { hp: 6, speed: 45, score: 300, img: 'e_starfish', r: 12, move: 'straight', fire: { kind: 'ring', n: 8, every: 3.0 }, form: 'pair', spin: true },
  beetle: { hp: 9, speed: 40, score: 350, img: 'e_beetle', r: 14, move: 'straight', fire: { kind: 'fan', n: 3, every: 2.8 }, form: 'solo' },
  lady: { hp: 2, speed: 185, score: 120, img: 'e_lady', r: 11, move: 'straight', fire: null, form: 'line' },
  orb: { hp: 7, speed: 50, score: 350, img: 'e_orb', r: 13, move: 'stop', fire: { kind: 'ring', n: 12, every: 3.0 }, form: 'solo' },
  spider: { hp: 9, speed: 50, score: 400, img: 'e_spider', r: 13, move: 'stop', fire: { kind: 'aim', n: 5, every: 2.4 }, form: 'solo' },
};

// 보스: 그림, 크기(반지름), 기본 체력, 단계별 탄 패턴(p3는 마지막 보스만)
//  패턴: fan 부채 / aim 조준 3연발 / ring 둥글게 / spiral 소용돌이 / rain 비 / laser 빛기둥 / wall 탄 벽(틈 하나) / minion 졸개 / homing 따라오는 탄
export const BOSS = [
  { img: 'boss1', name: '문어 비행접시', r: 44, hp: 220, p1: ['fan', 'aim'], p2: ['ring', 'fan', 'aim'] },
  { img: 'boss2', name: '로봇 고양이', r: 44, hp: 300, p1: ['aim', 'rain'], p2: ['spiral', 'aim'] },
  { img: 'boss3', name: '해파리 여왕', r: 46, hp: 380, p1: ['ring', 'fan'], p2: ['spiral', 'ring'] },
  { img: 'boss4', name: '외눈 모선', r: 48, hp: 450, p1: ['rain', 'fan', 'aim'], p2: ['laser', 'ring', 'aim'] },
  { img: 'boss6', name: '꽃게 로봇', r: 46, hp: 520, p1: ['wall', 'aim'], p2: ['wall', 'fan', 'minion'], minion: 'crab' },
  { img: 'boss7', name: '아기 용', r: 46, hp: 590, p1: ['fan', 'homing'], p2: ['spiral', 'homing', 'fan'] },
  { img: 'boss8', name: '토마토 대장', r: 46, hp: 660, p1: ['minion', 'ring'], p2: ['rain', 'minion', 'spiral'], minion: 'slime' },
  { img: 'boss5', name: '무지개 고래', r: 50, hp: 740, p1: ['spiral', 'fan'], p2: ['ring', 'spiral', 'laser', 'rain'] },
  { img: 'boss9', name: '톱니 거미', r: 46, hp: 820, p1: ['laser', 'aim', 'wall'], p2: ['laser', 'spiral', 'minion'], minion: 'drone' },
  { img: 'boss10', name: '밤하늘 나비', r: 46, hp: 900, p1: ['ring', 'homing', 'fan'], p2: ['spiral', 'ring', 'homing'] },
  { img: 'boss11', name: '유니콘 바위', r: 48, hp: 980, p1: ['wall', 'rain', 'aim'], p2: ['laser', 'wall', 'spiral'] },
  { img: 'boss12', name: '태양 여왕', r: 50, hp: 1150, p1: ['fan', 'ring', 'aim'], p2: ['spiral', 'laser', 'homing'], p3: ['spiral', 'wall', 'ring', 'laser', 'rain'] },
];
// 끝없는 순찰에만 나오는 보스
export const BOSS_EXTRA = [
  { img: 'boss13', name: '별 대장', r: 44, hp: 300, p1: ['ring', 'aim'], p2: ['spiral', 'fan'] },
  { img: 'boss14', name: '선인장 포수', r: 44, hp: 300, p1: ['aim', 'wall'], p2: ['laser', 'aim', 'fan'] },
  { img: 'boss15', name: '펭귄 조종사', r: 44, hp: 300, p1: ['rain', 'homing'], p2: ['fan', 'homing', 'ring'] },
  { img: 'boss16', name: '분홍 돼지별', r: 44, hp: 300, p1: ['fan', 'minion'], p2: ['ring', 'minion', 'spiral'], minion: 'balloon' },
];
export const BOSS_ALL = BOSS.concat(BOSS_EXTRA);

// 판 정보: 이름, 하늘색 2개, 성운색, 나오는 적, 배경 행성(bg 번호)
export const STAGE_INFO = [
  // v3: 새 단장(새 모습 + 놀거리), music·boss: 곡 이름
  { name: '풍선 별자리', sky: ['#1b1d4a', '#3a2a6b'], neb: '#ff8fc8', kinds: ['balloon', 'balloon2', 'drone'], bg: [0, 5], v3: true, music: 'fest', boss: 'octo' },
  { name: '로봇 공장 위성', sky: ['#14284a', '#22507a'], neb: '#7fe3ff', kinds: ['drone', 'bug', 'balloon'], bg: [7, 2], v3: true, music: 'star', boss: 'octo' },
  { name: '해파리 바다 성운', sky: ['#1a1440', '#4a1f6e'], neb: '#c79bff', kinds: ['jelly', 'balloon2', 'bug'], bg: [3, 0], v3: true, music: 'fest', boss: 'octo' },
  { name: '외계 구름 띠', sky: ['#132a32', '#1f5a5a'], neb: '#8dffc4', kinds: ['star', 'cloud', 'drone', 'ufo'], bg: [1, 5], v3: true, music: 'star', boss: 'octo' },
  { name: '꽃게 소행성대', sky: ['#2a1a14', '#6a3320'], neb: '#ffb27a', kinds: ['crab', 'rock', 'lady', 'balloon'], bg: [4, 7], v3: true, music: 'drum', boss: 'gear' },
  { name: '용의 둥지', sky: ['#101c3a', '#274a8a'], neb: '#8fb8ff', kinds: ['bat', 'bee', 'ufo', 'mine'], bg: [2, 5], v3: true, music: 'wind', boss: 'gear' },
  { name: '토마토 농장 별', sky: ['#122414', '#2f5a2a'], neb: '#ff8f8f', kinds: ['slime', 'bee', 'lady', 'cloud'], bg: [3, 1], v3: true, music: 'drum', boss: 'gear' },
  { name: '무지개 은하', sky: ['#2a1238', '#5a2050'], neb: '#ffd36e', kinds: ['star', 'jelly', 'eye', 'bug', 'cloud'], bg: [6, 0], v3: true, music: 'wind', boss: 'gear' },
  { name: '톱니 공장', sky: ['#1c1a1a', '#4a3a2a'], neb: '#ffcf7a', kinds: ['robot', 'drone', 'mine', 'spider'], bg: [7, 4], v3: true, music: 'deep', boss: 'sun' },
  { name: '나비 성운', sky: ['#160f33', '#3b1f6b'], neb: '#ff9bf0', kinds: ['ghost', 'bat', 'starfish', 'eye'], bg: [0, 6], v3: true, music: 'moon', boss: 'sun' },
  { name: '수정 소행성', sky: ['#0f2233', '#1f4f6b'], neb: '#9be8ff', kinds: ['rock', 'orb', 'crab', 'beetle'], bg: [2, 1], v3: true, music: 'deep', boss: 'sun' },
  { name: '태양 궁전', sky: ['#3a1a0f', '#7a3a14'], neb: '#ffe06e', kinds: ['spider', 'orb', 'ghost', 'beetle', 'lady', 'starfish'], bg: [4, 6], v3: true, music: 'moon', boss: 'sun' },
];
export const ENDLESS_INFO = { name: '끝없는 순찰', sky: ['#0d1030', '#2a1f5a'], neb: '#9fd0ff', kinds: [], bg: [0, 1, 2, 3, 4, 5, 6, 7], v3: false };   // v3: false = 새 모습만, 계산은 예전 그대로

/**
 * 판의 적 등장표: [{t, kind, x, y?, dir?}] (t 오름차순)
 * 같은 판·난이도면 늘 같은 표(재현 가능).
 */
export function buildWaves(stage, diffKey) {
  const info = STAGE_INFO[stage - 1];
  const d = DIFF[diffKey];
  const seedAdd = diffKey === 'hard' ? 31 : diffKey === 'normal' ? 17 : 7;
  const r = rng(stage * 977 + seedAdd);
  const out = [];
  const gap = d.gap + (diffKey === 'hard' && stage >= 4 ? 0.2 : 0);   // 무리 사이 간격(초)
  let t = 1.5;
  let i = 0;
  while (t < d.stageTime - 3) {
    const kind = info.kinds[i % info.kinds.length];
    pushFormation(out, t, kind, Math.floor(r() * 3), r, diffKey, stage);
    t += gap * (0.85 + r() * 0.3);
    i++;
  }
  out.sort((a, b) => a.t - b.t);
  return out;
}

/** 끝없는 순찰: 시각 t에 나올 무리 하나. level이 오를수록 센 적이 섞인다. */
const ENDLESS_POOL = [
  ['balloon', 'balloon2', 'drone', 'bug'],
  ['ufo', 'lady', 'bee', 'star', 'crab'],
  ['slime', 'bat', 'mine', 'cloud', 'jelly'],
  ['eye', 'ghost', 'robot', 'starfish', 'rock'],
  ['orb', 'beetle', 'spider'],
];
export function endlessFormation(t, level, r, diffKey) {
  const tier = Math.min(ENDLESS_POOL.length - 1, Math.floor(r() * Math.min(ENDLESS_POOL.length, 1 + level * 0.6)));
  const pool = ENDLESS_POOL[tier];
  const kind = pool[Math.floor(r() * pool.length)];
  const out = [];
  pushFormation(out, t, kind, Math.floor(r() * 3), r, diffKey, Math.min(12, 3 + level));
  return out;
}

export function pushFormation(out, t, kind, shape, r, diffKey, stage) {
  const def = ENEMY[kind];
  const many = diffKey === 'hard' ? 1 : 0;
  switch (def.form) {
    case 'line': {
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
      break;
    }
    case 'file': {
      const n = 3 + many;
      const x0 = 70 + r() * (W - 140);
      for (let k = 0; k < n; k++) out.push({ t: t + k * 0.45, kind, x: x0 });
      break;
    }
    case 'flank': {
      const n = 3 + many;
      const left = r() < 0.5;
      const y = 90 + r() * 90;
      for (let k = 0; k < n; k++) out.push({ t: t + k * 0.4, kind, x: left ? 30 : W - 30, dir: left ? 1 : -1, y });
      break;
    }
    case 'pair': {
      const n = 2 + (shape === 2 ? 1 : 0);
      for (let k = 0; k < n; k++) out.push({ t: t + k * 0.2, kind, x: (W / (n + 1)) * (k + 1), y: 110 + r() * 60 });
      break;
    }
    default: { // solo
      out.push({ t, kind, x: 80 + r() * (W - 160), y: 120 + r() * 70 });
      if (many) out.push({ t: t + 0.8, kind: 'balloon2', x: 60 + r() * (W - 120) });
    }
  }
}
