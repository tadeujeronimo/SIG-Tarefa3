// Service Worker do PegaSinal (SIG-Web), no mesmo modelo das aulas.
// Diferença importante: as medições "sem sinal" exigem que o app abra
// SEM internet, então guardamos também os arquivos do Next.js (_next/static)
// conforme são usados, e os tiles do mapa que o usuário já viu.
const CACHE_APP = 'pegasinal-app-v3';
const CACHE_TILES = 'pegasinal-tiles-v1';
const LIMITE_TILES = 800;
const ASSETS_TO_CACHE = [
  '/',
  '/manifest.json',
  '/icons/icon.svg',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/offline.html',
  '/medicoes-exemplo.geojson'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_APP)
      .then((cache) => cache.addAll(ASSETS_TO_CACHE))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.map((key) => {
        if (key !== CACHE_APP && key !== CACHE_TILES) return caches.delete(key);
      }))
    ).then(() => self.clients.claim())
  );
});

// Mantém o cache de tiles pequeno: apaga os mais antigos.
async function limitarTiles() {
  const cache = await caches.open(CACHE_TILES);
  const chaves = await cache.keys();
  if (chaves.length > LIMITE_TILES) {
    await Promise.all(chaves.slice(0, chaves.length - LIMITE_TILES).map((k) => cache.delete(k)));
  }
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || !req.url.startsWith('http')) return;
  const url = new URL(req.url);

  // NUNCA interceptar a API: o ping e o teste de download precisam ir à rede,
  // senão o app "mediria" o cache e diria que há sinal onde não há.
  if (url.origin === self.location.origin && url.pathname.startsWith('/api/')) return;

  // Tiles: só os que o usuário já viu (não baixamos em massa: política de uso do OSM).
  if (url.hostname.endsWith('tile.openstreetmap.org') || url.hostname.endsWith('arcgisonline.com')) {
    event.respondWith(
      caches.open(CACHE_TILES).then((cache) =>
        cache.match(req).then((cached) => {
          const daRede = fetch(req).then((resp) => {
            if (resp.ok || resp.type === 'opaque') {
              cache.put(req, resp.clone()).then(limitarTiles);
            }
            return resp;
          });
          return cached || daRede;
        })
      )
    );
    return;
  }

  if (url.origin !== self.location.origin) return;

  // Páginas: rede primeiro (um HTML antigo apontaria para arquivos de um deploy
  // anterior). Sem rede: a cópia guardada, ou a página offline.
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((resp) => {
          const copia = resp.clone();
          caches.open(CACHE_APP).then((cache) => cache.put(req, copia));
          return resp;
        })
        .catch(() =>
          caches.match(req)
            .then((cached) => cached || caches.match('/'))
            .then((cached) => cached || caches.match('/offline.html'))
        )
    );
    return;
  }

  // Demais arquivos (JS, CSS, GeoJSON): cache primeiro e guarda o que vier da rede.
  event.respondWith(
    caches.match(req).then((cached) =>
      cached ||
      fetch(req).then((resp) => {
        if (resp.ok) {
          const copia = resp.clone();
          caches.open(CACHE_APP).then((cache) => cache.put(req, copia));
        }
        return resp;
      })
    )
  );
});
