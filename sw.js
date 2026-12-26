// 별빛 순찰대 — 오프라인 저장. 배포마다 CACHE 이름(=js/ui.js VERSION)을 꼭 올린다. 새 버전은 다음 실행 때 적용(게임 중 파일이 섞이지 않게 skipWaiting 안 함)
const CACHE = 'srstar-2.2.1';
const FILES = [
  './', 'index.html', 'style.css', 'manifest.webmanifest',
  'js/ui.js', 'js/core.js', 'js/game.js', 'js/stages.js', 'js/audio.js', 'js/v3.js',
  'icons/icon-192.png', 'icons/icon-512.png',
  'img/ship0.png', 'img/ship1.png', 'img/ship2.png', 'img/ship3.png', 'img/ship4.png', 'img/ship5.png',
  'img/e_balloon.png', 'img/e_balloon2.png', 'img/e_drone.png', 'img/e_bug.png', 'img/e_star.png', 'img/e_jelly.png', 'img/e_cloud.png',
  'img/e_ufo.png', 'img/e_crab.png', 'img/e_slime.png', 'img/e_mini.png', 'img/e_mine.png', 'img/e_bat.png', 'img/e_eye.png', 'img/e_ghost.png',
  'img/e_bee.png', 'img/e_rock.png', 'img/e_robot.png', 'img/e_starfish.png', 'img/e_beetle.png', 'img/e_lady.png', 'img/e_orb.png', 'img/e_spider.png',
  'img/i_power.png', 'img/i_shield.png', 'img/i_bomb.png', 'img/i_heart.png', 'img/i_coin.png', 'img/i_gem.png', 'img/i_magnet.png',
  'img/u_pow.png', 'img/u_rate.png', 'img/u_start.png', 'img/ic_up.png', 'img/ic_rec.png', 'img/ic_endless.png',
  'img/boss1.png', 'img/boss2.png', 'img/boss3.png', 'img/boss4.png', 'img/boss5.png', 'img/boss6.png', 'img/boss7.png', 'img/boss8.png',
  'img/boss9.png', 'img/boss10.png', 'img/boss11.png', 'img/boss12.png', 'img/boss13.png', 'img/boss14.png', 'img/boss15.png', 'img/boss16.png',
  'img/bg0.png', 'img/bg1.png', 'img/bg2.png', 'img/bg3.png', 'img/bg4.png', 'img/bg5.png', 'img/bg6.png', 'img/bg7.png',
  'img/v3_boss1.png', 'img/v3_small.png', 'img/v3_sky.png', 'img/v3_isle1.png', 'img/v3_isle2.png', 'img/v3_hotair.png', 'img/v3_cloud.png',
  'img/v3_crystal.png', 'img/v3_boss2.png', 'img/v3_boss3.png', 'img/v3_boss4.png', 'img/v3_boss5.png', 'img/v3_boss6.png', 'img/v3_boss7.png', 'img/v3_boss8.png', 'img/v3_boss9.png', 'img/v3_boss10.png', 'img/v3_boss11.png', 'img/v3_boss12.png', 'img/v3_boss13.png', 'img/v3_boss14.png', 'img/v3_boss15.png', 'img/v3_boss16.png', 'img/v3_k2.png', 'img/v3_s2a.png', 'img/v3_s2b.png', 'img/v3_k3.png', 'img/v3_s3a.png', 'img/v3_s3b.png', 'img/v3_k4.png', 'img/v3_s4a.png', 'img/v3_s4b.png', 'img/v3_k5.png', 'img/v3_s5a.png', 'img/v3_s5b.png', 'img/v3_k6.png', 'img/v3_s6a.png', 'img/v3_s6b.png', 'img/v3_k7.png', 'img/v3_s7a.png', 'img/v3_s7b.png', 'img/v3_k8.png', 'img/v3_s8a.png', 'img/v3_s8b.png', 'img/v3_k9.png', 'img/v3_s9a.png', 'img/v3_s9b.png', 'img/v3_k10.png', 'img/v3_s10a.png', 'img/v3_s10b.png', 'img/v3_k11.png', 'img/v3_s11a.png', 'img/v3_s11b.png', 'img/v3_k12.png', 'img/v3_s12a.png', 'img/v3_s12b.png',
];
self.addEventListener('install', (e) => {
  // cache: 'reload' = 브라우저가 잠깐 보관한 옛 파일을 섞지 않고 꼭 서버에서 새로 받음
  // 하나라도 못 받으면 설치 실패 → 옛 버전 그대로 유지
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('srstar-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(caches.open(CACHE).then((c) => c.match(e.request, { ignoreSearch: true })).then((r) => r || fetch(e.request)));
});
