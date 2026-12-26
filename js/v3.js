// 별빛 순찰대 v3 새 단장 — 새 놀거리(친구 구하기·판마다 사건 하나) 계산과 새 모습 그리기.
// 난수는 이 파일 전용(g.v3.rand)만 써서 본 게임의 난수 순서를 건드리지 않는다.
import { W, H, SHIELD_TIME, circleHit, rng } from './core.js';

export const V3 = {
  hitMul: 1.35,          // 내 탄이 적에 맞는 반지름 배율(몸 부딪힘은 그대로)
  bossHit: 56, bossY: 168, bossHp: { easy: 1.8, normal: 1.6, hard: 1.35 },   // 친구 화력만큼 보스 체력도 올림
  bossK: [0, 1, 1, 0.82, 0.88, 0.88, 0.94, 0.9, 0.9, 0.66, 0.94, 0.62, 0.78],   // 판마다 다시 곱함(보스전 길이가 예전과 비슷하게, tests/balance_v3.mjs로 맞춤)
 
  bossFix: { easy: { 5: 0.62, 7: 0.78, 9: 0.76, 10: 0.84, 11: 0.76 }, normal: {}, hard: { 3: 1.2, 5: 1.2 } },   // 난이도별로 유난히 길거나 짧은 보스전만 따로
  cageAt: [14, 40],      // 친구 방울이 나오는 때(두 번째는 아직 못 구했을 때만)
  cageHp: 8, cageSpeed: 45,
  giftFrom: 26, giftTo: 32, giftN: 10, giftSpeed: 105,
  friendGap: 0.4, friendDmg: 0.5,
  giftScore: 50, cageScore: 300,
  fallN: { easy: 6, normal: 9, hard: 9 }, fallWarn: { easy: 1.3, normal: 0.9, hard: 0.9 }, fallSpeed: 330, fallHp: 3,
  ringN: 6, ringR: 30, ringSpeed: 110,
  rockHp: 40, rockCoins: 12, rockScore: 500, rockSpeed: 60,
};
// 판마다 사건 하나. kind: swarm 받는 떼 / fall 떨어지는 위험(경고선) / ring 고리 통과 / rock 큰 수정
//  path: up 아래→위 / side 좌우로 지나감 / diag 비스듬히 / down 위→아래,  body: 몸으로만 받음,  cell: 그림판 [줄, 칸(없으면 움직임)]
export const EVENTS = [null,
  { kind: 'swarm', path: 'up', cell: [3], s: '선물 풍선 떼!', sub: '터뜨려서 별조각을 모아요' },
  { kind: 'swarm', path: 'side', cell: [25, 0], s: '부품 상자 레일!', sub: '쏘거나 닿으면 별조각' },
  { kind: 'swarm', path: 'up', sway: 58, cell: [25, 1], s: '반짝 조개 물결!', sub: '출렁출렁 조개를 모아요' },
  { kind: 'swarm', path: 'diag', cell: [25, 2], s: '별똥별이다!', sub: '떨어지는 별을 받아요' },
  { kind: 'fall', coin: 2, cell: [25, 3], glow: '#ff9a3c', s: '운석 비 조심!', sub: '빨간 줄을 피하고 쏘아 깨요' },
  { kind: 'swarm', path: 'down', speed: 90, body: true, cell: [25, 4], s: '용알을 받아 줘!', sub: '몸으로 살살 받아요' },
  { kind: 'swarm', path: 'down', cell: [25, 5], s: '토마토 풍년!', sub: '잘 익은 토마토를 모아요' },
  { kind: 'ring', s: '무지개 고리!', sub: '여섯 개 모두 지나면 방패' },
  { kind: 'fall', cell: [25, 6], spin: true, glow: '#ff9a3c', s: '톱니 낙하 조심!', sub: '빨간 줄을 피하고 쏘아 깨요' },
  { kind: 'swarm', path: 'side', sway: 46, speed: 90, cell: [25, 7], flap: true, s: '나비 떼가 온다!', sub: '팔랑팔랑 나비를 모아요' },
  { kind: 'rock', s: '커다란 수정!', sub: '쏘아 깨면 별조각이 잔뜩' },
  { kind: 'fall', cell: [26, 0], glow: '#ffd24a', s: '태양 불꽃 조심!', sub: '빨간 줄을 피하고 쏘아 꺼요' },
];
export const FRIENDS = [{ name: '토끼', row: 4 }, { name: '고양이', row: 23 }, { name: '펭귄', row: 24 }];
const PX = 1.5;          // 도트 한 칸의 크기(논리 픽셀) — 모든 그림이 같은 배율

