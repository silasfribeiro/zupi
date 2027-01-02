// Service worker: o Zupi abre sem internet e pode ser instalado na tela de início.
// Busca sempre a versão mais nova; sem conexão, usa a cópia guardada.
const CACHE = 'zupi-v13';
const ARQUIVOS = ['./', 'index.html', 'style.css', 'config.js', 'manifest.webmanifest',
  'js/app.js', 'js/comum.js', 'js/ui.js', 'js/dados.js', 'js/drive.js', 'js/sync.js', 'js/texto.js', 'js/voz.js', 'js/sugerir.js',
  'js/categorias.js', 'js/ordem.js', 'js/peso.js', 'js/media.js', 'js/lugar.js', 'js/localizacao.js', 'js/etiqueta.js', 'js/nota.js', 'js/cupom.js', 'js/compras.js', 'js/camera.js', 'js/microfone.js',
  'telas/inicio.js', 'telas/listas.js', 'telas/lista.js', 'telas/conferencia.js', 'telas/historico.js', 'telas/precos.js', 'telas/ajustes.js', 'telas/recebida.js', 'telas/lugar.js', 'telas/juntar.js',
  'lib/jsQR.js', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/logo-marca.png'];
// Leitor de texto (Tesseract) e fontes: guardados na primeira vez que forem usados.
const EXTERNOS = /^https:\/\/(cdn\.jsdelivr\.net|tessdata\.projectnaptha\.com|fonts\.googleapis\.com|fonts\.gstatic\.com)\//;

self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARQUIVOS)).catch(() => {}));
});
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== CACHE && k !== 'zupi-externos') await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (EXTERNOS.test(url.href)) {
    e.respondWith(caches.open('zupi-externos').then(async c => {
      const r = await c.match(e.request);
      if (r) return r;
      const n = await fetch(e.request);
      if (n.ok || n.type === 'opaque') c.put(e.request, n.clone());
      return n;
    }));
    return;
  }
  if (url.origin !== location.origin) return;
  e.respondWith(
    fetch(e.request, { cache: 'no-cache' }).then(r => {
      const copia = r.clone();
      if (r.ok) caches.open(CACHE).then(c => c.put(e.request, copia));
      return r;
    }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('index.html')))
  );
});
