/* Service worker do app gbocriativo: abre sem internet e recebe notificações. */
var CACHE = "gbo-app-v79";
var FILES = ["./", "./index.html", "./app.js", "./manifest.json", "./icons/gb3-512.png", "./icons/gb3-192.png", "./icons/gb3-aviso-96.png", "./icons/gb3-apple.png", "./icons/gb3-32.png", "./vendor/fonts/barlow-condensed-latin-600-normal.woff2", "./vendor/fonts/barlow-condensed-latin-700-normal.woff2", "./vendor/fonts/barlow-condensed-latin-800-italic.woff2", "./vendor/fonts/outfit-nome.woff2", "./vendor/fonts/inter-latin-wght-normal.woff2"];
self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(FILES); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (ks) { return Promise.all(ks.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); })); }).then(function () { return self.clients.claim(); }));
});
self.addEventListener("fetch", function (e) {
  var u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== self.location.origin) return; // banco e login sempre direto na rede
  e.respondWith(fetch(e.request, { cache: "no-cache" }).then(function (r) {
    if (r.ok) { var copy = r.clone(); caches.open(CACHE).then(function (c) { c.put(e.request, copy); }); }
    return r;
  }).catch(function () { return caches.match(e.request).then(function (m) { return m || caches.match("./index.html"); }); }));
});
self.addEventListener("push", function (e) {
  var d = {}; try { d = e.data ? e.data.json() : {}; } catch (x) { d = { body: e.data && e.data.text() }; }
  e.waitUntil(self.registration.showNotification(d.title || "gbocriativo", {
    body: d.body || "", tag: d.tag || "gbo", icon: "./icons/gb3-192.png", badge: "./icons/gb3-aviso-96.png", data: { url: d.url || "./#hoje" }
  }));
});
self.addEventListener("notificationclick", function (e) {
  e.notification.close();
  var url = new URL((e.notification.data && e.notification.data.url) || "./#hoje", self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(function (cs) {
    for (var i = 0; i < cs.length; i++) { if (cs[i].url.indexOf(self.registration.scope) === 0) { cs[i].navigate(url); return cs[i].focus(); } }
    return self.clients.openWindow(url);
  }));
});
