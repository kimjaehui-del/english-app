const CACHE_NAME = 'daily-english-v7';
const ASSETS = [
  './',
  './index.html',
  './css/style.css',
  './js/app.js',
  './js/words.js',
  './manifest.json',
  './icon.svg',
];

self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil(
    caches.open(CACHE_NAME).then(cache => cache.addAll(ASSETS))
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))
    ).then(() => clients.claim())
  );
});

self.addEventListener('fetch', e => {
  e.respondWith(
    caches.match(e.request).then(r => r || fetch(e.request))
  );
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(clients.matchAll({ type: 'window' }).then(list => {
    if (list.length) return list[0].focus();
    return clients.openWindow('./');
  }));
});

// 알림 스케줄링 (메시지로 호출)
self.addEventListener('message', e => {
  if (e.data && e.data.type === 'SCHEDULE_NOTIFICATION') {
    scheduleDaily7AMNotification();
  }
});

function scheduleDaily7AMNotification() {
  const now = new Date();
  const next7AM = new Date();
  next7AM.setHours(7, 0, 0, 0);
  if (now >= next7AM) next7AM.setDate(next7AM.getDate() + 1);
  const delay = next7AM.getTime() - now.getTime();

  setTimeout(() => {
    self.registration.showNotification('📚 오늘의 영단어 학습 시간!', {
      body: '매일 아침 10개의 새로운 영단어를 학습하세요.',
      icon: './icon.svg',
      badge: './icon.svg',
      tag: 'daily-english',
      requireInteraction: false,
      actions: [{ action: 'open', title: '학습 시작' }]
    });
    scheduleDaily7AMNotification();
  }, delay);
}
