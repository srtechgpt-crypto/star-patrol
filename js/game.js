// 별빛 순찰대 — 한 판 진행 (계산 + 그리기). 화면(DOM)은 모른다.
import {
  W, H, DIFF, SCORE, COIN, POWER_MAX, BOMB_MAX, SHIELD_TIME,
  bulletSpeed, bulletCount, stageHpMul, circleHit, clampPlayer, shotPattern, stageBonus, upgradeStats, rng,
} from './core.js';
import { V3, v3BossHp, v3Init, v3Waves, v3Update, lookUpdate, v3Shot, v3Hit, v3Burst, v3Bomb, v3Ready, drawSceneV3, drawFallbackV3, drawBannerV3 } from './v3.js';
import { ENEMY, BOSS, BOSS_ALL, STAGE_INFO, ENDLESS_INFO, buildWaves, endlessFormation } from './stages.js';

const PB_SPEED = 520;     // 플레이어 탄 속도
const ITEM_SPEED = 60;
const ENDLESS_BOSS_EVERY = 75;   // 끝없는 순찰: 앞 보스를 이긴 뒤 이만큼 지나면 다음 보스
const ENDLESS_LEVEL_EVERY = 30;
const ENDLESS_LEVEL_MAX = 25;

/**
 * opts: { diff:'easy'|'normal'|'hard', stage:1..12, endless:bool, up:{강화 단계}, ship:0..5,
 *         retries, seed, tut:bool(첫 판 도움말), hooks:{sfx(name), vibrate(ms)} }
 */
export class Game {
  constructor(opts) {
    this.diffKey = opts.diff;
    this.d = DIFF[opts.diff];
    this.endless = !!opts.endless;
    this.stage = this.endless ? 0 : opts.stage;
    this.info = this.endless ? ENDLESS_INFO : STAGE_INFO[opts.stage - 1];
    this.bossDef = this.endless ? BOSS_ALL[0] : BOSS[opts.stage - 1];
    this.hooks = opts.hooks || {};
    const seed = opts.seed ?? (Date.now() & 0xffff);
    this.rand = rng(seed);
    // look = 새 모습(효과·배경, 계산에 영향 없음), v3 = 새 놀거리 계산(판에만, 끝없는 순찰은 예전 계산 그대로)
    this.look = this.info.v3 !== undefined && opts.v3 !== false ? v3Init(seed, this.stage) : null;
    this.v3 = this.info.v3 ? this.look : null;
    this.retries = opts.retries || 0;
    this.score = 0;
    this.ship = opts.ship || 0;
    this.tut = !!opts.tut;
    const st = upgradeStats(opts.up, opts.diff);
    this.maxHearts = st.hearts;
    this.dmg = st.dmg;
    this.fireGap = st.fireGap;
    this.magnet = st.magnet;
    this.player = {
      x: W / 2, y: H - 90,
      hearts: st.hearts, power: st.power, bombs: st.bombs,
      invuln: 1.5, shield: 0, fire: 0, tilt: 0,
    };
    // 시험용 덮어쓰기(게임 화면에서는 쓰지 않음)
    if (opts.hearts != null) { this.player.hearts = opts.hearts; this.maxHearts = Math.max(this.maxHearts, opts.hearts); }
    if (opts.bombs != null) this.player.bombs = opts.bombs;
    if (opts.power != null) this.player.power = opts.power;
    this.waves = this.endless ? [] : buildWaves(opts.stage, opts.diff);
    if (this.v3) this.waves = v3Waves(this.waves);
    this.waveIdx = 0;
    this.nextForm = 1.5;    // 끝없는 순찰: 다음 무리 시각
    this.bossTimer = 0;     // 끝없는 순찰: 보스 없는 시간
    this.bossN = 0;         // 끝없는 순찰: 지금까지 나온 보스 수
    this.level = 0;
    this.t = 0;
    this.phase = 'waves';   // waves → warn → boss → won(판) / waves로 되돌아감(끝없는 순찰)
    this.phaseT = 0;
    this.enemies = [];
    this.pbullets = [];
    this.ebullets = [];
    this.lasers = [];
    this.items = [];
    this.parts = [];
    this.texts = [];
    this.boss = null;
    this.dying = null;      // 터지는 중인 보스(그리기만)
    this.kills = 0;
    this.powerAt = [10, 28, 46];
    this.coins = 0;         // 이번 판에 주운 별조각
    this.hits = 0;          // 하트를 잃은 횟수
    this.bombsUsed = 0;
    this.bossKills = 0;
    this.result = null;     // 'clear' | 'fail'
    this.flash = 0;
    this.shake = 0;
    this.hurtT = 0;
    this.bombCool = 0;
    this.bg = makeStars(this.rand);
    this.planets = makePlanets(this.info, this.rand);
  }

  sfx(n) { this.hooks.sfx && this.hooks.sfx(n); }
  vib(ms) { this.hooks.vibrate && this.hooks.vibrate(ms); }

