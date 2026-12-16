const CACHE_NAME = 'tg-20bolge-v3.0.1';
const LOCAL_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './css/style.css',
  './assets/icon.svg',
  './js/three.js',
  './js/config.js',
  './js/main.js',
  './js/world/Collision.js',
  './js/world/Textures.js',
  './js/world/Weather.js',
  './js/world/WorldBuilder.js',
  './js/world/MetroBuilder.js',
  './js/entities/GeometryCache.js',
  './js/entities/KaguneQuinque.js',
  './js/entities/CharacterMesh.js',
  './js/entities/Player.js',
  './js/entities/Enemy.js',
  './js/entities/Companion.js',
  './js/systems/AudioSystem.js',
  './js/systems/SaveSystem.js',
  './js/systems/CameraController.js',
  './js/systems/InputManager.js',
  './js/systems/CombatSystem.js',
  './js/systems/QuestSystem.js',
  './js/ui/Minimap.js',
  './js/ui/Preview3D.js',
  './js/ui/BaseModal.js',
  './js/ui/UIManager.js',
];

function fetchWithTimeout(req, ms = 2500) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        reject(new Error('timeout'));
      }
    }, ms);
    fetch(req)
      .then((res) => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          resolve(res);
        }
      })
      .catch((err) => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          reject(err);
        }
      });
  });
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(LOCAL_ASSETS)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Sabit sürümlü Three.js CDN dosyaları: önce önbellek, sonra ağ
  if (url.hostname.includes('jsdelivr.net') || url.hostname.includes('unpkg.com')) {
    event.respondWith(
      caches.match(req).then((cached) => {
        if (cached) return cached;
        return fetch(req).then((res) => {
          if (res && res.ok) {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(req, clone)).catch(() => {});
          }
          return res;
        });
      })
    );
    return;
  }

  // Yerel oyun dosyaları: 2500ms zaman aşımıyla ağ, aksi halde önbellek
  if (url.origin === self.location.origin) {
    event.respondWith(
      fetchWithTimeout(req, 2500)
        .then((res) => {
          if (res && res.ok) {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(req, clone)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match(req))
    );
  }
});
