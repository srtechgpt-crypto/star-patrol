// 별빛 순찰대 — 한 판 진행 (계산 + 그리기). 화면(DOM)은 모른다.
import {
  W, H, DIFF, SCORE, POWER_MAX, BOMB_MAX, SHIELD_TIME,
  bulletSpeed, bulletCount, circleHit, clampPlayer, shotPattern, rng,
} from './core.js';
import { ENEMY, BOSS, STAGE_INFO, buildWaves } from './stages.js';

const PB_SPEED = 520;     // 플레이어 탄 속도
const ITEM_SPEED = 60;

/**
 * opts: { diff:'easy'|'hard', stage:1..5, score, hearts, power, bombs, ship:0..3,
 *         retries, seed, hooks:{sfx(name), vibrate(ms)} }
 */
export class Game {
  constructor(opts) {
    this.diffKey = opts.diff;
    this.d = DIFF[opts.diff];
    this.stage = opts.stage;
    this.info = STAGE_INFO[opts.stage - 1];
    this.bossDef = BOSS[opts.stage - 1];
    this.hooks = opts.hooks || {};
    this.rand = rng(opts.seed ?? (Date.now() & 0xffff));
    this.retries = opts.retries || 0;
    this.startScore = opts.score || 0;
    this.score = this.startScore;
    this.ship = opts.ship || 0;
    this.player = {
      x: W / 2, y: H - 90,
      hearts: opts.hearts ?? this.d.hearts,
      power: opts.power || 1,
      bombs: opts.bombs ?? 2,
      invuln: 1.5, shield: 0, fire: 0, tilt: 0,
    };
    this.waves = buildWaves(opts.stage, opts.diff);
    this.waveIdx = 0;
    this.t = 0;
    this.phase = 'waves';   // waves → warn → boss → won
    this.phaseT = 0;
    this.enemies = [];
    this.pbullets = [];
    this.ebullets = [];
    this.items = [];
    this.parts = [];
    this.texts = [];
    this.boss = null;
    this.kills = 0;
    this.result = null;     // 'clear' | 'fail'
    this.flash = 0;
    this.shake = 0;
    this.bombCool = 0;
    this.bg = makeStars(this.rand);
  }

  sfx(n) { this.hooks.sfx && this.hooks.sfx(n); }
  vib(ms) { this.hooks.vibrate && this.hooks.vibrate(ms); }

  /** 손가락이 움직인 만큼 기체 이동 */
  move(dx, dy) {
    const p = this.player;
    [p.x, p.y] = clampPlayer(p.x + dx, p.y + dy);
    p.tilt = Math.max(-1, Math.min(1, p.tilt + dx * 0.08));
  }

  useBomb() {
    const p = this.player;
    if (this.result || p.bombs <= 0 || this.bombCool > 0) return false;
    p.bombs--;
    this.bombCool = 1.0;
    p.invuln = Math.max(p.invuln, 1.2);
    for (const b of this.ebullets) this.sparkle(b.x, b.y, 2, '#fff6a8');
    this.ebullets.length = 0;
    for (const e of this.enemies) this.damageEnemy(e, 20);
    if (this.boss && this.boss.ready) this.damageBoss(30);
    this.flash = 0.5;
    this.shake = 0.3;
    this.sfx('bomb');
    this.vib(80);
    return true;
  }