export function v3Init(seed, stage = 1) {
  return { ev: EVENTS[stage] || null, who: FRIENDS[Math.max(0, Math.floor((stage - 1) / 4))], rings: 0, rand: rng((seed ^ 0x5f3) & 0xffff), cageN: 0, cage: null, friend: null, gifts: [], giftK: 0, giftHit: 0, fx: [], muzzle: 0, banner: null };
}
/** 선물 풍선 떼가 지나가는 동안의 보통 무리는 뺀다 */
export const v3BossHp = (diffKey, stage) => V3.bossHp[diffKey] * V3.bossK[stage] * (V3.bossFix[diffKey][stage] || 1);
export function v3Waves(waves) { return waves.filter(w => w.t < V3.giftFrom || w.t >= V3.giftTo); }

function fx(v, type, x, y, life, o = {}) { if (v.fx.length < 160) v.fx.push({ type, x, y, t: 0, life, ...o }); }

export function v3Shot(g) { g.look.muzzle = 0.06; }
export function v3Hit(g, x, y) { fx(g.look, 'spark', x, y, 0.16, { rot: g.look.rand() * 6.28 }); }
/** 크게 터지는 효과 */
export function v3Burst(g, x, y, size = 1) {
  const v = g.look;
  fx(v, 'flash', x, y, 0.14, { s: 26 * size });
  fx(v, 'ring', x, y, 0.38, { s: 40 * size });
  const cols = ['#ffe066', '#ff8fc8', '#7fe3ff', '#b6ff8f', '#ffffff', '#ffb347'];
  for (let k = 0; k < 10 * size; k++) {
    const a = v.rand() * Math.PI * 2, s = (70 + v.rand() * 130) * Math.sqrt(size);
    fx(v, 'bit', x, y, 0.5 + v.rand() * 0.45, { vx: Math.cos(a) * s, vy: Math.sin(a) * s - 40, c: cols[k % 6], rot: v.rand() * 6, vr: (v.rand() - 0.5) * 16, w: 3 + Math.floor(v.rand() * 3) * PX });
  }
}

function popGift(g, q) {
  if (q.dead) return;
  q.dead = true;
  g.v3.giftHit++;
  const n = q.rock ? V3.rockCoins : g.v3.ev.coin || 1;
  g.coins += n; g.score += q.rock ? V3.rockScore : V3.giftScore;
  g.texts.push({ x: q.x, y: q.y - 14, s: `별조각 +${n}`, life: 0.8, big: !!q.rock });
  v3Burst(g, q.x, q.y, q.rock ? 2 : 0.8);
  g.sfx('coin'); g.sfx('pop');
}
function freeFriend(g) {
  const v = g.v3, c = v.cage;
  if (!c) return;
  v.cage = null;
  v.friend = { x: c.x, y: c.y, fire: 0.5, cheer: 1.2 };
  g.score += V3.cageScore;
  v.banner = { s: `${v.who.name} 친구 구출!`, sub: '이제 같이 쏴 줘요', t: 0, life: 1.8 };
  v3Burst(g, c.x, c.y, 1.4);
  g.sfx('star'); g.vib(60);
}

function hitRock(g, q, dmg) { q.hp -= dmg; q.hitT = 0.08; if (q.hp <= 0) popGift(g, q); }

/** 사건 물건 하나 내보내기 */
function spawnEvent(g, k) {
  const v = g.v3, ev = v.ev, q = { x: 0, y: 0, x0: 0, y0: 0, vx: 0, vy: 0, age: v.rand() * 3, dead: false, hitT: 0 };
  const lane = 44 + ((k * 137) % (W - 88));
  if (ev.kind === 'ring') { q.x = W / 2 + Math.sin(k * 1.15) * 100; q.y = -40; q.vy = V3.ringSpeed; }
  else if (ev.kind === 'rock') { q.x = W / 2; q.y = -50; q.vy = V3.rockSpeed; q.hp = V3.rockHp; q.rock = true; q.sway = 60; }
  else if (ev.kind === 'fall') {
    // 셋 중 하나는 지금 있는 자리로(가만히 있으면 맞게, 쉬움은 빼고), 나머지는 흩어서
    q.x = k % 3 === 2 && g.diffKey !== 'easy' ? Math.max(30, Math.min(W - 30, g.player.x)) : 40 + v.rand() * (W - 80);
    q.y = -30; q.warn = V3.fallWarn[g.diffKey]; q.vy = V3.fallSpeed; q.hp = V3.fallHp; q.bad = true; q.half = g.d.hitR + 15;   // half = 경고선 반폭 = 기체 가운데가 이 안이면 맞는 폭
  } else if (ev.path === 'side') {
    const d = k % 2 ? -1 : 1;
    q.x = d > 0 ? -24 : W + 24; q.y = 130 + ((k * 97) % 250); q.vx = d * (ev.speed || 110); q.swayY = ev.sway || 8;
  } else if (ev.path === 'diag') { q.x = 110 + ((k * 137) % (W - 70)); q.y = -24; q.vx = -62; q.vy = 150; }
  else if (ev.path === 'down') { q.x = lane; q.y = -24; q.vy = ev.speed || 100; q.sway = 16; }
  else { q.x = lane; q.y = H + 24; q.vy = -V3.giftSpeed; q.sway = ev.sway || 16; }
  q.x0 = q.x; q.y0 = q.y;
  v.gifts.push(q);
}