  /** 지금 적 탄 속도 */
  bs() {
    if (!this.endless) return bulletSpeed(this.diffKey, this.stage);
    return bulletSpeed(this.diffKey, 3, Math.min(1.6, 1 + 0.04 * this.level));
  }
  /** 지금 적 체력 배수 */
  hpMul() {
    if (!this.endless) return this.d.enemyHpMul * stageHpMul(this.stage);
    return this.d.enemyHpMul * (1 + 0.12 * this.level);
  }

  /** 판 결과 요약(기록 반영용). 점수는 성공이면 남은 하트 보너스 포함 */
  summary() {
    // 보스를 이긴 순간 성공이 확정된다(축하 연출 중에 그만둬도 성공으로 기록)
    const clear = this.result === 'clear' || (!this.endless && this.phase === 'won');
    return {
      clear, score: this.score + (clear ? stageBonus(this.player.hearts) : 0), bonus: clear ? stageBonus(this.player.hearts) : 0,
      hits: this.hits, retries: this.retries, picked: this.coins, kills: this.kills,
      boss: this.bossKills > 0, bosses: this.bossKills, bombsUsed: this.bombsUsed, time: this.t,
    };
  }

  /** 손가락이 움직인 만큼 기체 이동 */
  move(dx, dy) {
    const p = this.player;
    [p.x, p.y] = clampPlayer(p.x + dx, p.y + dy);
    p.tilt = Math.max(-1, Math.min(1, p.tilt + dx * 0.08));
  }

  useBomb() {
    const p = this.player;
    if (this.result || p.bombs <= 0 || this.bombCool > 0 || this.phase === 'won') return false;
    p.bombs--;
    this.bombsUsed++;
    this.bombCool = 1.0;
    p.invuln = Math.max(p.invuln, 1.2);
    for (const b of this.ebullets) this.sparkle(b.x, b.y, 2, '#fff6a8');
    this.ebullets.length = 0;
    this.lasers.length = 0;
    for (const e of this.enemies.slice()) this.damageEnemy(e, 20, true);
    if (this.boss && this.boss.ready) this.damageBoss(30);
    if (this.v3) v3Bomb(this);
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
    this.hurtT = Math.max(0, this.hurtT - dt);
    for (const s of this.bg) { s.y += s.v * dt; if (s.y > H) { s.y -= H; s.x = this.rand() * W; } }
    for (const q of this.planets) {
      q.y += q.v * dt;
      if (q.y > H + q.size) { q.y = -q.size - this.rand() * 300; q.x = 40 + this.rand() * (W - 80); }
    }
    if (this.dying) {
      const dy = this.dying;
      dy.t += dt;
      dy.pop -= dt;
      if (dy.pop <= 0 && dy.t < 1.3) {
        dy.pop = 0.14;
        this.pop(dy.x + (this.rand() - 0.5) * dy.r * 2, dy.y + (this.rand() - 0.5) * dy.r * 1.6, 0);
        if (this.look) v3Burst(this, dy.x + (this.look.rand() - 0.5) * 100, dy.y + (this.look.rand() - 0.5) * 80, 1.3);
        this.sfx('pop');
      }
      if (dy.t >= 1.6) this.dying = null;
    }

    // 단계
    if (this.phase === 'waves') {
      if (this.endless) this.updateEndlessWaves(dt);
      else {
        while (this.waveIdx < this.waves.length && this.waves[this.waveIdx].t <= this.t) {
          this.spawnEnemy(this.waves[this.waveIdx++]);
        }
        if (this.t >= this.d.stageTime && (this.enemies.length === 0 || this.t >= this.d.stageTime + 4)) {
          this.phase = 'warn'; this.phaseT = 0; this.sfx('warn');
        }
      }
    } else if (this.phase === 'warn') {
      if (this.phaseT >= 2.2) { this.phase = 'boss'; this.phaseT = 0; this.spawnBoss(); }
    } else if (this.phase === 'won') {
      if (this.phaseT >= 2.4) { this.result = 'clear'; return; }
    }

    // 자동 발사
    p.fire -= dt;
    if (p.fire <= 0 && this.phase !== 'won') {
      p.fire += this.fireGap;
      for (const s of shotPattern(p.power)) {
        this.pbullets.push({ x: p.x + s.dx, y: p.y - 14, vx: Math.sin(s.a) * PB_SPEED, vy: -Math.cos(s.a) * PB_SPEED });
      }
      this.sfx('shot');
      if (this.look) v3Shot(this);
    }
    if (this.look) lookUpdate(this, dt);
    if (this.v3) { v3Update(this, dt); if (this.result) return; }

    // 플레이어 탄
    for (let i = this.pbullets.length - 1; i >= 0; i--) {
      const b = this.pbullets[i];
      b.x += b.vx * dt; b.y += b.vy * dt;
      let hit = false;
      if (b.y < -10 || b.x < -10 || b.x > W + 10) hit = true;
      else {
        for (const e of this.enemies) {
          if (e.hp > 0 && !e.faded && circleHit(b.x, b.y, 3, e.x, e.y, this.v3 ? e.r * V3.hitMul : e.r)) {
            if (this.look) v3Hit(this, b.x, b.y);
            this.damageEnemy(e, b.m ? this.dmg * b.m : this.dmg); hit = true; break;
          }
        }
        const bo = this.boss;
        if (!hit && bo && bo.ready && bo.hp > 0 && circleHit(b.x, b.y, 3, bo.x, bo.y, this.v3 ? V3.bossHit : bo.r)) {
          if (this.look) v3Hit(this, b.x, b.y);
          this.damageBoss(b.m ? this.dmg * b.m : this.dmg); hit = true;
          if (this.rand() < 0.3) this.sparkle(b.x, b.y, 1, '#ffffff');
        }
      }
      if (hit) swapRemove(this.pbullets, i);
    }

    // 적 (터지며 새 적이 생길 수 있어 뒤에서부터)
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (e.hp <= 0) { swapRemove(this.enemies, i); continue; }   // 이미 터진 적은 움직이거나 쏘지 않는다
      this.updateEnemy(e, dt);
      if (e.hp <= 0 || e.y > H + 40 || e.y < -120 || e.x < -70 || e.x > W + 70) { swapRemove(this.enemies, i); continue; }
      if (p.invuln <= 0 && !e.faded && circleHit(p.x, p.y, this.d.hitR + 4, e.x, e.y, e.r * 0.6)) this.hurt();
      if (this.result) return;
    }

