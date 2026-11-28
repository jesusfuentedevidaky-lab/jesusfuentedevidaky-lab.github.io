// De dónde sale todo al cargar una canción sola:
//  · LRCLIB (lrclib.net): base abierta y gratuita con la letra y el segundo en que se canta cada línea.
//  · iTunes y Deezer: la muestra pública de 30 s, que se escucha aquí mismo para sacar el tono y el tempo.
//  · La canción completa (pestaña, micrófono o archivo) para poner los acordes sobre cada línea.
// Solo se envían el título y el artista; nada de la persona.
import { sb } from '../conexion.js';
import { SR } from './analisis.js';
import { normalizar } from './partitura-auto.js';

const palabras = (t) => new Set(normalizar(t).split(' ').filter((w) => w.length > 1 || /\d/.test(w)));
export function parecido(a, b) {
  const A = palabras(a), B = palabras(b);
  if (!A.size || !B.size) return 0;
  let c = 0;
  A.forEach((x) => { if (B.has(x)) c++; });
  return (2 * c) / (A.size + B.size);
}

// ¿Es el mismo grupo o cantante que escribió la persona? (vacío = cualquiera)
export function mismoGrupo(a, b) {
  const nb = normalizar(b);
  if (!nb) return true;
  const na = normalizar(a);
  if (!na) return false;
  return na.includes(nb) || nb.includes(na) || parecido(a, b) >= 0.5;
}

async function pedirJSON(url, senal) {
  let r;
  try { r = await fetch(url, { signal: senal, headers: { Accept: 'application/json' } }); }
  catch (e) { if (e.name === 'AbortError') throw e; throw new Error('No hay conexión con el servicio de búsqueda. Revisa el internet e inténtalo de nuevo.'); }
  if (!r.ok) throw new Error(`El servicio de búsqueda respondió con un error (${r.status}). Inténtalo en un rato.`);
  return r.json();
}

// ---------- Letra con tiempos ----------
export async function buscarLetras({ titulo, artista }, senal) {
  const base = 'https://lrclib.net/api/search?';
  const pedir = (p) => pedirJSON(base + new URLSearchParams(p), senal);
  let lista = artista ? await pedir({ track_name: titulo, artist_name: artista }) : [];
  if (!lista.length) lista = await pedir({ q: [titulo, artista].filter(Boolean).join(' ') });
  if (!lista.length && artista) lista = await pedir({ track_name: titulo });
  const vistas = new Set();
  return lista
    .filter((r) => !r.instrumental && (r.syncedLyrics || r.plainLyrics))
    .map((r) => ({
      id: r.id, titulo: r.trackName, artista: r.artistName, album: r.albumName || '', duracion: Math.round(r.duration || 0),
      sincronizada: r.syncedLyrics || '', simple: r.plainLyrics || '', otroGrupo: !mismoGrupo(r.artistName, artista),
      puntos: 2 * parecido(titulo, r.trackName) + (artista ? parecido(artista, r.artistName) : 0.5) + (r.syncedLyrics ? 0.6 : 0),
    }))
    .filter((r) => r.puntos >= 1.2)
    .sort((a, b) => b.puntos - a.puntos)
    // La misma versión subida varias veces: queda una (la de mejor puntaje).
    .filter((r) => { const k = `${normalizar(r.titulo)}|${normalizar(r.artista)}|${Math.round(r.duracion / 3)}|${!!r.sincronizada}`; if (vistas.has(k)) return false; vistas.add(k); return true; })
    .slice(0, 8);
}

// ---------- Muestra de 30 s ----------
// Busca en iTunes y Deezer; «orden» es el lugar en que cada servicio la devolvió (lo más escuchado primero).
export async function buscarMuestras({ titulo, artista }, senal) {
  const term = [titulo, artista].filter(Boolean).join(' ');
  const itunes = (pais) => pedirJSON('https://itunes.apple.com/search?' + new URLSearchParams({ term, media: 'music', entity: 'song', limit: '15', country: pais }), senal)
    .then((j) => (j.results || []).filter((x) => x.previewUrl).map((x, orden) => ({
      fuente: 'iTunes', titulo: x.trackName, artista: x.artistName, duracion: Math.round((x.trackTimeMillis || 0) / 1000), url: x.previewUrl, orden,
    })));
  const deezer = sb.rpc('deezer_buscar', { consulta: term }).then(({ data, error }) => {
    if (error) throw error;
    return (data || []).filter((x) => x.muestra).map((x, orden) => ({ fuente: 'Deezer', titulo: x.titulo, artista: x.artista, duracion: +x.duracion || 0, url: x.muestra, orden }));
  });
  const listas = await Promise.allSettled([itunes('US'), deezer]);
  if (senal?.aborted) throw new DOMException('Cancelado', 'AbortError');
  let todas = listas.flatMap((x) => (x.status === 'fulfilled' ? x.value : []));
  if (!todas.length) todas = await itunes('MX').catch(() => []);
  return todas
    .map((m) => ({ ...m, parecido: 2 * parecido(titulo, m.titulo) + (artista ? parecido(artista, m.artista) : 0.5) }))
    .filter((m) => m.parecido >= 1.2);
}

