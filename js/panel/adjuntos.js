// Fotos y notas de voz del chat: comprimir, grabar, subir al almacenamiento privado y mostrar.
import { html, useState, useEffect, useRef, toast } from './ui.js';
import { sb } from '../conexion.js';

const BALDE = 'chat';
const MAX_LADO = 1600;          // las fotos se reducen a 1600 px por lado
const MAX_AUDIO = 300;          // 5 minutos

// ---------- Fotos ----------
export async function comprimirImagen(archivo) {
  if (!archivo.type.startsWith('image/')) throw new Error('Ese archivo no es una foto.');
  if (archivo.type === 'image/gif' && archivo.size < 8e6) return { blob: archivo, tipo: 'image/gif', ext: 'gif', ...(await medidas(archivo)) };
  const bmp = await createImageBitmap(archivo, { imageOrientation: 'from-image' }).catch(() => null);
  if (!bmp) throw new Error('No se pudo leer la foto. Prueba con otra (JPG o PNG).');
  const escala = Math.min(1, MAX_LADO / Math.max(bmp.width, bmp.height));
  const ancho = Math.round(bmp.width * escala), alto = Math.round(bmp.height * escala);
  const lienzo = document.createElement('canvas');
  lienzo.width = ancho; lienzo.height = alto;
  lienzo.getContext('2d').drawImage(bmp, 0, 0, ancho, alto);
  bmp.close?.();
  const blob = await new Promise((r) => lienzo.toBlob(r, 'image/jpeg', 0.82));
  return { blob, tipo: 'image/jpeg', ext: 'jpg', ancho, alto };
}
async function medidas(archivo) {
  const bmp = await createImageBitmap(archivo).catch(() => null);
  return bmp ? { ancho: bmp.width, alto: bmp.height } : {};
}

// ---------- Notas de voz ----------
function formatoAudio() {
  const opciones = [['audio/webm;codecs=opus', 'webm'], ['audio/mp4', 'm4a'], ['audio/ogg;codecs=opus', 'ogg'], ['audio/webm', 'webm']];
  return opciones.find(([t]) => window.MediaRecorder?.isTypeSupported?.(t)) || ['', 'webm'];
}
export const puedeGrabar = () => !!(navigator.mediaDevices?.getUserMedia && window.MediaRecorder);

export function useGrabadora(alTerminar) {
  const [estado, setEstado] = useState('libre');     // libre | grabando
  const [segundos, setSegundos] = useState(0);
  const r = useRef({});
  const cb = useRef(alTerminar);
  cb.current = alTerminar;

  const parar = (enviar) => {
    const g = r.current;
    if (!g.rec) return;
    g.enviar = enviar;
    if (g.rec.state !== 'inactive') g.rec.stop();
  };
  const empezar = async () => {
    let flujo;
    try { flujo = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); }
    catch { toast('No se pudo usar el micrófono. Revisa el permiso del navegador.', false); return; }
    const [mime, ext] = formatoAudio();
    const rec = new MediaRecorder(flujo, mime ? { mimeType: mime, audioBitsPerSecond: 32000 } : undefined);
    const partes = [];
    const inicio = Date.now();
    r.current = { rec, enviar: false };
    rec.ondataavailable = (e) => e.data.size && partes.push(e.data);
    rec.onstop = () => {
      flujo.getTracks().forEach((t) => t.stop());
      clearInterval(r.current.reloj);
      setEstado('libre'); setSegundos(0);
      const dur = Math.round((Date.now() - inicio) / 1000);
      if (r.current.enviar && dur >= 1) {
        const tipo = (rec.mimeType || mime || 'audio/webm').split(';')[0];
        cb.current({ blob: new Blob(partes, { type: tipo }), tipo, ext, duracion: Math.min(dur, MAX_AUDIO) });
      }
      r.current = {};
    };
    rec.start(250);
    setEstado('grabando');
    r.current.reloj = setInterval(() => {
      const s = Math.round((Date.now() - inicio) / 1000);
      setSegundos(s);
      if (s >= MAX_AUDIO) parar(true);
    }, 250);
  };
  useEffect(() => () => parar(false), []);
  return { estado, segundos, empezar, enviar: () => parar(true), cancelar: () => parar(false) };
}

// ---------- Subir ----------
export async function subirAdjunto({ canalId, personaId, blob, tipo, ext }) {
  const ruta = `${canalId}/${personaId}/${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${ext}`;
  const { error } = await sb.storage.from(BALDE).upload(ruta, blob, { contentType: tipo, cacheControl: '31536000' });
  if (error) throw error;
  return ruta;
}
// Documentos (PDF, Word, Excel): sin comprimir, hasta 20 MB. Devuelve la ruta subida.
export const MAX_DOC = 20 * 1024 * 1024;
export async function subirDocumento(canalId, personaId, archivo) {
  if (archivo.size > MAX_DOC) throw Object.assign(new Error('El documento es muy grande (máximo 20 MB).'), { amable: true });
  const ext = (archivo.name.split('.').pop() || 'pdf').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 5) || 'pdf';
  return subirAdjunto({ canalId, personaId, blob: archivo, tipo: archivo.type || 'application/octet-stream', ext });
}
export const borrarAdjunto =(ruta) => ruta && sb.storage.from(BALDE).remove([ruta]);

