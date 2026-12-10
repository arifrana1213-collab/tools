const CACHE = 'punjab-math-tutor-v12';
const CORE = [
  './', './index.html', './styles.css', './app.js', './solver.js', './matcher.js',
  './manifest.webmanifest', './hero-student.jpg',
  './data/syllabus_data.json', './data/formulas.json', './data/mcqs.json',
  './data/exercises.json', './data/solved-questions-9.json', './data/solved-questions-9b.json',
  './data/solved-questions-10.json', './data/solved-questions-11.json',
  './data/solved-questions-11b.json', './data/solved-questions-12.json'
];
self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(CORE); }).catch(function () {}));
  self.skipWaiting();
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }));
  self.clients.claim();
});
self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET') return;
  var url = new URL(e.request.url);
  if (url.origin !== self.location.origin) return; // CDN (OCR) is not cached by this worker
  e.respondWith(caches.match(e.request).then(function (cached) {
    return cached || fetch(e.request).then(function (r) {
      if (r && r.ok) { var copy = r.clone(); caches.open(CACHE).then(function (c) { c.put(e.request, copy); }); }
      return r;
    }).catch(function () { return cached; });
  }));
});
