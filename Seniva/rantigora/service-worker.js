const CACHE_VERSION = 'rantigora-v34'
const APP_SHELL = [
    './',
    './index.html',
    './about.html',
    './rante.css',
    './theme.js',
    './lik.js',
    './morphology.js',
    './Fitenka.nam',
    './manifest.webmanifest',
    './rantigora%20a%20Seniva%201.png',
    '../stylesheet.css',
    '../Fitenka/sunti-browser.js',
    '../Fitenka/fitenkage-browser.js',
    '../../css/seniva.css',
    '../../css/pajne.css',
    'https://cdn.jsdelivr.net/npm/@kurgm/kage-engine@0.5.0/dist/kage.min.js',
    'https://cdn.jsdelivr.net/npm/ulid@2.3.0/dist/index.umd.min.js'
]

self.addEventListener('install', event => {
    event.waitUntil(
        caches.open(CACHE_VERSION)
            .then(cache => Promise.allSettled(APP_SHELL.map(url => cache.add(url))))
            .then(() => self.skipWaiting())
    )
})

self.addEventListener('activate', event => {
    event.waitUntil(
        caches.keys()
            .then(keys => Promise.all(
                keys.filter(key => key.startsWith('rantigora-') && key !== CACHE_VERSION)
                    .map(key => caches.delete(key))
            ))
            .then(() => self.clients.claim())
    )
})

self.addEventListener('fetch', event => {
    const request = event.request
    if (request.method !== 'GET') return

    if (request.mode === 'navigate') {
        event.respondWith(
            fetch(request)
                .then(response => {
                    const copy = response.clone()
                    caches.open(CACHE_VERSION).then(cache => cache.put(request, copy))
                    return response
                })
                .catch(async () => (
                    await caches.match(request) || await caches.match('./index.html')
                ))
        )
        return
    }

    event.respondWith(
        caches.match(request).then(cached => {
            const network = fetch(request).then(response => {
                if (response.ok || response.type === 'opaque') {
                    const copy = response.clone()
                    caches.open(CACHE_VERSION).then(cache => cache.put(request, copy))
                }
                return response
            })
            return cached || network
        })
    )
})