  // ---------------- 계산 ----------------
  update(dt) {
    if (this.result) return;
    this.t += dt;
    this.phaseT += dt;
    const p = this.player;
    p.invuln = Math.max(0, p.invuln - dt);
    if (p.shield > 0) p.shield = Math.max(0, p.shield - dt);
    p.tilt *= 0.85;
    this.bombCool = Math.max(0, this.bombCool - dt);
    this.flash = Math.max(0, this.flash - dt);
    this.shake = Math.max(0, this.shake - dt);
    for (const s of this.bg) { s.y += s.v * dt; if (s.y > H) { s.y -= H; s.x = this.rand() * W; } }

    // 단계
    if (this.phase === 'waves') {
      while (this.waveIdx < this.waves.length && this.waves[this.waveIdx].t <= this.t) {
        this.spawnEnemy(this.waves[this.waveIdx++]);
      }
      if (this.t >= this.d.stageTime && (this.enemies.length === 0 || this.t >= this.d.stageTime + 4)) {
        this.phase = 'warn'; this.phaseT = 0; this.sfx('warn');
      }
    } else if (this.phase === 'warn') {
      if (this.phaseT >= 2.2) { this.phase = 'boss'; this.phaseT = 0; this.spawnBoss(); }
    } else if (this.phase === 'won') {
      if (this.phaseT >= 2.2) { this.result = 'clear'; return; }
    }

    // 자동 발사
    p.fire -= dt;
    if (p.fire <= 0 && this.phase !== 'won') {
      p.fire += this.d.fireGap;
      for (const s of shotPattern(p.power)) {
        this.pbullets.push({ x: p.x + s.dx, y: p.y - 14, vx: Math.sin(s.a) * PB_SPEED, vy: -Math.cos(s.a) * PB_SPEED });
      }
      this.sfx('shot');
    }

    // 플레이어 탄
    for (let i = this.pbullets.length - 1; i >= 0; i--) {
      const b = this.pbullets[i];
      b.x += b.vx * dt; b.y += b.vy * dt;
      let hit = false;
      if (b.y < -10 || b.x < -10 || b.x > W + 10) hit = true;
      else {
        for (const e of this.enemies) {
          if (e.hp > 0 && circleHit(b.x, b.y, 3, e.x, e.y, e.r)) { this.damageEnemy(e, 1); hit = true; break; }
        }
        const bo = this.boss;
        if (!hit && bo && bo.ready && bo.hp > 0 && circleHit(b.x, b.y, 3, bo.x, bo.y, bo.r)) {
          this.damageBoss(1); hit = true;
          if (this.rand() < 0.3) this.sparkle(b.x, b.y, 1, '#ffffff');
        }
      }
      if (hit) swapRemove(this.pbullets, i);
    }

    // 적
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      this.updateEnemy(e, dt);
      if (e.hp <= 0 || e.y > H + 40 || e.y < -120 || e.x < -60 || e.x > W + 60) { swapRemove(this.enemies, i); continue; }
      if (p.invuln <= 0 && circleHit(p.x, p.y, this.d.hitR + 4, e.x, e.y, e.r * 0.6)) this.hurt();
      if (this.result) return;
    }

    // 보스
    if (this.boss) this.updateBoss(dt);
    if (this.result) return;

    // 적 탄
    for (let i = this.ebullets.length - 1; i >= 0; i--) {
      const b = this.ebullets[i];
      b.x += b.vx * dt; b.y += b.vy * dt;
      if (b.y > H + 12 || b.y < -40 || b.x < -12 || b.x > W + 12) { swapRemove(this.ebullets, i); continue; }
      if (p.invuln <= 0 && circleHit(p.x, p.y, this.d.hitR, b.x, b.y, b.r)) {
        swapRemove(this.ebullets, i);
        this.hurt();
        break;   // hurt()가 탄 목록을 새로 만들므로 이번 단계는 여기서 끝
      }
    }
    if (this.result) return;   // 마지막 하트를 잃은 단계에선 아이템·점수 처리 안 함

