/* Mode hors ligne. Changer VERSION à chaque livraison, sinon les téléphones gardent l'ancienne. */
const VERSION = 'cosmetiques-5';
const FICHIERS = ['./', 'index.html', 'style.css', 'calcul.js', 'pdf-moteur.js', 'pdf-devis.js', 'logo.js', 'app.js', 'manifest.json', 'polices/polices-pdf.js',
  ...[400, 600, 700].map(p => `polices/poppins-latin-${p}-normal.woff2`), 'icones/icone-192.png', 'icones/icone-512.png', 'icones/icone-maskable-512.png', 'icones/apple-touch-icon.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(FICHIERS.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('cosmetiques-') && k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => { if (e.request.method === 'GET') e.respondWith(caches.open(VERSION).then(c => c.match(e.request, { ignoreSearch: true })).then(r => r || fetch(e.request))); });