/** 폭탄은 선물과 방울에도 통한다(고리는 그대로, 큰 수정은 깎임) */
export function v3Bomb(g) {
  const ev = g.v3.ev.kind;
  if (ev === 'rock') for (const q of g.v3.gifts) hitRock(g, q, 20);
  else if (ev !== 'ring') for (const q of g.v3.gifts) popGift(g, q);
  freeFriend(g);
  v3Burst(g, g.player.x, g.player.y, 2.2);
}

/** 모습만: 효과·안내 글 시간 (끝없는 순찰에서도 부름, 계산에는 영향 없음) */
export function lookUpdate(g, dt) {
  const v = g.look;
  v.muzzle = Math.max(0, v.muzzle - dt);
  if (v.banner) { v.banner.t += dt; if (v.banner.t >= v.banner.life) v.banner = null; }
  for (let i = v.fx.length - 1; i >= 0; i--) {
    const q = v.fx[i];
    q.t += dt;
    if (q.type === 'bit') { q.x += q.vx * dt; q.y += q.vy * dt; q.vy += 220 * dt; q.vx *= 0.985; q.rot += q.vr * dt; }
    if (q.t >= q.life) v.fx.splice(i, 1);
  }
}

/** 매 계산 단계: 플레이어 탄이 움직이기 직전에 부른다 */
export function v3Update(g, dt) {
  const v = g.v3, p = g.player, ev = v.ev;
  const waves = g.phase === 'waves';
  // 보스 경고가 시작되면 남은 방울·선물은 치운다(이벤트와 보스가 겹치지 않게)
  if (!waves) { v.cage = null; v.gifts.length = 0; }
  if (waves && v.cageN < V3.cageAt.length && g.t >= V3.cageAt[v.cageN]) {
    v.cageN++;
    if (!v.friend && !v.cage) {
      v.cage = { x: 90 + v.rand() * (W - 180), y: -30, x0: 0, hp: V3.cageHp, age: 0, hitT: 0 };
      v.cage.x0 = v.cage.x;
      v.banner = { s: '친구를 구해 줘!', sub: '방울을 톡톡 쏴요', t: 0, life: 2.0 };
      g.sfx('warn');
    }
  }
  const total = ev.kind === 'fall' ? V3.fallN[g.diffKey] : ev.kind === 'ring' ? V3.ringN : ev.kind === 'rock' ? 1 : V3.giftN;
  if (waves && v.giftK < total) {
    const every = (V3.giftTo - V3.giftFrom - 1) / total;
    while (v.giftK < total && g.t >= V3.giftFrom + v.giftK * every) {
      if (v.giftK === 0) { v.banner = { s: ev.s, sub: ev.sub, t: 0, life: 2.0 }; g.sfx(ev.kind === 'fall' ? 'warn' : 'star'); }
      spawnEvent(g, v.giftK);
      v.giftK++;
    }
  }
  const c = v.cage;
  if (c) {
    c.age += dt; c.hitT = Math.max(0, c.hitT - dt);
    c.y += V3.cageSpeed * dt; c.x = c.x0 + Math.sin(c.age * 1.3) * 26;
    if (circleHit(p.x, p.y, 14, c.x, c.y, 24)) freeFriend(g);
    else if (c.y > H + 40) v.cage = null;
  }
  for (const q of v.gifts) {
    q.age += dt; q.hitT = Math.max(0, q.hitT - dt);
    if (q.warn > 0) { q.warn -= dt; continue; }     // 경고선만 보이는 동안은 가만히
    q.x0 += q.vx * dt; q.y0 += q.vy * dt;
    q.x = q.x0 + (q.sway ? Math.sin(q.age * 2) * q.sway : 0); q.y = q.y0 + (q.swayY ? Math.sin(q.age * 3) * q.swayY : 0);
    if (q.bad) {
      if (p.invuln <= 0 && circleHit(p.x, p.y, g.d.hitR + 4, q.x, q.y, 11)) { q.dead = true; v3Burst(g, q.x, q.y, 1); g.hurt(); if (g.result) return; }
    } else if (ev.kind === 'ring') {
      if (circleHit(p.x, p.y, 0, q.x, q.y, V3.ringR)) {
        popGift(g, q);
        if (++v.rings === V3.ringN) {
          if (p.shield > 0) { g.coins += 3; g.texts.push({ x: p.x, y: p.y - 40, s: '모두 통과! 별조각 +3', life: 1.6 }); }
          else { p.shield = SHIELD_TIME; g.texts.push({ x: p.x, y: p.y - 40, s: '모두 통과! 방패', life: 1.6 }); }
          g.sfx('item');
        }
      }
    } else if (!q.rock && circleHit(p.x, p.y, 14, q.x, q.y, 18)) popGift(g, q);
  }
  // 내 탄이 방울·선물에 맞음 (한 탄은 하나만)
  const shootable = v.gifts.length && ev.kind !== 'ring' && !ev.body;
  if (v.cage || shootable) {
    for (let i = g.pbullets.length - 1; i >= 0; i--) {
      const b = g.pbullets[i];
      let hit = false;
      if (v.cage && v.cage.y > 0 && circleHit(b.x, b.y, 3, v.cage.x, v.cage.y, 25)) {
        hit = true; v.cage.hp -= g.dmg * (b.m || 1); v.cage.hitT = 0.08;
        v3Hit(g, b.x, b.y);
        if (v.cage.hp <= 0) freeFriend(g);
      }
      if (!hit && shootable) for (const q of v.gifts) {
        if (q.dead || q.warn > 0 || q.y > H || q.y < -10 || !circleHit(b.x, b.y, 3, q.x, q.y, q.rock ? 38 : 18)) continue;
        hit = true;
        if (q.rock) { v3Hit(g, b.x, b.y); hitRock(g, q, g.dmg * (b.m || 1)); }
        else if (q.bad) { v3Hit(g, b.x, b.y); q.hitT = 0.08; q.hp -= g.dmg * (b.m || 1); if (q.hp <= 0) popGift(g, q); }
        else popGift(g, q);
        break;
      }
      if (hit) { g.pbullets[i] = g.pbullets[g.pbullets.length - 1]; g.pbullets.pop(); }
    }
  }
  if (v.gifts.length) v.gifts = v.gifts.filter(q => !q.dead && (q.vy >= 0 || q.y > -30) && q.y < H + 60 && q.x > -60 && (q.vx >= 0 || q.x > -30) && (q.vx <= 0 || q.x < W + 30));
  // 친구: 옆에서 따라오며 같이 쏜다(맞지 않음)
  const f = v.friend;
  if (f) {
    f.cheer = Math.max(0, f.cheer - dt);
    const side = p.x > W - 62 ? -1 : 1;
    const k = 1 - Math.exp(-7 * dt);
    f.x += (p.x + side * 42 - f.x) * k; f.y += (Math.min(H - 20, p.y + 16) - f.y) * k;
    f.fire -= dt;
    if (f.fire <= 0 && g.phase !== 'won') {
      f.fire += V3.friendGap;
      g.pbullets.push({ x: f.x, y: f.y - 16, vx: 0, vy: -480, m: V3.friendDmg });
    }
  }
}

