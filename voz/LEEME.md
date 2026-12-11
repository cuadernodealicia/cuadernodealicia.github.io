# Oído para navegadores sin reconocimiento de voz (11/12/2026)

Firefox en Android no trae reconocimiento de voz. `voz.js` crea uno con la misma forma que el de Chrome, pero que
reconoce dentro del propio móvil con Vosk: la voz no sale del teléfono. Si el navegador ya tiene el suyo
(Chrome, Samsung Internet), `voz.js` no hace nada.

- `vosk.js`: vosk-browser 0.0.8 (npm, licencia Apache-2.0).
- `modelo-es.tar.gz`: vosk-model-small-es-0.42; `modelo-en.tar.gz`: vosk-model-small-en-us-0.15 (alphacephei.com, Apache-2.0).
- AliTeach y Alilee lo cargan en su cabecera (`hacer_web.py` y `hacer_web_alilee.py`).
- La primera vez descarga el modelo del idioma (~40 MB) y sale «Preparando el oído…».
- Probado el 11/12/2026 en Chromium (sin el reconocedor propio) y en Firefox de escritorio, con frases grabadas:
  «hola mamá… roja» y «red ball» (sale «red bull», que AliTeach da por bueno). Falta probarlo en un móvil.