    // 아이템
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      const dx = p.x - it.x, dy = p.y - it.y, dist = Math.hypot(dx, dy);
      if (dist < 70) { it.x += (dx / dist) * 220 * dt; it.y += (dy / dist) * 220 * dt; }
      else it.y += ITEM_SPEED * dt;
      it.age += dt;
      if (dist < 20) { this.pickup(it); swapRemove(this.items, i); continue; }
      if (it.y > H + 20) swapRemove(this.items, i);
    }

    // 효과
    for (let i = this.parts.length - 1; i >= 0; i--) {
      const q = this.parts[i];
      q.x += q.vx * dt; q.y += q.vy * dt; q.vy += 120 * dt; q.life -= dt;
      if (q.life <= 0) swapRemove(this.parts, i);
    }
    for (let i = this.texts.length - 1; i >= 0; i--) {
      const q = this.texts[i];
      q.y -= 30 * dt; q.life -= dt;
      if (q.life <= 0) swapRemove(this.texts, i);
    }
  }

  spawnEnemy(w) {
    const def = ENEMY[w.kind];
    const hp = Math.max(1, Math.round(def.hp * this.d.enemyHpMul));
    this.enemies.push({
      kind: w.kind, def, x: w.x, y: -24, x0: w.x, ty: w.y ?? 0, dir: w.dir || 0,
      hp, maxHp: hp, r: def.r, age: 0, stay: 0,
      fireT: def.fire ? 1.0 + this.rand() * def.fire.every : 0, hitT: 0,
    });
  }

  updateEnemy(e, dt) {
    const def = e.def;
    e.age += dt;
    e.hitT = Math.max(0, e.hitT - dt);
    switch (def.move) {
      case 'straight': e.y += def.speed * dt; break;
      case 'wave': e.y += def.speed * dt; e.x = e.x0 + Math.sin(e.age * 2.2) * 55; break;
      case 'dive': e.x += e.dir * def.speed * 0.55 * dt; e.y += def.speed * 0.75 * dt; break;
      case 'stop':
        if (e.stay === 0 && e.y < e.ty) e.y += def.speed * 1.6 * dt;
        else { e.stay += dt; if (e.stay > 6) e.y -= def.speed * 1.2 * dt; else e.x += Math.sin(e.age * 1.5) * 12 * dt; }
        break;
    }
    if (def.fire && e.y > 10 && e.y < H * 0.62 && e.age > 1.0) {
      e.fireT -= dt;
      if (e.fireT <= 0) {
        e.fireT += def.fire.every * (this.diffKey === 'easy' ? 1.35 : 1);
        this.shoot(e.x, e.y + 8, def.fire.kind, def.fire.n);
      }
    }
  }

  spawnBoss() {
    const def = this.bossDef;
    const cut = Math.min(0.45, 0.15 * this.retries);
    const hp = Math.round(def.hp * this.d.bossHpMul * (1 - cut));
    this.boss = { def, x: W / 2, y: -80, r: def.r, hp, maxHp: hp, ready: false, age: 0, pat: 0, patT: 1.2, sub: null, hitT: 0, phase2: false };
    this.sfx('boss');
  }

  updateBoss(dt) {
    const bo = this.boss;
    bo.age += dt;
    bo.hitT = Math.max(0, bo.hitT - dt);
    if (bo.hp <= 0) return;
    if (!bo.ready) {
      bo.y += 90 * dt;
      if (bo.y >= 130) { bo.y = 130; bo.ready = true; }
      return;
    }
    bo.x = W / 2 + Math.sin(bo.age * 0.7) * 95;
    bo.y = 130 + Math.sin(bo.age * 1.3) * 14;
    if (!bo.phase2 && bo.hp < bo.maxHp * 0.5) {
      bo.phase2 = true; bo.pat = 0; bo.patT = 1.0;
      this.flash = 0.25; this.sfx('warn');
      this.ebullets.length = 0;
    }
    const list = bo.phase2 ? bo.def.p2 : bo.def.p1;
    if (bo.sub) {
      bo.sub.t -= dt;
      bo.sub.tick -= dt;
      if (bo.sub.tick <= 0) {
        bo.sub.tick += bo.sub.every;
        bo.sub.fn();
      }
      if (bo.sub.t <= 0) bo.sub = null;
    }
    bo.patT -= dt;
    if (bo.patT <= 0 && !bo.sub) {
      const name = list[bo.pat % list.length];
      bo.pat++;
      bo.patT = (this.diffKey === 'easy' ? 2.3 : 1.6) - (bo.phase2 ? 0.2 : 0);
      this.bossPattern(name);
    }
    const p = this.player;
    if (p.invuln <= 0 && circleHit(p.x, p.y, this.d.hitR + 4, bo.x, bo.y, bo.r * 0.7)) this.hurt();
  }

  bossPattern(name) {
    const bo = this.boss;
    const ox = () => bo.x, oy = () => bo.y + bo.r * 0.6;
    if (name === 'fan') this.shoot(ox(), oy(), 'fan', 9);
    else if (name === 'ring') this.shoot(ox(), oy() - 10, 'ring', 22);
    else if (name === 'aim') {
      let k = 0;
      bo.sub = { t: 0.75, every: 0.25, tick: 0, fn: () => { this.shoot(ox(), oy(), 'aim', 3, 0.9 + 0.1 * k++); } };
    } else if (name === 'spiral') {
      let a = this.rand() * Math.PI;
      const arms = bulletCount(this.diffKey, 4);
      bo.sub = { t: 1.4, every: 0.12, tick: 0, fn: () => {
        for (let k = 0; k < arms; k++) this.addEB(ox(), oy() - 10, a + (k * Math.PI * 2) / arms, 0.8);
        a += 0.32;
      } };
    } else if (name === 'rain') {
      const n = bulletCount(this.diffKey, 12);
      for (let k = 0; k < n; k++) {
        const x = 20 + this.rand() * (W - 40);
        this.ebullets.push({ x, y: -10 - this.rand() * 80, vx: 0, vy: bulletSpeed(this.diffKey, this.stage) * 0.75, r: 5, c: 2 });
      }
    }
  }

  /** 탄 쏘기: kind aim/fan/ring, base = 어려움 기준 개수 */
  shoot(x, y, kind, base, spdMul = 1) {
    const n = bulletCount(this.diffKey, base);
    const p = this.player;
    const toP = Math.atan2(p.y - y, p.x - x); // 플레이어 쪽 각
    if (kind === 'aim') {
      const spread = 0.16;
      for (let k = 0; k < n; k++) this.addEB(x, y, toP + (k - (n - 1) / 2) * spread, spdMul, 0);
    } else if (kind === 'fan') {
      const arc = 1.7;
      for (let k = 0; k < n; k++) {
        const a = Math.PI / 2 + (n === 1 ? 0 : (k / (n - 1) - 0.5) * arc);
        this.addEB(x, y, a, spdMul * 0.9, 1);
      }
    } else if (kind === 'ring') {
      const off = this.rand() * Math.PI;
      for (let k = 0; k < n; k++) this.addEB(x, y, off + (k / n) * Math.PI * 2, spdMul * 0.75, 2);
    }
    this.sfx('eshot');
  }

  /** 각 a(라디안, 0=오른쪽, π/2=아래)로 적 탄 하나 */
  addEB(x, y, a, spdMul = 1, c = 0) {
    const s = bulletSpeed(this.diffKey, this.stage) * spdMul;
    this.ebullets.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, r: 5, c });
  }

  damageEnemy(e, dmg) {
    if (e.hp <= 0) return;
    e.hp -= dmg;
    e.hitT = 0.08;
    if (e.hp <= 0) {
      this.kills++;
      this.score += e.def.score;
      this.pop(e.x, e.y, e.def.score);
      this.dropFor(e.x, e.y);
      this.sfx('pop');
    }
  }

  damageBoss(dmg) {
    const bo = this.boss;
    if (!bo || bo.hp <= 0) return;
    bo.hp -= dmg;
    bo.hitT = 0.06;
    if (bo.hp <= 0) {
      bo.hp = 0;
      this.score += SCORE.boss;
      this.ebullets.length = 0;
      for (let k = 0; k < 6; k++) this.pop(bo.x + (this.rand() - 0.5) * 80, bo.y + (this.rand() - 0.5) * 60, 0);
      this.texts.push({ x: bo.x, y: bo.y, s: '+' + SCORE.boss, life: 2, big: true });
      this.phase = 'won'; this.phaseT = 0;
      this.player.invuln = 99;
      this.sfx('win');
      this.vib(150);
    }
  }

  dropFor(x, y) {
    const k = this.kills;
    let type = null;
    if (k === 6 || k === 18) type = 'power';
    else if (k === 12 && this.d.heartItem) type = 'heart';
    else if (this.rand() < 0.08) type = ['power', 'shield', 'bomb'][Math.floor(this.rand() * 3)];
    if (type) this.items.push({ type, x, y, age: 0 });
  }

  pickup(it) {
    const p = this.player;
    if (it.type === 'power') p.power = Math.min(POWER_MAX, p.power + 1);
    else if (it.type === 'shield') p.shield = SHIELD_TIME;
    else if (it.type === 'bomb') p.bombs = Math.min(BOMB_MAX, p.bombs + 1);
    else if (it.type === 'heart' && p.hearts < this.d.hearts) p.hearts++;
    this.score += SCORE.item;
    this.texts.push({ x: it.x, y: it.y - 10, s: ITEM_TEXT[it.type], life: 1.0 });
    this.sfx('item');
  }

  hurt() {
    const p = this.player;
    if (p.invuln > 0 || this.result || this.phase === 'won') return;
    if (p.shield > 0) {
      p.shield = 0; p.invuln = 1.0;
      this.sparkle(p.x, p.y, 12, '#7fe3ff');
      this.sfx('shield');
      return;
    }
    p.hearts--;
    p.power = Math.max(1, p.power - 1);
    p.invuln = this.d.invuln;
    this.shake = 0.35;
    // 주변 탄 지워 주기(연속으로 맞지 않게)
    this.ebullets = this.ebullets.filter(b => Math.hypot(b.x - p.x, b.y - p.y) > 70);
    this.sparkle(p.x, p.y, 10, '#ff8fb1');
    this.sfx('hurt');
    this.vib(180);
    if (p.hearts <= 0) { p.hearts = 0; this.result = 'fail'; }
  }

  pop(x, y, score) {
    const cols = ['#ffe066', '#ff8fc8', '#7fe3ff', '#b6ff8f', '#ffffff'];
    for (let k = 0; k < 9; k++) {
      const a = this.rand() * Math.PI * 2, s = 50 + this.rand() * 110;
      this.parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 40, life: 0.5 + this.rand() * 0.4, c: cols[k % cols.length], shape: k % 3 === 0 ? 'heart' : 'star' });
    }
    if (score) this.texts.push({ x, y: y - 6, s: '+' + score, life: 0.8 });
  }

  sparkle(x, y, n, c) {
    for (let k = 0; k < n; k++) {
      const a = this.rand() * Math.PI * 2, s = 30 + this.rand() * 80;
      this.parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.3 + this.rand() * 0.3, c, shape: 'dot' });
    }
  }

  // ---------------- 그리기 ----------------
  draw(ctx, img, time) {
    const p = this.player;
    ctx.save();
    if (this.shake > 0) ctx.translate((Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6);
    drawBackground(ctx, this.info, this.bg, this.t);

    // 아이템
    for (const it of this.items) {
      const s = 1 + Math.sin(it.age * 6) * 0.08;
      drawImg(ctx, img['i_' + it.type], it.x, it.y, 24 * s);
    }
    // 적
    for (const e of this.enemies) {
      const wob = Math.sin(e.age * 5) * 0.06;
      drawImg(ctx, img[e.def.img], e.x, e.y, 34, wob, e.hitT > 0);
    }
    // 보스
    const bo = this.boss;
    if (bo) {
      const fading = bo.hp <= 0;
      ctx.globalAlpha = fading ? Math.max(0, 1 - this.phaseT / 1.5) : 1;
      const sz = bo.r * 2.5 * (fading ? 1 + this.phaseT * 0.3 : 1);
      drawImg(ctx, img[bo.def.img], bo.x, bo.y, sz, fading ? this.phaseT * 2 : Math.sin(bo.age * 2) * 0.04, bo.hitT > 0);
      ctx.globalAlpha = 1;
    }
    // 플레이어 탄
    ctx.fillStyle = '#fff7b0';
    for (const b of this.pbullets) {
      ctx.fillStyle = '#ffe36e'; roundRect(ctx, b.x - 2.5, b.y - 7, 5, 14, 2.5); ctx.fill();
      ctx.fillStyle = '#ffffff'; roundRect(ctx, b.x - 1, b.y - 5, 2, 9, 1); ctx.fill();
    }
    // 플레이어
    if (this.phase !== 'won' || this.phaseT < 99) {
      const blink = p.invuln > 0 && p.invuln < 50 && Math.floor(time * 16) % 2 === 0;
      if (!blink) {
        // 불꽃
        const fl = 6 + Math.sin(time * 40) * 2;
        ctx.fillStyle = '#ffb347';
        ctx.beginPath(); ctx.ellipse(p.x, p.y + 20, 4, fl, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fff1a8';
        ctx.beginPath(); ctx.ellipse(p.x, p.y + 18, 2, fl * 0.6, 0, 0, Math.PI * 2); ctx.fill();
        drawImg(ctx, img['ship' + this.ship], p.x, p.y, 40, p.tilt * 0.15);
      }
      if (p.shield > 0) {
        ctx.strokeStyle = `rgba(127,227,255,${0.5 + Math.sin(time * 8) * 0.25})`;
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(p.x, p.y, 26, 0, Math.PI * 2); ctx.stroke();
      }
      // 판정 점(맞는 곳)
      ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#ff4f8b'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(p.x, p.y + 2, this.d.hitR + 0.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
    // 적 탄
    for (const b of this.ebullets) {
      const col = EB_COL[b.c || 0];
      ctx.fillStyle = col[0];
      ctx.beginPath(); ctx.arc(b.x, b.y, b.r + 1.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = col[1];
      ctx.beginPath(); ctx.arc(b.x, b.y, b.r - 1.5, 0, Math.PI * 2); ctx.fill();
    }
    // 효과
    for (const q of this.parts) {
      ctx.globalAlpha = Math.min(1, q.life * 2);
      ctx.fillStyle = q.c;
      if (q.shape === 'heart') drawHeart(ctx, q.x, q.y, 5);
      else if (q.shape === 'star') drawStar(ctx, q.x, q.y, 4);
      else { ctx.beginPath(); ctx.arc(q.x, q.y, 2, 0, Math.PI * 2); ctx.fill(); }
    }
    ctx.globalAlpha = 1;
    ctx.textAlign = 'center';
    for (const q of this.texts) {
      ctx.globalAlpha = Math.min(1, q.life * 2);
      ctx.font = q.big ? '900 26px "Jua", "Pretendard", sans-serif' : '800 14px "Pretendard", sans-serif';
      ctx.lineWidth = 3; ctx.strokeStyle = '#2b1a4a'; ctx.strokeText(q.s, q.x, q.y);
      ctx.fillStyle = q.big ? '#ffe066' : '#ffffff'; ctx.fillText(q.s, q.x, q.y);
    }
    ctx.globalAlpha = 1;
    ctx.restore();

    if (this.flash > 0) { ctx.fillStyle = `rgba(255,255,255,${this.flash})`; ctx.fillRect(0, 0, W, H); }
    this.drawHud(ctx, img, time);
  }

  drawHud(ctx, img, time) {
    const p = this.player;
    // 위 띠
    const g = ctx.createLinearGradient(0, 0, 0, 56);
    g.addColorStop(0, 'rgba(20,10,40,0.75)'); g.addColorStop(1, 'rgba(20,10,40,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, 56);
    for (let k = 0; k < this.d.hearts; k++) {
      ctx.globalAlpha = k < p.hearts ? 1 : 0.25;
      drawImg(ctx, img.i_heart, 58 + k * 22, 20, 20);
    }
    ctx.globalAlpha = 1;
    ctx.textAlign = 'right';
    ctx.font = '900 20px "Pretendard", sans-serif';
    ctx.lineWidth = 4; ctx.strokeStyle = '#2b1a4a';
    const sc = this.score.toLocaleString('ko-KR');
    ctx.strokeText(sc, W - 12, 27); ctx.fillStyle = '#ffffff'; ctx.fillText(sc, W - 12, 27);
    ctx.textAlign = 'left';
    ctx.font = '700 12px "Pretendard", sans-serif';
    ctx.fillStyle = '#d9cfff';
    ctx.fillText(`${this.stage}판 · ${this.info.name}`, 46, 46);
    // 강화 단계
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffe066';
    ctx.fillText('P'.repeat(p.power), W - 12, 46);

    // 보스 체력
    const bo = this.boss;
    if (bo && bo.ready && bo.hp > 0) {
      const w = W - 60;
      ctx.fillStyle = 'rgba(0,0,0,0.45)'; roundRect(ctx, 30, 58, w, 10, 5); ctx.fill();
      ctx.fillStyle = bo.phase2 ? '#ff6fa8' : '#ffd36e';
      roundRect(ctx, 30, 58, Math.max(6, w * bo.hp / bo.maxHp), 10, 5); ctx.fill();
      ctx.font = '800 11px "Pretendard", sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#ffffff';
      ctx.fillText(bo.def.name, W / 2, 82);
    }
    // 경고
    if (this.phase === 'warn') {
      const a = 0.5 + Math.sin(this.phaseT * 10) * 0.5;
      ctx.fillStyle = `rgba(255,80,140,${0.25 * a})`; ctx.fillRect(0, H / 2 - 50, W, 100);
      ctx.textAlign = 'center';
      ctx.font = '900 34px "Jua", "Pretendard", sans-serif';
      ctx.lineWidth = 6; ctx.strokeStyle = '#2b1a4a'; ctx.strokeText('보스 등장!', W / 2, H / 2 + 4);
      ctx.fillStyle = '#ffe066'; ctx.fillText('보스 등장!', W / 2, H / 2 + 4);
      ctx.font = '700 14px "Pretendard", sans-serif'; ctx.fillStyle = '#ffffff';
      ctx.fillText(this.bossDef.name, W / 2, H / 2 + 32);
    }
    if (this.phase === 'won' && !this.result) {
      ctx.textAlign = 'center';
      ctx.font = '900 36px "Jua", "Pretendard", sans-serif';
      ctx.lineWidth = 6; ctx.strokeStyle = '#2b1a4a'; ctx.strokeText('잘했어요!', W / 2, H / 2);
      ctx.fillStyle = '#ffe066'; ctx.fillText('잘했어요!', W / 2, H / 2);
    }
    if (this.t < 2.2 && this.phase === 'waves') {
      ctx.globalAlpha = Math.min(1, (2.2 - this.t) * 1.5);
      ctx.textAlign = 'center';
      ctx.font = '900 34px "Jua", "Pretendard", sans-serif';
      ctx.lineWidth = 6; ctx.strokeStyle = '#2b1a4a';
      const s = `${this.stage}판 출발!`;
      ctx.strokeText(s, W / 2, H / 2 - 40); ctx.fillStyle = '#ffffff'; ctx.fillText(s, W / 2, H / 2 - 40);
      ctx.globalAlpha = 1;
    }
  }
}

const ITEM_TEXT = { power: '총알 강화!', shield: '방패!', bomb: '폭탄 +1', heart: '하트 +1' };
const EB_COL = [['#ff4f8b', '#ffe0ec'], ['#ffb02e', '#fff3c4'], ['#a46bff', '#efe2ff']];

function swapRemove(arr, i) { arr[i] = arr[arr.length - 1]; arr.pop(); }

function makeStars(r) {
  const s = [];
  for (let k = 0; k < 70; k++) {
    const layer = k % 3;
    s.push({ x: r() * W, y: r() * H, v: [18, 40, 80][layer], z: layer, tw: r() * 6 });
  }
  return s;
}

export function drawBackground(ctx, info, stars, t) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, info.sky[0]); g.addColorStop(1, info.sky[1]);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // 성운
  for (let k = 0; k < 3; k++) {
    const y = ((t * 12 + k * 260) % (H + 300)) - 150;
    const x = [80, 280, 170][k];
    const rg = ctx.createRadialGradient(x, y, 0, x, y, 140);
    rg.addColorStop(0, hexA(info.neb, 0.22)); rg.addColorStop(1, hexA(info.neb, 0));
    ctx.fillStyle = rg; ctx.fillRect(x - 140, y - 140, 280, 280);
  }
  for (const s of stars) {
    const a = 0.45 + 0.35 * Math.sin(t * 3 + s.tw) + s.z * 0.1;
    ctx.fillStyle = `rgba(255,255,255,${Math.max(0.15, Math.min(1, a))})`;
    const sz = s.z === 2 ? 2 : 1.2;
    ctx.fillRect(s.x, s.y, sz, sz * (s.z === 2 ? 2.5 : 1));
  }
}

function hexA(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
}

export function drawImg(ctx, im, x, y, size, rot = 0, white = false) {
  if (!im || !im.width) {
    ctx.fillStyle = '#ff8fc8'; ctx.beginPath(); ctx.arc(x, y, size / 2.6, 0, Math.PI * 2); ctx.fill();
    return;
  }
  ctx.save();
  ctx.translate(x, y);
  if (rot) ctx.rotate(rot);
  ctx.drawImage(white && im.white ? im.white : im, -size / 2, -size / 2, size, size);
  ctx.restore();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

function drawStar(ctx, x, y, r) {
  ctx.beginPath();
  for (let k = 0; k < 10; k++) {
    const rr = k % 2 ? r * 0.45 : r, a = -Math.PI / 2 + k * Math.PI / 5;
    ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  ctx.closePath(); ctx.fill();
}

function drawHeart(ctx, x, y, s) {
  ctx.beginPath();
  ctx.moveTo(x, y + s * 0.8);
  ctx.bezierCurveTo(x - s * 1.4, y - s * 0.2, x - s * 0.6, y - s * 1.2, x, y - s * 0.4);
  ctx.bezierCurveTo(x + s * 0.6, y - s * 1.2, x + s * 1.4, y - s * 0.2, x, y + s * 0.8);
  ctx.fill();
}