// ---------------- 그리기 ----------------
export const V3_IMGS = ['v3_small', 'v3_sky', 'v3_isle1', 'v3_isle2', 'v3_hotair', 'v3_cloud', 'v3_crystal',
  ...Array.from({ length: 16 }, (_, k) => 'v3_boss' + (k + 1)),
  ...Array.from({ length: 11 }, (_, k) => ['v3_k', 'v3_s', 'v3_s'].map((n, j) => n + (k + 2) + ['', 'a', 'b'][j])).flat()];
export const v3Ready = (img) => V3_IMGS.every(n => img[n] && img[n].width);
const ROW = { e_balloon: 0, e_balloon2: 1, e_drone: 2 };
['bug', 'star', 'jelly', 'cloud', 'ufo', 'crab', 'slime', 'mini', 'mine', 'bat', 'eye', 'ghost', 'bee', 'robot', 'beetle', 'lady', 'orb', 'spider'].forEach((n, k) => { ROW['e_' + n] = 5 + k; });

function cell(ctx, im, c, col, row, x, y, rot = 0, sx = 1, sy = 1, white = false) {
  const s = c * PX;
  ctx.save(); ctx.translate(x, y); if (rot) ctx.rotate(rot); if (sx !== 1 || sy !== 1) ctx.scale(sx, sy);
  ctx.drawImage(im, col * c, row * c, c, c, -s / 2, -s / 2, s, s);
  if (white && im.white) {   // 맞은 번쩍임: 그림이 가려지지 않게 반쯤만 하얗게
    ctx.globalAlpha *= 0.45; ctx.drawImage(im.white, col * c, row * c, c, c, -s / 2, -s / 2, s, s);
  }
  ctx.restore();
}
let glows = {};
/** 빛 번짐 그림(한 번만 만들어 다시 씀) */
function glow(ctx, col, x, y, r, a = 1) {
  let c = glows[col];
  if (!c) {
    c = document.createElement('canvas'); c.width = c.height = 64;
    const q = c.getContext('2d'), rg = q.createRadialGradient(32, 32, 0, 32, 32, 32);
    rg.addColorStop(0, col + 'ff'); rg.addColorStop(0.35, col + '88'); rg.addColorStop(1, col + '00');
    q.fillStyle = rg; q.fillRect(0, 0, 64, 64); glows[col] = c;
  }
  const o = ctx.globalAlpha;
  ctx.globalAlpha = o * a; ctx.globalCompositeOperation = 'lighter';
  ctx.drawImage(c, x - r, y - r, r * 2, r * 2);
  ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = o;
}

