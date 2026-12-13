// 별빛 순찰대 — 오프라인 저장. 배포마다 CACHE 이름(=js/ui.js VERSION)을 꼭 올린다. 새 버전은 다음 실행 때 적용(게임 중 파일이 섞이지 않게 skipWaiting 안 함)
const CACHE = 'srstar-1.0.0';
const FILES = [
  './', 'index.html', 'style.css', 'manifest.webmanifest',
  'js/ui.js', 'js/core.js', 'js/game.js', 'js/stages.js', 'js/audio.js',
  'icons/icon-192.png', 'icons/icon-512.png',
  'img/ship0.png', 'img/ship1.png', 'img/ship2.png', 'img/ship3.png', 'img/ship4.png', 'img/ship5.png',
  'img/e_balloon.png', 'img/e_balloon2.png', 'img/e_drone.png', 'img/e_bug.png', 'img/e_star.png', 'img/e_jelly.png', 'img/e_cloud.png',
  'img/i_power.png', 'img/i_shield.png', 'img/i_bomb.png', 'img/i_heart.png',
  'img/boss1.png', 'img/boss2.png', 'img/boss3.png', 'img/boss4.png', 'img/boss5.png',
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