// Las muestras más útiles para una versión: primero la misma grabación (misma duración).
export function mejoresMuestras(muestras, duracion = 0, artista = '') {
  return muestras.map((m) => {
    const dif = duracion && m.duracion ? Math.abs(m.duracion - duracion) : 99;
    return { ...m, misma: dif <= 3, puntos: m.parecido + (dif <= 3 ? 1.5 : dif <= 12 ? 0.5 : 0) + (m.fuente === 'Deezer' ? 0.05 : 0) - m.orden * 0.02 + (mismoGrupo(m.artista, artista) ? 2 : 0) };
  }).sort((a, b) => b.puntos - a.puntos);
}

// Entre versiones igual de parecidas (en vivo, de estudio…), la más escuchada: la que dura
// lo mismo que los primeros resultados de iTunes y Deezer.
export function versionPreferida(versiones, muestras = []) {
  if (!versiones.length) return -1;
  const conTiempos = versiones.filter((v) => v.sincronizada);
  const lista = conTiempos.length ? conTiempos : versiones;
  const tope = lista[0].puntos - 0.35;
  let mejor = lista[0], mejorOrden = Infinity;
  for (const v of lista) {
    if (v.puntos < tope || !v.duracion) continue;
    const orden = Math.min(...muestras.filter((m) => Math.abs(m.duracion - v.duracion) <= 3).map((m) => m.orden));
    if (orden < mejorOrden) { mejorOrden = orden; mejor = v; }
  }
  return versiones.indexOf(mejor);
}

export async function descargarAudio(url, senal) {
  let r;
  try { r = await fetch(url, { signal: senal }); }
  catch (e) { if (e.name === 'AbortError') throw e; throw new Error('No se pudo bajar la muestra de audio.'); }
  if (!r.ok) throw new Error(`No se pudo bajar la muestra de audio (${r.status}).`);
  return decodificar(await r.arrayBuffer());
}

// ---------- Audio → números ----------
const Offline = () => window.OfflineAudioContext || window.webkitOfflineAudioContext;

// Cualquier archivo de audio → una sola pista a 22 050 Hz.
export async function decodificar(datos) {
  const ctx = new (Offline())(1, 2, SR);
  let audio;
  try {
    audio = await new Promise((ok, mal) => { const p = ctx.decodeAudioData(datos, ok, mal); if (p && p.then) p.then(ok, mal); });
  } catch {
    throw new Error('Este navegador no pudo leer el audio. Prueba con un archivo MP3.');
  }
  const n = audio.length, pcm = new Float32Array(n);
  for (let c = 0; c < audio.numberOfChannels; c++) {
    const d = audio.getChannelData(c);
    for (let i = 0; i < n; i++) pcm[i] += d[i] / audio.numberOfChannels;
  }
  return audio.sampleRate === SR ? pcm : remuestrear(pcm, audio.sampleRate);
}
async function remuestrear(pcm, de) {
  const ctx = new (Offline())(1, Math.ceil((pcm.length * SR) / de), SR);
  const b = ctx.createBuffer(1, pcm.length, de);
  b.getChannelData(0).set(pcm);
  const s = ctx.createBufferSource();
  s.buffer = b;
  s.connect(ctx.destination);
  s.start();
  return (await ctx.startRendering()).getChannelData(0);
}

export function analizarEnSegundoPlano(pcm, { bpm = null, avance = () => {} } = {}) {
  return new Promise((ok, mal) => {
    let w;
    try { w = new Worker(new URL('./trabajador.js', import.meta.url), { type: 'module' }); }
    catch { mal(new Error('Este navegador es muy antiguo para analizar audio. Usa Chrome, Edge, Safari o Firefox actualizados.')); return; }
    w.onmessage = (e) => {
      const m = e.data;
      if (m.tipo === 'avance') avance(m.etapa, m.valor);
      else { w.terminate(); m.tipo === 'listo' ? ok(m.resultado) : mal(new Error(`No se pudo analizar el audio: ${m.mensaje}`)); }
    };
    w.onerror = (e) => { w.terminate(); mal(new Error(`No se pudo analizar el audio${e.message ? `: ${e.message}` : '.'}`)); };
    // Se entrega el audio sin copiarlo (una canción entera ocupa decenas de MB); si no se puede, se copia.
    try { w.postMessage({ pcm, bpm }, [pcm.buffer]); } catch { w.postMessage({ pcm: pcm.slice(), bpm }); }
  });
}

// ---------- Escuchar la canción completa ----------
const esCelular = () => /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent));
export const puedeEscucharPestana = () => !!navigator.mediaDevices?.getDisplayMedia && !esCelular();
export const puedeUsarMicrofono = () => !!navigator.mediaDevices?.getUserMedia;

const MAXIMO = 20 * 60;   // segundos

/**
 * Empieza a escuchar: modo 'pestana' (el audio de otra pestaña, p. ej. YouTube) o 'microfono'.
 * avance({ segundos, nivel }) unas 10 veces por segundo.
 * Devuelve { terminar(): Float32Array (22 050 Hz), cancelar(), cortada: Promise (cuando se deja de compartir) }.
 */
