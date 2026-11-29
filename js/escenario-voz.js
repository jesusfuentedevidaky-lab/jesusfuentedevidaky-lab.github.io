// Seguir mi voz: el micrófono oye cantar, el navegador lo convierte en palabras y aquí se decide qué línea de la letra es.
import { normalizar } from './audio/partitura-auto.js';

const Reconocedor = () => window.SpeechRecognition || window.webkitSpeechRecognition;
const SIN_VALOR = new Set('de la el los las y que en a mi tu me te se lo le un una por con no es al del su yo tu oh eh ah uh'.split(' '));
const palabrasDe = (t) => normalizar(t).split(' ').filter((p) => p && !SIN_VALOR.has(p));

export const puedeSeguirVoz = () => !!Reconocedor();

// Las líneas de letra que hay en pantalla (sin los acordes), en orden.
export function lineasDeLaPagina(raiz = document) {
  const res = [];
  for (const el of raiz.querySelectorAll('[data-renglon]')) {
    const copia = el.cloneNode(true);
    copia.querySelectorAll('.acorde').forEach((a) => a.remove());
    const palabras = palabrasDe(copia.textContent);
    if (palabras.length) res.push({ k: +el.dataset.renglon, palabras });
  }
  return res;
}

// Qué línea (índice en `lineas`) se está cantando, según las últimas palabras oídas. -1 si no hay certeza.
export function elegirLinea(oidas, lineas, actual) {
  let mejor = -1, mejorPuntos = 0, mejorUltima = -1, mejorDist = 0;
  lineas.forEach((l, i) => {
    const unicas = [...new Set(l.palabras)];
    // Solo cuentan las palabras más recientes: si se saltó a otra parte, lo viejo no debe pesar.
    const desde = Math.max(0, oidas.length - Math.max(6, unicas.length + 3));
    let hits = 0, ultima = -1;
    for (const p of unicas) {
      const pos = oidas.lastIndexOf(p);
      if (pos >= desde) { hits++; ultima = Math.max(ultima, pos); }
    }
    const cerca = actual >= 0 && i >= actual - 1 && i <= actual + 3;
    const corta = unicas.length <= 2 && actual >= 0 && (i === actual || i === actual + 1);
    if (hits < 2 && !(hits >= 1 && corta)) return;
    let puntos = hits / Math.min(unicas.length, 6);
    if (cerca) { if (puntos < 0.5) return; }
    else { if (puntos < 0.75) return; puntos *= 0.8; }
    const dist = i - actual >= 0 ? i - actual : 1e6 - (i - actual);
    // Gana lo que se oyó más recientemente; luego, lo que más coincide; luego, lo más cercano hacia adelante.
    if (mejor < 0 || ultima > mejorUltima || (ultima === mejorUltima && (puntos > mejorPuntos || (puntos === mejorPuntos && dist < mejorDist)))) {
      mejor = i; mejorPuntos = puntos; mejorUltima = ultima; mejorDist = dist;
    }
  });
  return mejor;
}

export function empezarVoz({ alOir, alError, alEstado }) {
  const R = Reconocedor();
  const rec = new R();
  rec.lang = 'es-MX'; rec.continuous = true; rec.interimResults = true; rec.maxAlternatives = 1;
  let parado = false, fijas = [];
  const decir = (e) => alEstado?.(e);
  const fallar = (msg) => { alError?.(msg); parar(); };
  rec.onresult = (ev) => {
    let temporal = [];
    for (let i = ev.resultIndex; i < ev.results.length; i++) {
      const r = ev.results[i], p = normalizar(r[0].transcript).split(' ').filter(Boolean);
      if (r.isFinal) fijas = [...fijas, ...p].slice(-12); else temporal = [...temporal, ...p];
    }
    alOir([...fijas, ...temporal].slice(-12));
  };
  rec.onerror = (ev) => {
    const c = ev.error;
    if (c === 'no-speech' || c === 'aborted') return;
    if (c === 'not-allowed' || c === 'service-not-allowed') fallar('Permite el micrófono para seguir tu voz.');
    else if (c === 'network') fallar('Sin conexión: el reconocimiento de voz necesita internet.');
    else fallar('No se pudo escuchar: ' + c);
  };
  rec.onend = () => {
    if (parado) return;
    setTimeout(() => { if (parado) return; try { rec.start(); } catch { /* ya estaba escuchando */ } }, 300);
  };
  function parar() {
    if (parado) return;
    parado = true;
    try { rec.stop(); } catch { /* ya parado */ }
    decir('parado');
  }
  try { rec.start(); decir('escuchando'); } catch { fallar('No se pudo escuchar: start'); }
  return { parar };
}