    // 보스
    if (this.boss) this.updateBoss(dt);
    if (this.result) return;

    // 빛기둥
    for (let i = this.lasers.length - 1; i >= 0; i--) {
      const l = this.lasers[i];
      if (l.warn > 0) { l.warn -= dt; if (l.warn <= 0) this.sfx('laser'); }
      else {
        l.on -= dt;
        if (l.on <= 0) { swapRemove(this.lasers, i); continue; }
        if (p.invuln <= 0 && Math.abs(p.x - l.x) < l.w / 2 + this.d.hitR) this.hurt();
        if (this.result) return;
      }
    }

    // 적 탄
    const px = p.x, py = p.y;
    for (let i = this.ebullets.length - 1; i >= 0; i--) {
      const b = this.ebullets[i];
      if (b.home > 0) {
        // 따라오는 탄: 플레이어 쪽으로 천천히 방향을 튼다
        b.home -= dt;
        const sp = Math.hypot(b.vx, b.vy) || 1;
        let a = Math.atan2(b.vy, b.vx);
        let da = Math.atan2(py - b.y, px - b.x) - a;
        while (da > Math.PI) da -= Math.PI * 2;
        while (da < -Math.PI) da += Math.PI * 2;
        a += Math.max(-1.6 * dt, Math.min(1.6 * dt, da));
        b.vx = Math.cos(a) * sp; b.vy = Math.sin(a) * sp;
      }
      if (b.life !== undefined) { b.life -= dt; if (b.life <= 0) { swapRemove(this.ebullets, i); continue; } }
      b.x += b.vx * dt; b.y += b.vy * dt;
      if (b.y > H + 12 || b.y < -90 || b.x < -12 || b.x > W + 12) { swapRemove(this.ebullets, i); continue; }
      if (p.invuln <= 0 && circleHit(p.x, p.y, this.d.hitR, b.x, b.y, b.r)) {
        swapRemove(this.ebullets, i);
        this.hurt();
        break;   // hurt()가 탄 목록을 새로 만들므로 이번 단계는 여기서 끝
      }
    }
    if (this.result) return;   // 마지막 하트를 잃은 단계에선 아이템·점수 처리 안 함

    // 아이템
    const pull = this.phase === 'won' ? 9999 : this.magnet;
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      const dx = p.x - it.x, dy = p.y - it.y, dist = Math.hypot(dx, dy) || 1;
      if (dist < pull) { const v = pull > 999 ? 420 : 240; it.x += (dx / dist) * v * dt; it.y += (dy / dist) * v * dt; }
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

  updateEndlessWaves(dt) {
    this.level = Math.min(ENDLESS_LEVEL_MAX, Math.floor(this.t / ENDLESS_LEVEL_EVERY));
    this.bossTimer += dt;
    // 예약된 등장
    while (this.waveIdx < this.waves.length && this.waves[this.waveIdx].t <= this.t) this.spawnEnemy(this.waves[this.waveIdx++]);
    if (this.waveIdx >= this.waves.length && this.waves.length) { this.waves.length = 0; this.waveIdx = 0; }
    if (this.bossTimer >= ENDLESS_BOSS_EVERY) {
      if (this.waveIdx >= this.waves.length && (this.enemies.length === 0 || this.bossTimer >= ENDLESS_BOSS_EVERY + 4)) {
        this.bossDef = BOSS_ALL[this.bossN % BOSS_ALL.length];
        this.phase = 'warn'; this.phaseT = 0; this.sfx('warn');
      }
      return;
    }
    if (this.t >= this.nextForm && this.enemies.length < 36) {
      const f = endlessFormation(this.t, this.level, this.rand, this.diffKey);
      f.sort((a, b) => a.t - b.t);
      // 지금 표를 다 쓴 뒤에만 새 표를 넣는다
      if (this.waveIdx >= this.waves.length) { this.waves = f; this.waveIdx = 0; }
      this.nextForm = this.t + Math.max(1.2, this.d.gap - 0.05 * this.level) * (0.85 + this.rand() * 0.3);
    }
  }

