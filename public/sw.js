// Site walk service worker: opens offline, keeps the app shell, project data and photos on the phone.
const V = 'sw-v9';
const SHARE = 'share-in';
const SHELL = ['./', 'mace.png', 'dmcc.png', 'icon.png', 'icon-192.png', 'manifest.webmanifest'];
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V && k !== SHARE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
const put = (req, res) => { if (res && (res.ok || res.type === 'opaque')) { const c = res.clone(); caches.open(V).then(x => x.put(req, c)); } return res; };
// A file shared to the app from WhatsApp, email or Files: keep it on the phone, then open the Plan tab, which reads it.
const share = async r => {
  try {
    const fd = await r.formData(), c = await caches.open(SHARE); let i = 0;
    for (const f of fd.getAll('programme')) {
      if (!f || typeof f === 'string' || !f.size) continue;
      await c.put(new Request('./shared/' + Date.now() + '-' + (i++)), new Response(f, { headers: { 'x-name': encodeURIComponent(f.name || 'shared.xer'), 'content-type': f.type || 'application/octet-stream' } }));
    }
  } catch (err) {}
  return Response.redirect(new URL('./?share=1', self.registration.scope).href, 303);
};
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method === 'POST' && new URL(r.url).pathname.endsWith('/share-target')) { e.respondWith(share(r)); return; }
  if (r.method !== 'GET') return;
  const u = new URL(r.url), same = u.origin === location.origin;
  if (same && u.pathname.includes('/api/')) {
    if (/\/api\/(data|me|names)$/.test(u.pathname)) e.respondWith(fetch(r).then(res => put(r, res)).catch(() => caches.match(r).then(m => m || Response.error())));
    return;
  }
  if (same && u.pathname.includes('/_blob/')) { e.respondWith(caches.match(r).then(m => m || fetch(r).then(res => put(r, res)))); return; }
  if (r.mode === 'navigate') { e.respondWith(fetch(r).then(res => put('./', res)).catch(() => caches.match('./'))); return; }
  if (same || /(cdnjs\.cloudflare\.com|cdn\.jsdelivr\.net|fonts\.googleapis\.com|fonts\.gstatic\.com)$/.test(u.host))
    e.respondWith(caches.match(r).then(m => m || fetch(r).then(res => put(r, res))));
});