// 판마다 앞 구름 빛깔
const CLOUD = [null, null, '#2f7f94', '#7a4fc0', '#3f9a86', '#a85a34', '#6f8fd6', '#8a4a4a', '#c07ab8', '#8a6a48', '#8f58c4', '#6fb0d8', '#c86a34'];
let clouds = {};
function cloudOf(im, n) {
  if (!CLOUD[n]) return im;
  let c = clouds[n];
  if (!c) {
    c = document.createElement('canvas'); c.width = im.width; c.height = im.height;
    const q = c.getContext('2d'); q.drawImage(im, 0, 0);
    q.globalCompositeOperation = 'source-atop'; q.globalAlpha = 0.6; q.fillStyle = CLOUD[n]; q.fillRect(0, 0, c.width, c.height);
    clouds[n] = c;
  }
  return c;
}
/** 배경: 별하늘 → 먼 행성 → 섬 → 앞 구름 */
export function drawBgV3(ctx, img, t, n = 1, planets = null) {
  const sky = n > 1 ? img['v3_k' + n] : img.v3_sky, sh = Math.round(sky.height * W / sky.width), off = (t * 14) % sh;
  for (let y = off - sh; y < H; y += sh) ctx.drawImage(sky, 0, y, W, sh + 1);
  const lay = (im, v, span, start, xs, k = PX, a = 1) => {
    const w = im.width * k, h = im.height * k;
    const d = t * v + start, m = Math.floor(d / span);
    ctx.globalAlpha = a;
    ctx.drawImage(im, Math.round(xs[((m % xs.length) + xs.length) % xs.length] - w / 2), Math.round((d - m * span) - h), w, h);
    ctx.globalAlpha = 1;
  };
  if (n > 1) {
    const far = planets && img['bg' + planets[(n * 5) % planets.length]];
    if (far) lay(far, 18, 1180, 760, [285, 70], 1, 0.5);
    lay(img[`v3_s${n}a`], 26, 1040, 560, [92, 262, 180]);
    lay(img[`v3_s${n}b`], 26, 1040, 60, [268, 90, 200]);
  } else {
    lay(img.v3_isle1, 26, 1040, 560, [92, 262, 180]);
    lay(img.v3_isle2, 26, 1040, 60, [268, 90, 200]);
    lay(img.v3_hotair, 40, 900, 300, [318, 48, 290]);
  }
  const cl = cloudOf(img.v3_cloud, n);
  lay(cl, 78, 860, 420, [20, 345, 40], PX * 1.4, 0.5);
  lay(cl, 104, 980, 860, [350, 10], PX * 1.8, 0.38);
}
/** 끝없는 순찰: 45초마다 다음 판 하늘로(3초 동안 스르르) */
function drawBgEndless(ctx, img, t, planets) {
  const k = Math.floor(t / 45), left = 45 - (t - k * 45), n = (k % 12) + 1;
  drawBgV3(ctx, img, t, n, planets);
  if (left < 3) { ctx.save(); ctx.fillStyle = '#120c26'; ctx.globalAlpha = 1 - left / 3; ctx.fillRect(0, 0, W, H); ctx.restore(); }
  else if (k > 0 && left > 43.5) { ctx.save(); ctx.fillStyle = '#120c26'; ctx.globalAlpha = (left - 43.5) / 1.5; ctx.fillRect(0, 0, W, H); ctx.restore(); }
}