  /** w: {kind, x, y?, dir?, at?:{x,y}} — at이 있으면 그 자리에서 바로 나타남(쪼개진 적·졸개) */
  spawnEnemy(w) {
    const def = ENEMY[w.kind];
    const hp = Math.max(1, Math.round(def.hp * this.hpMul()));
    const e = {
      kind: w.kind, def, x: w.x, y: -24, x0: w.x, ty: w.y ?? 0, dir: w.dir || (this.rand() < 0.5 ? 1 : -1),
      hp, maxHp: hp, r: def.r, age: 0, stay: 0, faded: false,
      fireT: def.fire ? 1.0 + this.rand() * def.fire.every : 0, hitT: 0,
    };
    if (def.move === 'side') { e.x = e.dir > 0 ? -20 : W + 20; e.y = e.ty || 120; }
    if (w.at) { e.x = w.at.x; e.y = w.at.y; e.x0 = e.x; e.age = 1; e.stay = 0.01; }
    this.enemies.push(e);
    return e;
  }

  updateEnemy(e, dt) {
    const def = e.def;
    const p = this.player;
    e.age += dt;
    e.hitT = Math.max(0, e.hitT - dt);
    if (def.fade) e.faded = (e.age % 3.2) > 2.0;
    switch (def.move) {
      case 'straight': e.y += def.speed * dt; break;
      case 'wave': e.y += def.speed * dt; e.x = e.x0 + Math.sin(e.age * 2.2) * 55; break;
      case 'dive': e.x += e.dir * def.speed * 0.55 * dt; e.y += def.speed * 0.75 * dt; break;
      case 'zig':
        e.y += def.speed * dt; e.x += e.dir * 120 * dt;
        if (e.x < 30) { e.x = 30; e.dir = 1; } else if (e.x > W - 30) { e.x = W - 30; e.dir = -1; }
        break;
      case 'side': e.x += e.dir * def.speed * dt; e.y += 10 * dt; break;
      case 'chase': {
        e.y += def.speed * dt;
        const dx = p.x - e.x;
        if (Math.abs(dx) > 4 && e.y < p.y - 40) e.x += Math.sign(dx) * 70 * dt;
        break;
      }
      case 'swoop':
        e.y += def.speed * 0.7 * dt;
        e.x += e.dir * def.speed * 0.9 * Math.cos(e.age * 1.7) * dt;
        break;
      case 'stop':
        if (e.stay === 0 && e.y < e.ty) e.y += def.speed * 1.6 * dt;
        else { e.stay += dt; if (e.stay > 6) e.y -= def.speed * 1.2 * dt; else e.x += Math.sin(e.age * 1.5) * 12 * dt; }
        break;
    }
    if (def.fire && !e.faded && e.y > 10 && e.y < H * 0.62 && e.x > 8 && e.x < W - 8 && e.age > 1.0) {
      e.fireT -= dt;
      if (e.fireT <= 0) {
        e.fireT += def.fire.every * (this.diffKey === 'easy' ? 1.35 : this.diffKey === 'normal' ? 1.15 : 1);
        this.shoot(e.x, e.y + 8, def.fire.kind, def.fire.n);
      }
    }
  }

  spawnBoss() {
    const def = this.bossDef;
    let hp;
    if (this.endless) hp = Math.round(300 * (1 + 0.35 * this.bossN) * this.d.bossHpMul);
    else {
      const cut = Math.min(0.45, 0.15 * this.retries);
      hp = Math.round(def.hp * this.d.bossHpMul * (1 - cut) * (this.v3 ? v3BossHp(this.diffKey, this.stage) : 1));
    }
    this.boss = { def, x: W / 2, y: -80, r: def.r, hp, maxHp: hp, ready: false, age: 0, pat: 0, patT: 1.2, sub: null, hitT: 0, stage: 1 };
    this.sfx('boss');
  }

