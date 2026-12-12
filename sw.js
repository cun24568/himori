/* 灯守のサービスワーカー（公開ページの版だけに置く）。
   一度開けば、通信がなくても遊べるように、ページと絵を手元に控える。
   版（VERSION）はページの中身から作るので、中身が変わるとこのファイルも変わり、ブラウザが新しい版を取りに来る。
   新しい版は「待ち」になり、画面の「新しい版に更新する」を押すか、この灯守の画面をすべて閉じて開き直すと入れ替わる。
   セーブはブラウザの保存領域（localStorage）にあり、ここで控えるものとは別なので、入れ替わっても消えない */
'use strict';
const VERSION = '80a6a489ef5f';
const CACHE = 'himori-' + VERSION;
const FILES = ["./","manifest.webmanifest","icon-192.png","icon-512.png","icon-maskable-512.png","apple-touch-icon.png"];   // './' が本体（index.html）
const HOME = new URL('./', self.location).pathname;

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    for (const f of FILES) {
      /* 配信元の手前の控え（HTTP の控えや CDN）が古いものを返さないよう、版を付けて取りに行く */
      const res = await fetch(new Request(f + '?v=' + VERSION, { cache: 'no-store' }));
      if (!res.ok || res.redirected) throw new Error(f + ' を取れなかった（' + res.status + '）');
      if (f === './') {   // 取れたページが、この版のものか確かめる。違えば入れ替えをやめ、次の機会に取り直す
        const text = await res.clone().text();
        if (text.indexOf('<meta name="himori-version" content="' + VERSION + '">') < 0) throw new Error('別の版のページが届いた');
      }
      await cache.put(f, res);
    }
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.indexOf('himori-') === 0 && k !== CACHE).map((k) => caches.delete(k)));
    await self.clients.claim();   // 初めて開いた画面も、すぐ通信なしで遊べるようにする
  })());
});

/* 画面の「新しい版に更新する」から */
self.addEventListener('message', (e) => { if (e.data === 'skip') self.skipWaiting(); });

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;   // よそへの通信には触らない
  const page = req.mode === 'navigate' && (url.pathname === HOME || url.pathname === HOME + 'index.html');
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(page ? './' : req, { ignoreSearch: true });
    return hit || fetch(req);   // 控えが無い（消された・まだ無い）ときは、ふつうに取りに行く
  })());
});
