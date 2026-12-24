// 별빛 순찰대 — 오프라인 저장. 배포마다 CACHE 이름(=js/ui.js VERSION)을 꼭 올린다. 새 버전은 다음 실행 때 적용(게임 중 파일이 섞이지 않게 skipWaiting 안 함)
const CACHE = 'srstar-2.0.0';
const FILES = [
  './', 'index.html', 'style.css', 'manifest.webmanifest',
  'js/ui.js', 'js/core.js', 'js/game.js', 'js/stages.js', 'js/audio.js',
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
];
self.addEventListener('install', (e) => {
  // 하나라도 못 받으면 설치 실패 → 옛 버전 그대로 유지
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('srstar-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(caches.open(CACHE).then((c) => c.match(e.request, { ignoreSearch: true })).then((r) => r || fetch(e.request)));
});