  updateBoss(dt) {
    const bo = this.boss;
    bo.age += dt;
    bo.hitT = Math.max(0, bo.hitT - dt);
    if (bo.hp <= 0) return;
    const by = this.v3 ? V3.bossY : 130;   // 새 그림은 커서 체력 막대에 안 가리게 조금 아래
    if (!bo.ready) {
      bo.y += 90 * dt;
      if (bo.y >= by) { bo.y = by; bo.ready = true; }
      return;
    }
    bo.x = W / 2 + Math.sin(bo.age * 0.7) * 95;
    bo.y = by + Math.sin(bo.age * 1.3) * 14;
    // 단계 바뀜: 2단계 보스는 절반, 3단계 보스는 2/3·1/3
    const steps = bo.def.p3 ? 3 : 2;
    const want = Math.min(steps, 1 + Math.floor((1 - bo.hp / bo.maxHp) * steps));
    if (want > bo.stage) {
      bo.stage = want; bo.pat = 0; bo.patT = 1.0; bo.sub = null;
      this.flash = 0.25; this.sfx('warn');
      this.ebullets.length = 0;
      this.lasers.length = 0;
    }
    const list = bo.stage === 3 ? bo.def.p3 : bo.stage === 2 ? bo.def.p2 : bo.def.p1;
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
      bo.patT = (this.diffKey === 'easy' ? 2.3 : this.diffKey === 'normal' ? 1.9 : 1.6) - (bo.stage > 1 ? 0.2 : 0);
      this.bossPattern(name);
      bo.atkAt = bo.age;      // 공격 동작 그림용
    }
    const p = this.player;
    if (p.invuln <= 0 && circleHit(p.x, p.y, this.d.hitR + 4, bo.x, bo.y, bo.r * 0.7)) this.hurt();
  }

  bossPattern(name) {
    const bo = this.boss;
    const p = this.player;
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
        this.ebullets.push({ x, y: -10 - this.rand() * 80, vx: 0, vy: this.bs() * 0.75, r: 5, c: 2 });
      }
    } else if (name === 'laser') {
      // 빛기둥: 경고선 0.9초 뒤 0.7초 동안. 첫 기둥은 플레이어 자리, 나머지는 아무 데나
      const n = this.diffKey === 'easy' ? 1 : this.diffKey === 'normal' ? 2 : 3;
      for (let k = 0; k < n; k++) {
        const x = k === 0 ? p.x : 30 + this.rand() * (W - 60);
        this.lasers.push({ x, w: 30, warn: 1.0 + k * 0.25, on: 0.7 });
      }
      this.sfx('warn');
    } else if (name === 'wall') {
      // 탄 벽: 가로 한 줄, 틈 하나(플레이어에게서 너무 멀지 않게)
      const gap = this.diffKey === 'easy' ? 130 : this.diffKey === 'normal' ? 104 : 84;
      const cx = Math.max(gap / 2 + 10, Math.min(W - gap / 2 - 10, p.x + (this.rand() - 0.5) * 220));
      for (let x = 10; x <= W - 10; x += 22) {
        if (Math.abs(x - cx) < gap / 2) continue;
        this.ebullets.push({ x, y: bo.y + bo.r, vx: 0, vy: this.bs() * 0.5, r: 5, c: 1 });
      }
      this.sfx('eshot');
    } else if (name === 'minion') {
      const n = this.diffKey === 'hard' ? 3 : 2;
      for (let k = 0; k < n; k++) {
        const x = Math.max(30, Math.min(W - 30, bo.x + (k - (n - 1) / 2) * 70));
        this.spawnEnemy({ kind: bo.def.minion || 'balloon', x, y: bo.y + 60, at: { x, y: bo.y + 30 } });
      }
      this.sfx('boss');
    } else if (name === 'homing') {
      const n = bulletCount(this.diffKey, 4);
      for (let k = 0; k < n; k++) {
        const a = Math.PI / 2 + (k - (n - 1) / 2) * 0.7;
        const s = this.bs() * 0.55;
        this.ebullets.push({ x: ox(), y: oy(), vx: Math.cos(a) * s, vy: Math.sin(a) * s, r: 6, c: 3, home: 3.0, life: 6.0 });
      }
      this.sfx('eshot');
    }
  }

  /** 탄 쏘기: kind aim/fan/ring/down, base = 어려움 기준 개수 */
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
    } else if (kind === 'down') {
      this.addEB(x, y, Math.PI / 2, spdMul * 0.8, 1);
    }
    this.sfx('eshot');
  }

  /** 각 a(라디안, 0=오른쪽, π/2=아래)로 적 탄 하나 */
  addEB(x, y, a, spdMul = 1, c = 0) {
    const s = this.bs() * spdMul;
    this.ebullets.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, r: 5, c });
  }

  /** byBomb: 폭탄으로 터진 적은 탄을 남기지 않는다 */
  damageEnemy(e, dmg, byBomb = false) {
    if (e.hp <= 0) return;
    e.hp -= dmg;
    e.hitT = 0.08;
    if (e.hp <= 0) {
      this.kills++;
      this.score += e.def.score;
      this.pop(e.x, e.y, e.def.score);
      if (this.look) v3Burst(this, e.x, e.y);
      this.dropFor(e);
      if (e.def.split) {
        for (const s of [-1, 1]) this.spawnEnemy({ kind: e.def.split, x: e.x + s * 14, dir: s, at: { x: e.x + s * 14, y: e.y } });
      }
      if (e.def.boom && !byBomb) this.shoot(e.x, e.y, 'ring', e.def.boom, 0.8);
      this.sfx('pop');
    }
  }

  damageBoss(dmg) {
    const bo = this.boss;
    if (!bo || bo.hp <= 0) return;
    bo.hp -= dmg;
    // 번쩍임은 짧게, 0.3초에 한 번만(계속 맞아도 보스 그림이 보이게)
    if (bo.age - (bo.lastFlash ?? -1) > 0.3) { bo.hitT = 0.04; bo.lastFlash = bo.age; }
    if (bo.hp <= 0) {
      bo.hp = 0;
      this.bossKills++;
      this.score += SCORE.boss;
      this.coins += COIN.boss;            // 보스 별조각은 줍지 않아도 받는다
      this.ebullets.length = 0;
      this.lasers.length = 0;
      for (const e of this.enemies.slice()) this.damageEnemy(e, 999, true);
      for (let k = 0; k < 6; k++) this.pop(bo.x + (this.rand() - 0.5) * 80, bo.y + (this.rand() - 0.5) * 60, 0);
      this.texts.push({ x: bo.x, y: bo.y, s: '+' + SCORE.boss, life: 2, big: true });
      this.texts.push({ x: bo.x, y: bo.y + 28, s: `별조각 +${COIN.boss}`, life: 2 });
      this.dying = { def: bo.def, x: bo.x, y: bo.y, r: bo.r, t: 0, pop: 0 };
      this.boss = null;
      this.shake = 0.5;
      this.sfx('win');
      this.vib(150);
      if (this.endless) {
        // 끝없는 순찰: 하트 하나 돌려받고 계속
        const p = this.player;
        if (p.hearts < this.maxHearts) { p.hearts++; this.texts.push({ x: p.x, y: p.y - 30, s: '하트 +1', life: 1.4 }); }
        this.bossN++;
        this.bossTimer = 0;
        this.phase = 'waves'; this.phaseT = 0;
        this.nextForm = this.t + 2.5;
      } else {
        this.phase = 'won'; this.phaseT = 0;
        this.player.invuln = 99;
      }
    }
  }

  dropFor(e) {
    const { x, y } = e;
    const k = this.kills;
    let type = null;
    // 총알 강화는 시간 기준(튼튼한 적이 많은 판에서도 같은 때에 나오게): 10·28·46초 뒤 첫 처치
    if (this.powerAt.length && this.t >= this.powerAt[0]) { this.powerAt.shift(); type = 'power'; }
    else if ((k === 12 || (this.endless && k % 40 === 0)) && this.d.heartItem) type = 'heart';
    else if (this.rand() < 0.08) type = ['power', 'shield', 'bomb'][Math.floor(this.rand() * 3)];
    if (type) this.items.push({ type, x, y, age: 0 });
    if (e.def.gem) this.items.push({ type: 'gem', x, y: y - 6, age: 0 });
    else if (this.rand() < COIN.dropRate) this.items.push({ type: 'coin', x: x + (type ? 16 : 0), y, age: 0 });
  }

  pickup(it) {
    const p = this.player;
    if (it.type === 'coin') { this.coins += 1; this.score += 10; this.sfx('coin'); return; }
    if (it.type === 'gem') {
      this.coins += COIN.gem; this.score += SCORE.item;
      this.texts.push({ x: it.x, y: it.y - 10, s: `별조각 +${COIN.gem}`, life: 1.0 });
      this.sfx('item'); return;
    }
    if (it.type === 'power') p.power = Math.min(POWER_MAX, p.power + 1);
    else if (it.type === 'shield') p.shield = SHIELD_TIME;
    else if (it.type === 'bomb') p.bombs = Math.min(BOMB_MAX, p.bombs + 1);
    else if (it.type === 'heart' && p.hearts < this.maxHearts) p.hearts++;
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
    this.hits++;
    p.power = Math.max(1, p.power - 1);
    p.invuln = this.d.invuln;
    this.shake = 0.35;
    this.hurtT = 0.5;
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
    if (this.look && v3Ready(img)) drawSceneV3(this, ctx, img, time, { drawImg, EB_COL });
    else { this.drawScene(ctx, img, time); if (this.v3) drawFallbackV3(this, ctx); }
    this.drawOver(ctx, img, time);
  }

  drawLasers(ctx, time) {
    // 빛기둥(경고·발사)
    for (const l of this.lasers) {
      if (l.warn > 0) {
        const a = 0.18 + 0.18 * Math.sin(time * 30);
        ctx.fillStyle = `rgba(255,120,160,${a})`; ctx.fillRect(l.x - l.w / 2, 0, l.w, H);
        ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.fillRect(l.x - 1, 0, 2, H);
      } else {
        const g = ctx.createLinearGradient(l.x - l.w / 2, 0, l.x + l.w / 2, 0);
        g.addColorStop(0, 'rgba(255,90,150,0)'); g.addColorStop(0.3, 'rgba(255,150,190,0.95)');
        g.addColorStop(0.5, '#ffffff'); g.addColorStop(0.7, 'rgba(255,150,190,0.95)'); g.addColorStop(1, 'rgba(255,90,150,0)');
        ctx.fillStyle = g; ctx.fillRect(l.x - l.w / 2 - 4, 0, l.w + 8, H);
      }
    }
  }

  /** 예전 모습의 전투 장면(새 단장 전인 판) */
  drawScene(ctx, img, time) {
    const p = this.player;
    drawBackground(ctx, this.info, this.bg, this.t, img, this.planets);

    this.drawLasers(ctx, time);
    // 아이템
    for (const it of this.items) {
      const s = 1 + Math.sin(it.age * 6) * 0.08;
      drawImg(ctx, img['i_' + it.type], it.x, it.y, (it.type === 'coin' ? 16 : 24) * s);
    }
    // 적
    for (const e of this.enemies) {
      const rot = e.def.spin ? e.age * 2 : Math.sin(e.age * 5) * 0.06;
      if (e.faded) ctx.globalAlpha = 0.28;
      drawImg(ctx, img[e.def.img], e.x, e.y, e.def.size || 34, rot, e.hitT > 0);
      ctx.globalAlpha = 1;
    }
    // 보스
    const bo = this.boss;
    if (bo) drawImg(ctx, img[bo.def.img], bo.x, bo.y, bo.r * 2.5, Math.sin(bo.age * 2) * 0.04, bo.hitT > 0);
    const dy = this.dying;
    if (dy) {
      ctx.globalAlpha = Math.max(0, 1 - dy.t / 1.5);
      drawImg(ctx, img[dy.def.img], dy.x, dy.y, dy.r * 2.5 * (1 + dy.t * 0.3), dy.t * 2, Math.floor(dy.t * 12) % 2 === 0);
      ctx.globalAlpha = 1;
    }
    // 플레이어 탄
    const strong = this.dmg > 1.4;
    for (const b of this.pbullets) {
      ctx.fillStyle = strong ? '#8ff0ff' : '#ffe36e'; roundRect(ctx, b.x - 2.5, b.y - 7, 5, 14, 2.5); ctx.fill();
      ctx.fillStyle = '#ffffff'; roundRect(ctx, b.x - 1, b.y - 5, 2, 9, 1); ctx.fill();
    }
    // 플레이어
    const blink = p.invuln > 0 && p.invuln < 50 && Math.floor(time * 16) % 2 === 0;
    if (!blink) {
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
    // 적 탄
    for (const b of this.ebullets) {
      const col = EB_COL[b.c || 0];
      ctx.fillStyle = col[0];
      ctx.beginPath(); ctx.arc(b.x, b.y, b.r + 1.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = col[1];
      ctx.beginPath(); ctx.arc(b.x, b.y, b.r - 1.5, 0, Math.PI * 2); ctx.fill();
    }
  }

  /** 효과·점수 글자·테두리·점수판(모든 판 공통) */
  drawOver(ctx, img, time) {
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

    if (this.hurtT > 0) {
      // 맞으면 화면 가장자리가 붉게
      const a = this.hurtT * 0.9;
      const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, H * 0.62);
      g.addColorStop(0, 'rgba(255,60,110,0)'); g.addColorStop(1, `rgba(255,60,110,${a})`);
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    }
    if (this.flash > 0) { ctx.fillStyle = `rgba(255,255,255,${this.flash})`; ctx.fillRect(0, 0, W, H); }
    this.drawHud(ctx, img, time);
  }

  drawHud(ctx, img, time) {
    const p = this.player;
    // 위 띠
    const g = ctx.createLinearGradient(0, 0, 0, 56);
    g.addColorStop(0, 'rgba(20,10,40,0.75)'); g.addColorStop(1, 'rgba(20,10,40,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, 56);
    const hw = this.maxHearts > 6 ? 17 : 22;
    for (let k = 0; k < this.maxHearts; k++) {
      ctx.globalAlpha = k < p.hearts ? 1 : 0.25;
      drawImg(ctx, img.i_heart, 58 + k * hw, 20, hw - 2);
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
    const label = this.endless
      ? `끝없는 순찰 · ${Math.floor(this.t / 60)}분 ${String(Math.floor(this.t % 60)).padStart(2, '0')}초`
      : `${this.stage}판 · ${this.info.name}`;
    ctx.fillText(label, 46, 46);
    // 별조각 · 강화 단계
    ctx.textAlign = 'right';
    drawImg(ctx, img.i_coin, W - 20, 42, 14);
    ctx.fillStyle = '#ffe066';
    ctx.fillText(String(this.coins), W - 30, 46);
    ctx.fillStyle = '#9fe8ff';
    ctx.fillText('P' + p.power, W - 30 - ctx.measureText(String(this.coins)).width - 10, 46);

    // 보스 체력
    const bo = this.boss;
    if (bo && bo.ready && bo.hp > 0) {
      const w = W - 60;
      ctx.fillStyle = 'rgba(0,0,0,0.45)'; roundRect(ctx, 30, 58, w, 10, 5); ctx.fill();
      ctx.fillStyle = bo.stage === 3 ? '#ff5a5a' : bo.stage === 2 ? '#ff6fa8' : '#ffd36e';
      roundRect(ctx, 30, 58, Math.max(6, w * bo.hp / bo.maxHp), 10, 5); ctx.fill();
      ctx.font = '800 11px "Pretendard", sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#ffffff';
      ctx.fillText(bo.def.name, W / 2, 82);
    }
    if (this.v3) drawBannerV3(this, ctx, bigText);
    // 경고
    if (this.phase === 'warn') {
      const a = 0.5 + Math.sin(this.phaseT * 10) * 0.5;
      ctx.fillStyle = `rgba(255,80,140,${0.25 * a})`; ctx.fillRect(0, H / 2 - 50, W, 100);
      bigText(ctx, '보스 등장!', W / 2, H / 2 + 4, 34, '#ffe066');
      ctx.font = '700 14px "Pretendard", sans-serif'; ctx.fillStyle = '#ffffff';
      ctx.fillText(this.bossDef.name, W / 2, H / 2 + 32);
    }
    if (this.phase === 'won' && !this.result) bigText(ctx, '잘했어요!', W / 2, H / 2, 36, '#ffe066');
    if (this.t < 2.2 && this.phase === 'waves') {
      ctx.globalAlpha = Math.min(1, (2.2 - this.t) * 1.5);
      bigText(ctx, this.endless ? '끝없는 순찰 출발!' : `${this.stage}판 출발!`, W / 2, H / 2 - 40, this.endless ? 28 : 34, '#ffffff');
      ctx.globalAlpha = 1;
    }
    // 첫 판 도움말
    if (this.tut && this.t < 5 && this.phase === 'waves') {
      ctx.globalAlpha = Math.min(1, (5 - this.t) * 1.2);
      const hx = W / 2 + Math.sin(this.t * 2.5) * 50, hy = H - 150;
      ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(hx, hy, 14, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.beginPath(); ctx.arc(hx, hy, 14, 0, Math.PI * 2); ctx.fill();
      ctx.font = '800 15px "Pretendard", sans-serif'; ctx.textAlign = 'center';
      ctx.lineWidth = 4; ctx.strokeStyle = '#2b1a4a';
      ctx.strokeText('손가락으로 끌면 따라와요', W / 2, H - 190); ctx.fillStyle = '#ffffff'; ctx.fillText('손가락으로 끌면 따라와요', W / 2, H - 190);
      ctx.textAlign = 'right';
      ctx.strokeText('위험하면 폭탄! →', W - 84, H - 38); ctx.fillStyle = '#ffe066'; ctx.fillText('위험하면 폭탄! →', W - 84, H - 38);
      ctx.globalAlpha = 1;
    }
  }
}

const ITEM_TEXT = { power: '총알 강화!', shield: '방패!', bomb: '폭탄 +1', heart: '하트 +1' };
const EB_COL = [['#ff4f8b', '#ffe0ec'], ['#ffb02e', '#fff3c4'], ['#a46bff', '#efe2ff'], ['#2fc46a', '#d9ffe6']];

function swapRemove(arr, i) { arr[i] = arr[arr.length - 1]; arr.pop(); }

function bigText(ctx, s, x, y, size, color) {
  ctx.textAlign = 'center';
  ctx.font = `900 ${size}px "Jua", "Pretendard", sans-serif`;
  ctx.lineWidth = 6; ctx.strokeStyle = '#2b1a4a'; ctx.strokeText(s, x, y);
  ctx.fillStyle = color; ctx.fillText(s, x, y);
}

function makeStars(r) {
  const s = [];
  for (let k = 0; k < 70; k++) {
    const layer = k % 3;
    s.push({ x: r() * W, y: r() * H, v: [18, 40, 80][layer], z: layer, tw: r() * 6 });
  }
  return s;
}

/** 배경 행성: 판마다 정해진 그림 2~3개가 천천히 흘러간다 */
export function makePlanets(info, r) {
  const list = (info.bg || []).slice(0, 3);
  return list.map((n, k) => ({
    img: 'bg' + n, x: 50 + r() * (W - 100), y: -80 - k * 380 + r() * 120,
    v: 9 + k * 4, size: k === 0 ? 150 : 96, a: k === 0 ? 0.24 : 0.3,
  }));
}

export function drawBackground(ctx, info, stars, t, img, planets) {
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
  // 행성(탄·적과 헷갈리지 않게 흐리게)
  if (img && planets) {
    for (const q of planets) {
      const im = img[q.img];
      if (!im || !im.width) continue;
      ctx.globalAlpha = q.a;
      ctx.drawImage(im, q.x - q.size / 2, q.y - q.size / 2, q.size, q.size);
    }
    ctx.globalAlpha = 1;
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
  ctx.fillStyle = ctx.fillStyle; ctx.fill();
}