export async function empezarEscucha(modo, { avance = () => {} } = {}) {
  const sinFiltros = { echoCancellation: false, noiseSuppression: false, autoGainControl: false };
  let stream;
  try {
    if (modo === 'pestana') {
      stream = await navigator.mediaDevices.getDisplayMedia({
        video: true, audio: sinFiltros, preferCurrentTab: false, selfBrowserSurface: 'exclude', surfaceSwitching: 'include', systemAudio: 'include',
      });
      stream.getVideoTracks().forEach((t) => t.stop());   // solo hace falta el sonido
      if (!stream.getAudioTracks().length) {
        stream.getTracks().forEach((t) => t.stop());
        throw new Error('No llegó el sonido. Vuelve a intentarlo, elige la pestaña de YouTube y deja marcada la opción «Compartir audio de la pestaña».');
      }
    } else {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { ...sinFiltros, channelCount: 1 } });
    }
  } catch (e) {
    if (e.name === 'NotAllowedError') throw new Error(modo === 'pestana' ? 'Se canceló la elección de la pestaña.' : 'El navegador no dio permiso para usar el micrófono. Revisa el permiso en la barra de direcciones.');
    if (e.name === 'NotFoundError') throw new Error('No se encontró ningún micrófono.');
    throw e;
  }

  const Ctx = window.AudioContext || window.webkitAudioContext;
  const ctx = new Ctx();
  await ctx.resume().catch(() => {});
  const fuente = ctx.createMediaStreamSource(stream);
  // Dos filtros antes de bajar a 22 050 Hz, para que los agudos no se doblen como ruido.
  const f1 = ctx.createBiquadFilter(), f2 = ctx.createBiquadFilter();
  f1.type = f2.type = 'lowpass';
  f1.frequency.value = f2.frequency.value = Math.min(SR * 0.45, ctx.sampleRate * 0.45);
  f1.Q.value = 0.54; f2.Q.value = 1.31;
  const proc = ctx.createScriptProcessor(4096, 2, 1);
  const mudo = ctx.createGain();
  mudo.gain.value = 0;   // se escucha en la pestaña original; aquí no se repite
  fuente.connect(f1); f1.connect(f2); f2.connect(proc); proc.connect(mudo); mudo.connect(ctx.destination);

  const paso = ctx.sampleRate / SR;
  const trozos = [];
  let actual = new Float32Array(SR * 10), lleno = 0, fase = 0, previo = 0, total = 0, ultimoAviso = 0, detenido = false;
  const guardar = (x) => {
    if (lleno === actual.length) { trozos.push(actual); actual = new Float32Array(SR * 10); lleno = 0; }
    actual[lleno++] = x;
    total++;
  };
  proc.onaudioprocess = (e) => {
    if (detenido) return;
    const ib = e.inputBuffer, n = ib.length;
    const a = ib.getChannelData(0), b = ib.numberOfChannels > 1 ? ib.getChannelData(1) : a;
    const m = (i) => (i < 0 ? previo : (a[i] + b[i]) * 0.5);
    let energia = 0;
    for (let i = 0; i < n; i += 8) { const x = (a[i] + b[i]) * 0.5; energia += x * x; }
    for (; fase < n - 1; fase += paso) {
      const i = Math.floor(fase), fr = fase - i;
      guardar(m(i) * (1 - fr) + m(i + 1) * fr);
    }
    fase -= n;
    previo = m(n - 1);
    const segundos = total / SR;
    if (segundos - ultimoAviso >= 0.1) { ultimoAviso = segundos; avance({ segundos, nivel: Math.min(1, Math.sqrt(energia / (n / 8)) * 4) }); }
    if (segundos >= MAXIMO) cortar();
  };

  let avisarCorte;
  const cortada = new Promise((ok) => { avisarCorte = ok; });
  const cortar = () => {
    if (detenido) return;
    detenido = true;
    proc.onaudioprocess = null;
    try { fuente.disconnect(); proc.disconnect(); mudo.disconnect(); } catch { /* ya desconectado */ }
    stream.getTracks().forEach((t) => t.stop());
    ctx.close().catch(() => {});
    avisarCorte();
  };
  stream.getAudioTracks()[0].addEventListener('ended', cortar);
  const unir = () => {
    const pcm = new Float32Array(total);
    let k = 0;
    for (const t of trozos) { pcm.set(t, k); k += t.length; }
    pcm.set(actual.subarray(0, lleno), k);
    return pcm;
  };
  return {
    terminar() { cortar(); return unir(); },
    cancelar() { cortar(); trozos.length = 0; actual = new Float32Array(0); lleno = 0; total = 0; },
    cortada,
  };
}

// Velocidad a la que sonó (YouTube permite 1,25×, 1,5×, 2×…): se compara lo que duró con la duración real.
export function velocidadDeReproduccion(duracionReal, duracionEscuchada) {
  if (!duracionReal || !duracionEscuchada) return 1;
  const r = duracionReal / duracionEscuchada;
  for (const v of [1, 1.25, 1.5, 1.75, 2]) if (Math.abs(r - v) / v < 0.04) return v;
  return 1;
}
