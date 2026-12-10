// Lo mínimo para que el móvil ofrezca «Instalar»: no guarda nada, todo va a la red.
self.addEventListener('install', function(){ self.skipWaiting(); });
self.addEventListener('activate', function(e){ e.waitUntil(self.clients.claim()); });
self.addEventListener('fetch', function(){});