const RAINBOW = ['#ff6b8a', '#ffb347', '#ffe066', '#7dff9a', '#7fd0ff', '#c79bff'];
function drawEventItem(ctx, img, q, ev, part) {
  if (ev.kind === 'ring') {
    // 고리는 뒤쪽 반을 먼저, 앞쪽 반을 기체 위에 그려 통과하는 느낌
    const [a, b] = part ? [0, Math.PI] : [Math.PI, Math.PI * 2];
    RAINBOW.forEach((c, k) => { ctx.strokeStyle = c; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(q.x, q.y, 43 - k * 2.6, 27 - k * 2.2, 0, a, b); ctx.stroke(); });
    return;
  }
  if (q.warn > 0) {
    const a = 0.2 + 0.14 * Math.sin(q.warn * 26);
    ctx.fillStyle = `rgba(255,80,90,${a})`; ctx.fillRect(q.x - q.half, 0, q.half * 2, H);
    ctx.fillStyle = 'rgba(255,220,220,0.85)'; ctx.fillRect(q.x - 1, 0, 2, H);
    ctx.fillStyle = '#ff4f5f'; ctx.beginPath(); ctx.moveTo(q.x - 12, 100); ctx.lineTo(q.x + 12, 100); ctx.lineTo(q.x, 118); ctx.fill();
    return;
  }
  if (q.rock) {
    const im = img.v3_crystal, k = 1.9 + (q.hitT > 0 ? 0.08 : 0), w = im.width * k, h = im.height * k;
    glow(ctx, '#7fe3ff', q.x, q.y, 78, 0.55);
    ctx.drawImage(im, q.x - w / 2, q.y - h / 2, w, h);
    ctx.fillStyle = 'rgba(20,12,40,0.7)'; ctx.fillRect(q.x - 34, q.y + h / 2 + 6, 68, 7);
    ctx.fillStyle = '#7fe3ff'; ctx.fillRect(q.x - 33, q.y + h / 2 + 7, 66 * Math.max(0, q.hp / V3.rockHp), 5);
    return;
  }
  const col = ev.cell[1] ?? Math.floor(q.age * 7) % 8;
  glow(ctx, ev.glow || '#ffe066', q.x, q.y, 30, 0.45);
  const flap = ev.flap ? 0.62 + Math.abs(Math.sin(q.age * 9)) * 0.38 : 1;
  cell(ctx, img.v3_small, 32, col, ev.cell[0], q.x, q.y, ev.spin ? q.age * 5 : q.bad ? 0 : Math.sin(q.age * 2) * 0.1, flap, 1, q.hitT > 0);
}

// 노랑 → 파랑으로만 강해진다(분홍·초록·보라는 적 탄 색이라 쓰지 않음)
const SHOT = [null,
  { c: '#ffd24a', core: '#fff6c8', w: 6, h: 18, g: 0.75 }, { c: '#ffe36e', core: '#ffffff', w: 6, h: 21, g: 0.75 },
  { c: '#5fe0ff', core: '#e8fdff', w: 7, h: 22, g: 0.65 }, { c: '#5aa8ff', core: '#e6f2ff', w: 7, h: 24, g: 0.55 },
  { c: '#8feaff', core: '#ffffff', w: 8, h: 26, g: 0.45 }];

