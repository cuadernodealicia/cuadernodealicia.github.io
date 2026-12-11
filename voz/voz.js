/* Oído para navegadores sin reconocimiento de voz (Firefox en Android, por ejemplo).
   11/12/2026. Si el navegador ya trae SpeechRecognition (Chrome, Samsung Internet), este fichero no hace nada.
   Si no, crea un window.SpeechRecognition con la misma forma que el del navegador, pero que reconoce dentro del
   propio móvil con Vosk (vosk-browser 0.0.8, modelos pequeños oficiales de alphacephei.com): la voz no sale del
   teléfono. Así AliTeach y Alilee funcionan sin cambiar su código. La primera vez descarga el modelo (~40 MB por
   idioma: español para Alilee, inglés para AliTeach); después lo guarda el navegador. */
(function () {
  if (window.SpeechRecognition || window.webkitSpeechRecognition) return;
  if (!window.WebAssembly || !window.Worker || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return;
  var BASE = (function () { try { return new URL('.', document.currentScript.src).href; } catch (e) { return location.origin + '/voz/'; } })();
  var MODELO = { es: BASE + 'modelo-es.tar.gz', en: BASE + 'modelo-en.tar.gz' };
  var libP = null, modelos = {}, audio = null, cargando = 0;

  function aviso(si) {
    cargando += si ? 1 : -1;
    var d = document.getElementById('voz-aviso');
    if (cargando > 0 && !d && document.body) {
      d = document.createElement('div'); d.id = 'voz-aviso'; d.setAttribute('translate', 'no');
      d.textContent = '👂 Preparando el oído… (solo la primera vez, puede tardar un poco)';
      d.style.cssText = 'position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:99999;background:#1f2a3a;color:#fff;' +
        'font:600 15px system-ui,sans-serif;padding:10px 16px;border-radius:14px;box-shadow:0 2px 10px rgba(0,0,0,.3);max-width:90vw;text-align:center';
      document.body.appendChild(d);
    } else if (cargando <= 0 && d) { d.remove(); cargando = 0; }
  }
  function lib() {
    return libP || (libP = new Promise(function (ok, ko) {
      var s = document.createElement('script'); s.src = BASE + 'vosk.js';
      s.onload = function () { window.Vosk ? ok(window.Vosk) : ko(new Error('vosk')); }; s.onerror = ko;
      document.head.appendChild(s);
    }));
  }
  function modelo(lang) {   // una vez por idioma; si falla, se queda fallado (no se reintenta en bucle)
    var k = /^en/i.test(lang || '') ? 'en' : 'es';
    if (!modelos[k]) {
      aviso(true);
      modelos[k] = lib().then(function (V) { return V.createModel(MODELO[k], -1); })
        .then(function (m) { aviso(false); return m; }, function (e) { aviso(false); throw e; });
    }
    return modelos[k];
  }
  function microfono() {
    if (audio) return audio.p;
    var a = audio = { oyentes: [] };
    a.p = navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 } }).then(function (st) {
      var Ctx = window.AudioContext || window.webkitAudioContext, ctx = new Ctx();
      var src = ctx.createMediaStreamSource(st), nodo = ctx.createScriptProcessor(4096, 1, 1);
      nodo.onaudioprocess = function (e) {
        var d = e.inputBuffer.getChannelData(0);
        a.oyentes.slice().forEach(function (f) { f(d, ctx.sampleRate); });
      };
      src.connect(nodo); nodo.connect(ctx.destination);
      if (ctx.state === 'suspended') {   // sin toque reciente el navegador lo deja parado: se despierta al siguiente toque
        ctx.resume();
        var despertar = function () { ctx.resume(); if (ctx.state === 'running') { document.removeEventListener('pointerdown', despertar, true); document.removeEventListener('keydown', despertar, true); } };
        document.addEventListener('pointerdown', despertar, true); document.addEventListener('keydown', despertar, true);
      }
      a.st = st; a.ctx = ctx; a.src = src; a.nodo = nodo;
      return a;
    }, function (e) { if (audio === a) audio = null; throw e; });
    return a.p;
  }
  function soltarLuego() {   // apaga el micrófono si nadie lo usa en 15 s
    var a = audio; if (!a || !a.st) return;
    clearTimeout(a.t);
    a.t = setTimeout(function () {
      if (audio !== a || a.oyentes.length) return;
      try { a.st.getTracks().forEach(function (t) { t.stop(); }); a.nodo.disconnect(); a.src.disconnect(); a.ctx.close(); } catch (e) {}
      audio = null;
    }, 15000);
  }
  function lista(arr) { arr.item = function (i) { return this[i]; }; return arr; }

  function SR() {
    this.lang = 'es-ES'; this.continuous = false; this.interimResults = false; this.maxAlternatives = 1; this.grammars = null;
    this.onresult = this.onerror = this.onend = this.onstart = this.onaudiostart = this.onspeechstart = this.onnomatch = null;
    this._on = false;
  }
  SR.prototype.addEventListener = function (n, f) { this['on' + n] = f; };
  SR.prototype._fire = function (n, ev) { var f = this['on' + n]; if (f) try { f.call(this, ev || {}); } catch (e) { setTimeout(function () { throw e; }); } };
  SR.prototype._emit = function (texto, fin) {
    var r = lista([{ transcript: texto, confidence: fin ? 0.8 : 0 }]); r.isFinal = fin;
    var todos = lista(this._res.concat([r]));
    if (fin) this._res.push(r);
    this._fire('result', { resultIndex: todos.length - 1, results: todos });
  };
  SR.prototype.start = function () {
    if (this._on) { var x = new Error('already started'); x.name = 'InvalidStateError'; throw x; }
    var me = this; me._on = true; me._res = []; me._fin = false;
    Promise.all([modelo(me.lang), microfono()]).then(function (r) {
      if (!me._on) return;
      var m = r[0], a = r[1], rec = new m.KaldiRecognizer(a.ctx.sampleRate);
      me._rec = rec; clearTimeout(a.t);
      rec.on('partialresult', function (msg) {
        var t = msg && msg.result && String(msg.result.partial || '').trim();
        if (me._on && t && me.interimResults && t !== me._ultimo) { me._ultimo = t; me._emit(t, false); }
      });
      rec.on('result', function (msg) {
        var t = msg && msg.result && String(msg.result.text || '').trim();
        if (!me._on) return;
        me._ultimo = '';
        if (t) me._emit(t, true);
        if (me._parando || (t && !me.continuous)) me._cerrar();
      });
      me._oye = function (d, sr) { try { rec.acceptWaveformFloat(new Float32Array(d), sr); } catch (e) {} };
      a.oyentes.push(me._oye);
      me._fire('start'); me._fire('audiostart');
    }).catch(function (e) {
      if (!me._on) return;
      var n = e && e.name;
      me._fire('error', { error: n === 'NotAllowedError' || n === 'SecurityError' ? 'not-allowed' : n === 'NotFoundError' ? 'audio-capture' : 'service-not-allowed', message: String(e && e.message || e) });
      me._cerrar();
    });
  };
  SR.prototype.stop = function () {   // como el del navegador: da lo último que oyó y termina
    var me = this; if (!me._on) return;
    if (!me._rec) { me._cerrar(); return; }
    me._parando = true;
    try { me._rec.retrieveFinalResult(); } catch (e) {}
    setTimeout(function () { me._cerrar(); }, 600);
  };
  SR.prototype.abort = function () { this._cerrar(); };
  SR.prototype._cerrar = function () {
    if (!this._on) return;
    var me = this; me._on = false; me._parando = false;
    if (audio && me._oye) { var i = audio.oyentes.indexOf(me._oye); if (i >= 0) audio.oyentes.splice(i, 1); }
    if (me._rec) { try { me._rec.remove(); } catch (e) {} me._rec = null; }
    soltarLuego();
    setTimeout(function () { me._fire('end'); }, 0);
  };

  window.SpeechRecognition = SR;
  window.__vozVosk = true;   // para saber, al probar, que el oído es el de Vosk
})();
