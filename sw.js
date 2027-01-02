// Service worker: makes Touchline installable and playable offline.
// Strategy: network-first for the app's own files (so you always get the latest code when online,
// with no version juggling), falling back to the cache when offline or slow. Everything the game
// needs is precached on install. Bump CACHE when the file list changes.
// In a build (tools/build.mjs sets HASHED) the scripts, styles, fonts and icons are cache-first: the cache is named for the build, so what
// it holds is what that build's page asks for, and a repeat visit does not wait on the network. Only the page itself, the manifest and
// the small world summary (what tells a new build from an old one) stay network-first.
const CACHE = 'touchline-v154';
const HASHED = false;
const FILES = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/app.css',
  './css/fonts.css',
  './js/core.js',
  './js/data.js',
  './js/names.js',
  './js/nations.js',
  './js/archetypes.js',
  './js/names-more.js',
  './js/names-more2.js',
  './js/names-more3.js',
  './js/shapes.js',
  './js/shots.js',
  './js/passes.js',
  './js/setpieces.js',
  './js/movement.js',
  './js/carries.js',
  './js/refstats.js',
  './js/layouts.js',
  './js/clubs.js',
  './js/expansion.js',
  './js/geo.js',
  './js/regions.js',
  './js/clubguide.js',
  './js/world.js',
  './js/citizenship.js',
  './js/realstats.js',
  './js/worlddef.js',
  './js/dbimport.js',
  './js/histimport.js',
  './js/csvworld.js',
  './js/engine.js',
  './js/season.js',
  './js/failure.js',
  './js/founding.js',
  './js/careers.js',
  './js/cups.js',
  './js/regional.js',
  './js/intl.js',
  './js/youthcomps.js',
  './js/tiers.js',
  './js/contracts.js',
  './js/people.js',
  './js/mstyle.js',
  './js/asia.js',
  './js/scouting.js',
  './js/transfers.js',
  './js/registration.js',
  './js/market.js',
  './js/finance.js',
  './js/youth.js',
  './js/training.js',
  './js/analytics.js',
  './js/board.js',
  './js/stories.js',
  './js/media.js',
  './js/advice.js',
  './js/matchday.js',
  './js/records.js',
  './js/history.js',
  './js/rankings.js',
  './js/lore.js',
  './js/injuries.js',
  './js/draft.js',
  './js/save.js',
  './js/simrun.js',
  './js/native.js',
  './js/sim-worker.js',
  './js/ui-core.js',
  './js/ui-icons.js',
  './js/ui-screens.js',
  './js/ui-help.js',
  './js/matchview.js',
  './js/matchmotion.js',
  './js/ui-extra.js',
  './js/ui-alpha.js',
  './js/ui-lore.js',
  './js/ui-history.js',
  './js/ui-market.js',
  './js/ui-follow.js',
  './js/ui-youth.js',
  './js/ui-found.js',
  './js/ui-depth.js',
  './js/ui-editor.js',
  './js/ui-live.js',
  './js/ui-training.js',
  './js/ui-access.js',
  './fonts/inter-var-latin.woff2',
  './fonts/inter-var-latin-ext.woff2',
  './fonts/barlow-condensed-600-latin.woff2',
  './fonts/barlow-condensed-600-latin-ext.woff2',
  './fonts/barlow-condensed-700-latin.woff2',
  './fonts/barlow-condensed-700-latin-ext.woff2',
  './fonts/barlow-condensed-800-latin.woff2',
  './fonts/barlow-condensed-800-latin-ext.woff2',
  './fonts/barlow-condensed-900-latin.woff2',
  './fonts/barlow-condensed-900-latin-ext.woff2',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/maskable-512.png',
  './icons/apple-touch-icon.png',
  './icons/favicon-32.png',
];
// Optional online-only extra: the emoji font Windows needs for flags (phones use their own emoji)
const EXTRA_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches
      .open(CACHE)
      .then((c) => c.addAll(FILES))
      .then(() => self.skipWaiting()),
  );
});
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith('touchline-') && k !== CACHE && k !== CACHE + '-extra')
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

const timeout = (ms) => new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms));
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (EXTRA_HOSTS.includes(url.hostname)) {
    // cache-first: fonts never change
    e.respondWith(
      caches.open(CACHE + '-extra').then(
        async (c) =>
          (await c.match(req)) ||
          fetch(req).then((r) => {
            c.put(req, r.clone());
            return r;
          }),
      ),
    );
    return;
  }
  if (url.origin !== self.location.origin) return;
  if (url.pathname.includes('/data/world.')) return; // the prepared world is large: the browser fetches it itself (the 4 s race below would cut it)
  const page =
    req.mode === 'navigate' ||
    /\/(index\.html|sw\.js|manifest\.webmanifest)$/.test(url.pathname) ||
    url.pathname.includes('/data/');
  if (HASHED && !page) {
    e.respondWith(
      (async () => {
        const cache = await caches.open(CACHE);
        const hit = await cache.match(req, { ignoreSearch: true });
        if (hit) return hit;
        const res = await fetch(req);
        if (res && res.ok) cache.put(req, res.clone());
        return res;
      })(),
    );
    return;
  }
  e.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      try {
        const res = await Promise.race([fetch(req), timeout(req.mode === 'navigate' ? 2500 : 4000)]);
        if (res && res.ok) cache.put(req, res.clone());
        return res;
      } catch (err) {
        const hit = await cache.match(req, { ignoreSearch: true });
        if (hit) return hit;
        if (req.mode === 'navigate') return cache.match('./index.html');
        throw err;
      }
    })(),
  );
});