function drawShip(g, ctx, img, time) {
  const p = g.player, im = img['ship' + g.ship];
  const tl = Math.max(-1, Math.min(1, p.tilt));
  const fl = 1 + Math.sin(time * 40) * 0.18;
  glow(ctx, '#ff9a3c', p.x, p.y + 27, 17 * fl, 0.9);
  ctx.fillStyle = '#ff9a3c'; ctx.beginPath(); ctx.ellipse(p.x - tl * 2, p.y + 27, 5, 11 * fl, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#fff1a8'; ctx.beginPath(); ctx.ellipse(p.x - tl * 2, p.y + 24, 2.6, 7 * fl, 0, 0, 7); ctx.fill();
  if (im && im.width) {
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(tl * 0.2); ctx.scale(1 - Math.abs(tl) * 0.24, 1);
    ctx.drawImage(im, -24, -24, 48, 48); ctx.restore();
  }
  if (g.look.muzzle > 0) glow(ctx, SHOT[p.power].c, p.x, p.y - 25, 16, g.look.muzzle / 0.06);
}

/** 새 모습으로 전투 장면 전체(배경~효과). 점수판·붉은 테두리는 game.js가 이어서 그린다 */
export function drawSceneV3(g, ctx, img, time, H_) {
  const v = g.look, p = g.player, big = g.v3 ? 1 : 0.85;   // 끝없는 순찰은 맞는 자리가 예전 크기라 그림도 조금 작게
  if (g.endless) drawBgEndless(ctx, img, g.t, g.info.bg); else drawBgV3(ctx, img, g.t, g.stage, g.info.bg);
  g.drawLasers(ctx, time);
  const frame = (e, sp = 7) => Math.floor(e * sp) % 8;
  for (const q of v.gifts) drawEventItem(ctx, img, q, v.ev, 0);
  for (const it of g.items) {
    const s = (it.type === 'coin' ? 22 : 34) * (1 + Math.sin(it.age * 6) * 0.07);
    glow(ctx, it.type === 'coin' ? '#ffd24a' : '#ffffff', it.x, it.y, s * 0.85, 0.4);
    const im = img['i_' + it.type];
    if (it.type === 'coin') { ctx.save(); ctx.translate(it.x, it.y); ctx.scale(Math.max(0.2, Math.abs(Math.cos(it.age * 4))), 1); H_.drawImg(ctx, im, 0, 0, s); ctx.restore(); }
    else H_.drawImg(ctx, im, it.x, it.y, s);
  }
  for (const e of g.enemies) {
    const sq = 1 + Math.sin(e.age * 6) * 0.04, hit = e.hitT > 0;
    const row = ROW[e.def.img], k = big * (e.def.size ? e.def.size / 34 : 1);
    if (e.faded) ctx.globalAlpha = 0.28;
    if (row !== undefined) cell(ctx, img.v3_small, 32, frame(e.age, row === 2 || e.def.img === 'e_bee' ? 14 : 8), row, e.x, e.y, Math.sin(e.age * 3) * 0.09, k * (hit ? 1.12 : sq), k * (hit ? 0.9 : 2 - sq), hit);
    else H_.drawImg(ctx, img[e.def.img], e.x, e.y, 48 * k, e.def.spin ? e.age * 2 : Math.sin(e.age) * 0.3, hit);
    ctx.globalAlpha = 1;
  }
  // 보스: 맞음은 가끔 잠깐, 공격 동작이 먼저
  const bo = g.boss;
  if (bo) {
    const im = img['v3_' + bo.def.img], one = bo.def.img === 'boss1';   // 1판 문어만 맞음·화남 그림이 따로 있음
    let row = one && bo.stage > 1 ? 3 : 0, col = frame(bo.age, bo.stage > 1 ? 11 : 7);
    const since = bo.age - (bo.atkAt ?? -9);
    if (bo.ready && bo.patT < 0.36 && !bo.sub) { row = 1; col = Math.min(2, Math.floor((0.36 - bo.patT) / 0.12)); }
    else if (since < 0.55 || bo.sub) { row = 1; col = bo.sub ? 4 + Math.floor(bo.age * 9) % 2 : Math.min(7, 3 + Math.floor(since / 0.11)); }
    else if (one && bo.age - (bo.lastFlash ?? -9) < 0.2 && bo.stage === 1 && Math.floor(bo.age / 0.9) % 2) { row = 2; col = Math.floor(bo.age * 12) % 4; }
    glow(ctx, bo.def.img === 'boss10' ? '#7fe3ff' : bo.stage > 1 ? '#ff3b6b' : g.endless ? '#9fd0ff' : g.info.neb, bo.x, bo.y, 105 * big, bo.def.img === 'boss10' ? 0.7 : bo.stage > 1 && !one ? 0.5 + Math.sin(bo.age * 9) * 0.15 : 0.4);
    const sq = row === 1 && col < 3 ? 1 + col * 0.03 : 1;
    cell(ctx, im, 96, col, row, bo.x + (bo.stage > 1 ? Math.sin(bo.age * 45) * 0.8 : 0), bo.y, Math.sin(bo.age * 1.4) * 0.05, sq * big, (2 - sq) * big, bo.hitT > 0);
  }
  const dy = g.dying;
  if (dy) {
    ctx.globalAlpha = Math.max(0, 1 - dy.t / 1.5);
    cell(ctx, img['v3_' + dy.def.img], 96, Math.floor(dy.t * 12) % 4, dy.def.img === 'boss1' ? 2 : 0, dy.x + Math.sin(dy.t * 60) * 4, dy.y + dy.t * 26, dy.t * 0.5, big, big, Math.floor(dy.t * 12) % 3 === 0);
    ctx.globalAlpha = 1;
  }
  const c = v.cage;
  if (c) {
    glow(ctx, '#7fe3ff', c.x, c.y, 50, 0.5);
    cell(ctx, img.v3_small, 32, frame(c.age), v.who.row, c.x, c.y + 2, 0, 0.85, 0.85);
    const r = 27 + Math.sin(c.age * 5) * 1.2 + (c.hitT > 0 ? 3 : 0);
    ctx.fillStyle = c.hitT > 0 ? 'rgba(255,255,255,0.45)' : 'rgba(127,227,255,0.18)'; ctx.strokeStyle = '#c9f5ff'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(c.x, c.y, r, 0, 7); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(c.x, c.y, r - 6, 3.6, 4.5); ctx.stroke();
  }
  // 내 탄: 강화 단계마다 색·크기가 다르다
  const s = SHOT[p.power];
  for (const b of g.pbullets) {
    const q = b.m ? SHOT[1] : s, k = b.m ? 0.7 : 1, w = q.w * k, h = q.h * k;
    glow(ctx, b.m ? '#ff9a3c' : q.c, b.x, b.y, h * 0.75, q.g);
    ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(Math.atan2(b.vx, -b.vy));
    ctx.fillStyle = b.m ? '#ff9a3c' : q.c; ctx.beginPath(); ctx.ellipse(0, 0, w / 2, h / 2, 0, 0, 7); ctx.fill();
    ctx.fillStyle = q.core; ctx.beginPath(); ctx.ellipse(0, -h * 0.12, w / 4, h * 0.3, 0, 0, 7); ctx.fill();
    ctx.restore();
  }
  const f = v.friend;
  if (f) {
    glow(ctx, '#ffb347', f.x, f.y + 17, 10, 0.8);
    cell(ctx, img.v3_small, 32, frame(g.t, f.cheer > 0 ? 14 : 6), v.who.row, f.x, f.y - (f.cheer > 0 ? Math.abs(Math.sin(f.cheer * 9)) * 7 : 0), 0, 0.8, 0.8);
  }
  if (!(p.invuln > 0 && p.invuln < 50 && Math.floor(time * 16) % 2 === 0)) drawShip(g, ctx, img, time);
  if (v.ev && v.ev.kind === 'ring') for (const q of v.gifts) drawEventItem(ctx, img, q, v.ev, 1);
  if (p.shield > 0) {
    glow(ctx, '#7fe3ff', p.x, p.y, 44, 0.5);
    ctx.strokeStyle = `rgba(160,240,255,${0.65 + Math.sin(time * 8) * 0.25})`; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(p.x, p.y, 33, 0, 7); ctx.stroke();
  }
  ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#ff4f8b'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.arc(p.x, p.y + 2, g.d.hitR + 0.5, 0, 7); ctx.fill(); ctx.stroke();
  // 효과
  for (const q of v.fx) {
    const k = q.t / q.life;
    if (q.type === 'flash') glow(ctx, '#fff6c8', q.x, q.y, q.s * (1 + k), 1 - k);
    else if (q.type === 'ring') { ctx.globalAlpha = 1 - k; ctx.strokeStyle = '#fff3c4'; ctx.lineWidth = 5 * (1 - k) + 1; ctx.beginPath(); ctx.arc(q.x, q.y, q.s * (0.25 + 0.75 * Math.sqrt(k)), 0, 7); ctx.stroke(); }
    else if (q.type === 'spark') {
      ctx.globalAlpha = 1 - k; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.beginPath();
      for (let a = 0; a < 4; a++) { const z = q.rot + a * 1.57; ctx.moveTo(q.x + Math.cos(z) * 3, q.y + Math.sin(z) * 3); ctx.lineTo(q.x + Math.cos(z) * (6 + 6 * k), q.y + Math.sin(z) * (6 + 6 * k)); }
      ctx.stroke();
    } else { ctx.globalAlpha = Math.min(1, (1 - k) * 2); ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(q.rot); ctx.fillStyle = q.c; ctx.fillRect(-q.w / 2, -q.w / 2, q.w, q.w * 0.7); ctx.restore(); }
    ctx.globalAlpha = 1;
  }
  // 적 탄은 맨 위(잘 보이게)
  for (const b of g.ebullets) {
    const col = H_.EB_COL[b.c || 0];
    glow(ctx, col[0], b.x, b.y, 15, 0.7);
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(b.x, b.y, b.r + 2.5, 0, 7); ctx.fill();
    ctx.fillStyle = col[0]; ctx.beginPath(); ctx.arc(b.x, b.y, b.r + 1, 0, 7); ctx.fill();
    ctx.fillStyle = col[1]; ctx.beginPath(); ctx.arc(b.x - 1, b.y - 1, b.r - 2.5, 0, 7); ctx.fill();
  }
}

/** 새 그림을 못 받았을 때: 예전 화면 위에 친구·선물만 도형으로 */
export function drawFallbackV3(g, ctx) {
  const v = g.v3;
  if (!v) return;
  const dot = (o, r, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(o.x, o.y, r, 0, 7); ctx.fill(); };
  for (const q of v.gifts) {
    if (q.warn > 0) { ctx.fillStyle = 'rgba(255,80,90,0.3)'; ctx.fillRect(q.x - q.half, 0, q.half * 2, H); }
    else dot(q, q.rock ? 38 : v.ev.kind === 'ring' ? V3.ringR : 14, q.bad ? '#ff7a4a' : '#ffe066');
  }
  if (v.cage) dot(v.cage, 25, '#7fe3ff');
  if (v.friend) dot(v.friend, 13, '#ffffff');
}

export function drawBannerV3(g, ctx, bigText) {
  const b = g.v3.banner;
  if (!b || g.phase !== 'waves') return;
  const a = Math.min(1, b.t * 6, (b.life - b.t) * 3), k = 1 + Math.max(0, 0.25 - b.t) * 1.6;
  ctx.save(); ctx.globalAlpha = Math.max(0, a); ctx.translate(W / 2, 176); ctx.scale(k, k);
  bigText(ctx, b.s, 0, 0, 32, '#ffe066');
  ctx.font = '800 15px "Pretendard", sans-serif'; ctx.lineWidth = 4; ctx.strokeStyle = '#2b1a4a';
  ctx.strokeText(b.sub, 0, 26); ctx.fillStyle = '#ffffff'; ctx.fillText(b.sub, 0, 26);
  ctx.restore();
}
