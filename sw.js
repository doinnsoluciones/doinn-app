// Service worker de Roubo: SOLO avisos en el móvil (push). No guarda nada en caché: la app se carga siempre de la red.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));

self.addEventListener("push", e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { title: "Roubo", body: e.data ? e.data.text() : "" }; }
  e.waitUntil(self.registration.showNotification(d.title || "Roubo", {
    body: d.body || "", icon: "icon-192.png", tag: d.tag || undefined, renotify: !!d.tag, data: { url: d.url || "./" },
  }));
});

// Al pulsar el aviso: abre Roubo (o la pestaña ya abierta) en el sitio del aviso
self.addEventListener("notificationclick", e => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || "./";
  e.waitUntil((async () => {
    const cs = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const c of cs) {
      if (c.url.startsWith(self.registration.scope) && "focus" in c) {
        try { await c.focus(); } catch { }
        try { c.postMessage({ tipo: "ir", url }); } catch { }
        return;
      }
    }
    return self.clients.openWindow(url);
  })());
});