// ---------- Enlaces privados temporales (1 hora), con caché ----------
const cache = new Map();
export async function urlDe(ruta, balde = BALDE) {
  const clave = `${balde}:${ruta}`;
  const c = cache.get(clave);
  if (c && c.vence > Date.now()) return c.url;
  const { data, error } = await sb.storage.from(balde).createSignedUrl(ruta, 3600);
  if (error) throw error;
  cache.set(clave, { url: data.signedUrl, vence: Date.now() + 3500 * 1000 });
  return data.signedUrl;
}
export function useUrl(ruta, balde = BALDE) {
  const [url, setUrl] = useState(null);
  const [error, setError] = useState(false);
  useEffect(() => { if (!ruta) return; let vivo = true; urlDe(ruta, balde).then((u) => vivo && setUrl(u)).catch(() => vivo && setError(true)); return () => { vivo = false; }; }, [ruta, balde]);
  return { url, error };
}

export const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

// ---------- Mostrar ----------
export function FotoChat({ m, abrir }) {
  const { url, error } = useUrl(m.adjunto);
  const prop = m.ancho && m.alto ? `${m.ancho} / ${m.alto}` : '4 / 3';
  if (error) return html`<span class="adjunto-error">No se pudo cargar la foto.</span>`;
  return html`<button class="burbuja__foto" style=${`aspect-ratio:${prop}`} onClick=${() => url && abrir(url)} aria-label="Ver foto completa">
    ${url ? html`<img src=${url} alt="Foto enviada en el chat" loading="lazy" />` : html`<span class="burbuja__foto-cargando"></span>`}
  </button>`;
}

export function AudioChat({ m, mio }) {
  const { url, error } = useUrl(m.adjunto);
  const audio = useRef();
  const [sonando, setSonando] = useState(false);
  const [pos, setPos] = useState(0);
  const total = m.duracion || 0;
  const [vel, setVel] = useState(1);
  if (error) return html`<span class="adjunto-error">No se pudo cargar el audio.</span>`;
  const alternar = () => { const a = audio.current; if (!a) return; if (a.paused) { document.querySelectorAll('audio').forEach((x) => x !== a && x.pause()); a.play(); } else a.pause(); };
  const saltar = (e) => { const a = audio.current; if (!a || !total) return; const r = e.currentTarget.getBoundingClientRect(); a.currentTime = ((e.clientX - r.left) / r.width) * (a.duration && isFinite(a.duration) ? a.duration : total); };
  const cambiarVel = () => { const v = vel === 1 ? 1.5 : vel === 1.5 ? 2 : 1; setVel(v); if (audio.current) audio.current.playbackRate = v; };
  const pct = total ? Math.min(100, (pos / total) * 100) : 0;
  return html`<div class=${`nota-voz ${mio ? 'nota-voz--mia' : ''}`}>
    <button class="nota-voz__play" onClick=${alternar} disabled=${!url} aria-label=${sonando ? 'Pausar nota de voz' : 'Escuchar nota de voz'}>
      <span class=${sonando ? 'icono-pausa' : 'icono-play'} aria-hidden="true"></span></button>
    <div class="nota-voz__barra" onClick=${saltar} role="presentation"><span style=${`width:${pct}%`}></span><i style=${`left:${pct}%`}></i></div>
    <span class="nota-voz__tiempo">${mmss(sonando || pos ? pos : total)}</span>
    <button class="nota-voz__vel" onClick=${cambiarVel} aria-label="Velocidad de reproducción">${vel}×</button>
    ${url && html`<audio ref=${audio} src=${url} preload="metadata"
      onPlay=${() => setSonando(true)} onPause=${() => setSonando(false)}
      onEnded=${() => { setSonando(false); setPos(0); }} onTimeUpdate=${(e) => setPos(e.target.currentTime)}></audio>`}
  </div>`;
}

export function DocumentoChat({ m }) {
  const { url, error } = useUrl(m.adjunto);
  return html`<div class="doc-chat"><span class="doc-chat__nombre">📄 ${m.adjunto_nombre || 'Documento'}</span>
    ${error ? html`<span class="adjunto-error">No se pudo cargar el documento.</span>`
      : url ? html`<a class="boton boton--borde-oscuro mini" href=${url} download=${m.adjunto_nombre || 'documento'} target="_blank" rel="noopener">Descargar</a>` : null}
  </div>`;
}

export function VisorFoto({ url, cerrar }) {
  useEffect(() => { const k = (e) => e.key === 'Escape' && cerrar(); window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, []);
  return html`<div class="visor-foto" role="dialog" aria-modal="true" aria-label="Foto" onClick=${cerrar}>
    <img src=${url} alt="Foto del chat" onClick=${(e) => e.stopPropagation()} />
    <div class="visor-foto__acciones" onClick=${(e) => e.stopPropagation()}>
      <a class="boton boton--borde-claro mini" href=${url} target="_blank" rel="noopener" download>Descargar</a>
      <button class="boton boton--borde-claro mini" onClick=${cerrar}>Cerrar</button></div>
  </div>`;
}
