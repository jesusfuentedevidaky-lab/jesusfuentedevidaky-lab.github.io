// Comunidad: publicaciones de los hermanos con texto, foto y enlace; «Amén» y comentarios.
import { html, useState, useEffect, useRef, toast, avisar, confirmar, datosDe, Cargando, ErrorCarga, Modal } from './ui.js';
import { sb, mensajeError } from '../conexion.js';
import { nombreDe } from './datos.js';
import { Retrato, NombrePersona } from './retrato.js';
import { comprimirImagen, useUrl, VisorFoto } from './adjuntos.js';
import { Hermanos, CumpleanosHoy } from './hermanos.js';

const BALDE = 'comunidad';
const POR_PAGINA = 15;
const REACCIONES = [
  { id: 'amen', texto: 'Amén' },
  { id: 'orando', texto: 'Orando' },
  { id: 'gloria', texto: 'Gloria a Dios' },
];
const TIPOS_PUB = [
  { id: 'normal', texto: 'Publicación' },
  { id: 'oracion', texto: 'Pido oración' },
  { id: 'testimonio', texto: 'Testimonio' },
  { id: 'encuesta', texto: 'Encuesta' },
];
const MAX_FOTOS = 10;
const URL_RE = /https?:\/\/[^\s<>"']+[^\s<>"'.,;:!?)\]]/gi;

// ---------- Utilidades ----------
const relativo = new Intl.RelativeTimeFormat('es', { numeric: 'auto' });
const fechaLarga = new Intl.DateTimeFormat('es-US', { dateStyle: 'long', timeStyle: 'short' });
export function haceCuanto(t) {
  const s = (new Date(t) - Date.now()) / 1000;
  const a = Math.abs(s);
  if (a < 60) return 'ahora';
  if (a < 3600) return relativo.format(Math.round(s / 60), 'minute');
  if (a < 86400) return relativo.format(Math.round(s / 3600), 'hour');
  if (a < 604800) return relativo.format(Math.round(s / 86400), 'day');
  return new Intl.DateTimeFormat('es-US', { day: 'numeric', month: 'short', year: a > 3e7 ? 'numeric' : undefined }).format(new Date(t));
}
const dominio = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u; } };
const youtube = (u) => (u || '').match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|live\/|embed\/)|youtu\.be\/)([\w-]{11})/)?.[1];

const sinAcentos = (t) => (t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const escRe = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// Parte el texto en trozos y convierte «@Nombre Apellido» de un hermano en su nombre tocable.
function ConMenciones({ d, texto }) {
  if (!d || !texto.includes('@')) return texto;
  const nombres = d.personas.map((x) => x.nombre).filter(Boolean).sort((a, b) => b.length - a.length);
  if (!nombres.length) return texto;
  const re = new RegExp(`@(${nombres.map(escRe).join('|')})`, 'g');
  const partes = []; let ultimo = 0;
  for (const m of texto.matchAll(re)) {
    const per = d.personas.find((x) => x.nombre === m[1]);
    partes.push(texto.slice(ultimo, m.index));
    partes.push(html`<span class="mencion">@<${NombrePersona} d=${d} id=${per.id} /></span>`);
    ultimo = m.index + m[0].length;
  }
  partes.push(texto.slice(ultimo));
  return partes;
}
// Lista de hermanos que aparece al escribir «@nombre» al final del texto.
function Sugerencias({ d, texto, elegir }) {
  const m = texto.match(/@([\p{L}]{1,20})$/u);
  if (!m) return null;
  const q = sinAcentos(m[1]);
  const lista = d.personas.filter((x) => x.id !== d.yo.id && (x.estado ?? 'aprobado') === 'aprobado'
    && sinAcentos(x.nombre).split(/\s+/).some((w) => w.startsWith(q))).slice(0, 5);
  if (!lista.length) return null;
  return html`<ul class="sugerencias" role="listbox" aria-label="Mencionar a un hermano">${lista.map((x) => html`<li key=${x.id}>
    <button type="button" role="option" onMouseDown=${(e) => { e.preventDefault(); elegir(x, m[0]); }} onClick=${() => elegir(x, m[0])}>
      <${Retrato} d=${d} id=${x.id} tam="c" /> ${x.nombre}</button></li>`)}</ul>`;
}
const usarMenciones = () => {
  const [ids, setIds] = useState([]);
  return {
    elegir: (setTexto) => (per, token) => { setTexto((t) => `${t.slice(0, t.length - token.length)}@${per.nombre} `); setIds((x) => (x.includes(per.id) ? x : [...x, per.id])); },
    finales: (d, texto) => ids.filter((id) => { const n = d.personas.find((x) => x.id === id)?.nombre; return n && texto.includes(`@${n}`); }),
    limpiar: () => setIds([]),
  };
};

function ConEnlaces({ texto, d }) {
  const partes = [];
  let ultimo = 0;
  for (const m of texto.matchAll(URL_RE)) {
    partes.push(html`<${ConMenciones} d=${d} texto=${texto.slice(ultimo, m.index)} />`);
    partes.push(html`<a href=${m[0]} target="_blank" rel="noopener nofollow">${m[0].replace(/^https?:\/\/(www\.)?/, '').slice(0, 48)}${m[0].length > 56 ? '…' : ''}</a>`);
    ultimo = m.index + m[0].length;
  }
  partes.push(html`<${ConMenciones} d=${d} texto=${texto.slice(ultimo)} />`);
  return partes;
}

// La foto de perfil está en el almacén privado: Retrato pide el enlace firmado.
export function Avatar({ d, id, chico }) {
  return html`<${Retrato} d=${d} id=${id} tam=${chico ? 'c' : 'com'} />`;
}

function TarjetaEnlace({ url }) {
  const yt = youtube(url);
  return html`<a class=${`tarjeta-enlace ${yt ? 'tarjeta-enlace--video' : ''}`} href=${url} target="_blank" rel="noopener nofollow">
    ${yt && html`<img src=${`https://i.ytimg.com/vi/${yt}/hqdefault.jpg`} alt="" loading="lazy" />`}
    <span class="tarjeta-enlace__texto"><b>${yt ? 'Ver video en YouTube' : 'Abrir enlace'}</b><span>${dominio(url)}</span></span>
  </a>`;
}

function FotoPublicacion({ pub, abrir }) {
  const { url, error } = useUrl(pub.foto, BALDE);
  if (error) return html`<p class="adjunto-error">No se pudo cargar la foto.</p>`;
  const prop = pub.ancho && pub.alto ? `${pub.ancho} / ${pub.alto}` : '4 / 3';
  return html`<button class="publicacion__foto" style=${`aspect-ratio:${prop}`} onClick=${() => url && abrir(url)} aria-label="Ver foto completa">
    ${url ? html`<img src=${url} alt=${`Foto publicada por ${pub.autor}`} loading="lazy" />` : html`<span class="burbuja__foto-cargando"></span>`}</button>`;
}

function MiniFoto({ ruta, abrir, mas }) {
  const { url } = useUrl(ruta, BALDE);
  return html`<button class="album__foto" onClick=${() => url && abrir(url)} aria-label="Ver foto">
    ${url ? html`<img src=${url} alt="" loading="lazy" />` : html`<span class="burbuja__foto-cargando"></span>`}
    ${mas > 0 && html`<span class="album__mas">+${mas}</span>`}</button>`;
}
function Album({ pub, abrir }) {
  const [todas, setTodas] = useState(false);
  const fotos = pub.fotos;
  const ver = todas ? fotos : fotos.slice(0, 4);
  return html`<div class=${`album album--${Math.min(ver.length, 4)}`}>
    ${ver.map((f, i) => html`<${MiniFoto} key=${f} ruta=${f} abrir=${abrir}
      mas=${!todas && i === 3 && fotos.length > 4 ? fotos.length - 4 : 0} />`)}
  </div>
  ${!todas && fotos.length > 4 && html`<button class="enlace album__todas" onClick=${() => setTodas(true)}>Ver las ${fotos.length} fotos</button>`}`;
}

// ---------- Encuesta ----------
function Encuesta({ d, pub }) {
  const opciones = [...(pub.encuesta_opciones || [])].sort((a, b) => a.orden - b.orden);
  const [res, setRes] = useState(null);        // { conteo: {id: n}, mio: id|null, votos: [{persona_id, opcion_id}] }
  const esMia = pub.persona_id === d.yo.id;
  const cerrada = pub.cierra_en && new Date(pub.cierra_en) < new Date();
  const cargar = async () => {
    const [r, v] = await Promise.all([sb.rpc('resultados_encuesta', { pub: pub.id }),
      sb.from('encuesta_votos').select('persona_id,opcion_id').eq('publicacion_id', pub.id)]);
    const conteo = Object.fromEntries((r.data || []).map((x) => [x.opcion_id, x.votos]));
    const votos = v.data || [];
    setRes({ conteo, votos, mio: votos.find((x) => x.persona_id === d.yo.id)?.opcion_id || null });
  };
  useEffect(() => { cargar(); }, [pub.id]);
  const votar = async (op) => {
    if (cerrada) return;
    const r = res?.mio
      ? await sb.from('encuesta_votos').update({ opcion_id: op }).match({ publicacion_id: pub.id, persona_id: d.yo.id })
      : await sb.from('encuesta_votos').insert({ publicacion_id: pub.id, opcion_id: op });
    if (r.error) { avisar(mensajeError(r.error)); return; }
    cargar();
  };
  const total = res ? Object.values(res.conteo).reduce((a, b) => a + b, 0) : 0;
  const mostrar = res && (res.mio || esMia || cerrada);
  return html`<div class="encuesta">
    ${opciones.map((o) => {
      const n = res?.conteo[o.id] || 0;
      const pct = total ? Math.round((n / total) * 100) : 0;
      const quienes = esMia && res ? res.votos.filter((v) => v.opcion_id === o.id).map((v) => nombreDe(d, v.persona_id)) : [];
      return html`<button key=${o.id} class=${`encuesta__opcion ${res?.mio === o.id ? 'encuesta__opcion--mia' : ''}`} disabled=${cerrada}
        aria-pressed=${res?.mio === o.id} onClick=${() => votar(o.id)} title=${quienes.join(', ')}>
        ${mostrar && html`<span class="encuesta__barra" style=${`width:${pct}%`}></span>`}
        <span class="encuesta__texto">${o.texto}</span>
        ${mostrar && html`<span class="encuesta__pct">${pct}%</span>`}
      </button>
      ${esMia && quienes.length > 0 && html`<p class="encuesta__quienes">${quienes.join(', ')}</p>`}`;
    })}
    <p class="encuesta__pie">${total === 1 ? '1 voto' : `${total} votos`}${cerrada ? ' · Encuesta cerrada' : pub.cierra_en ? ` · Cierra el ${new Date(pub.cierra_en).toLocaleDateString('es', { day: 'numeric', month: 'long' })}` : ''}${res?.mio && !cerrada ? ' · Puedes cambiar tu voto' : ''}</p>
  </div>`;
}

// ---------- Escribir una publicación ----------
function Redactor({ d, alPublicar, inicial }) {
  const [texto, setTexto] = useState(inicial?.texto || '');
  const [enlace, setEnlace] = useState('');
  const [verEnlace, setVerEnlace] = useState(false);
  const [fotos, setFotos] = useState([]);           // [{ blob, tipo, ext, ancho, alto, vista }]
  const [tipo, setTipo] = useState('normal');
  const [opciones, setOpciones] = useState(['', '']);
  const [cierra, setCierra] = useState('');
  const [enviando, setEnviando] = useState(false);
  const men = usarMenciones();
  const archivo = useRef();
  const cita = inicial?.cita || null;

  const elegirFoto = async (lista) => {
    const archivos = [...(lista || [])].filter(Boolean);
    if (!archivos.length) return;
    const libres = MAX_FOTOS - fotos.length;
    if (libres <= 0) { avisar(`Puedes poner hasta ${MAX_FOTOS} fotos.`); return; }
    const nuevas = [];
    for (const f of archivos.slice(0, libres)) {
      try { const c = await comprimirImagen(f); nuevas.push({ ...c, vista: URL.createObjectURL(c.blob) }); }
      catch (e) { avisar(e.message); }
    }
    if (archivos.length > libres) avisar(`Solo se añadieron ${libres}: el máximo es ${MAX_FOTOS} fotos.`);
    setFotos((x) => [...x, ...nuevas]);
  };
  const quitarFoto = (i) => setFotos((x) => { URL.revokeObjectURL(x[i].vista); return x.filter((_, j) => j !== i); });
  const moverFoto = (i, paso) => setFotos((x) => { const y = [...x]; const j = i + paso; if (j < 0 || j >= y.length) return x; [y[i], y[j]] = [y[j], y[i]]; return y; });
  const publicar = async (e) => {
    e.preventDefault();
    const t = texto.trim();
    let en = enlace.trim();
    if (en && !/^https?:\/\//i.test(en)) en = `https://${en}`;
    if (en) { try { new URL(en); } catch { avisar('Ese enlace no es válido. Cópialo completo desde el navegador.'); return; } }
    if (!en) en = t.match(URL_RE)?.[0] || '';
    const ops = opciones.map((o) => o.trim()).filter(Boolean);
    if (tipo === 'encuesta') {
      if (!t) { avisar('Escribe la pregunta de la encuesta.'); return; }
      if (ops.length < 2) { avisar('La encuesta necesita al menos 2 opciones.'); return; }
    } else if (tipo === 'oracion' || tipo === 'testimonio') {
      if (!t) { avisar(tipo === 'oracion' ? 'Escribe por qué quieres que oremos.' : 'Escribe tu testimonio.'); return; }
    } else if (!t && !fotos.length && !en) { avisar('Escribe algo, agrega una foto o un enlace.'); return; }
    setEnviando(true);
    const rutas = [];
    let pubId = null;
    try {
      const lista = tipo === 'encuesta' ? [] : fotos;
      for (const f of lista) {
        const ruta = `${d.yo.id}/${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${f.ext}`;
        const { error } = await sb.storage.from(BALDE).upload(ruta, f.blob, { contentType: f.tipo, cacheControl: '31536000' });
        if (error) throw error;
        rutas.push(ruta);
      }
      const { data, error } = await sb.from('publicaciones').insert({
        persona_id: d.yo.id, texto: t, enlace: tipo === 'encuesta' ? null : en || null, tipo,
        foto: rutas[0] || null, fotos: rutas.length > 1 ? rutas : null,
        ancho: lista[0]?.ancho || null, alto: lista[0]?.alto || null, cita, cita_ruta: inicial?.ruta || null,
        cierra_en: tipo === 'encuesta' && cierra ? new Date(`${cierra}T23:59`).toISOString() : null,
      }).select('id').single();
      if (error) throw error;
      pubId = data.id;
      const mencionados = men.finales(d, t);
      if (mencionados.length) await sb.from('menciones').insert(mencionados.map((persona_id) => ({ publicacion_id: pubId, persona_id })));
      men.limpiar();
      if (tipo === 'encuesta') {
        const r = await sb.from('encuesta_opciones').insert(ops.map((texto, orden) => ({ publicacion_id: pubId, texto: texto.slice(0, 120), orden })));
        if (r.error) throw r.error;
      }
      fotos.forEach((f) => URL.revokeObjectURL(f.vista));
      setTexto(''); setEnlace(''); setVerEnlace(false); setFotos([]); setOpciones(['', '']); setCierra(''); setTipo('normal');
      toast('Publicado.');
      alPublicar?.();
    } catch (err) {
      if (pubId) await sb.from('publicaciones').delete().eq('id', pubId);
      if (rutas.length) sb.storage.from(BALDE).remove(rutas);
      avisar(mensajeError(err));
    } finally { setEnviando(false); }
  };

  const ayudaTexto = { oracion: 'Cuéntale a la iglesia por qué quieres que oremos…', testimonio: 'Cuenta lo que Dios hizo…', encuesta: 'Escribe la pregunta…' }[tipo];
  return html`<form class="redactor bloque" onSubmit=${publicar}
    onPaste=${(e) => { const f = [...(e.clipboardData?.files || [])].filter((x) => x.type.startsWith('image/')); if (f.length && tipo !== 'encuesta') { e.preventDefault(); elegirFoto(f); } }}>
    ${!cita && html`<div class="redactor__tipos" role="radiogroup" aria-label="Tipo de publicación">
      ${TIPOS_PUB.map((x) => html`<button type="button" key=${x.id} role="radio" aria-checked=${tipo === x.id}
        class=${`reaccion ${tipo === x.id ? 'reaccion--mia' : ''}`} onClick=${() => setTipo(x.id)}>${x.texto}</button>`)}
    </div>`}
    <div class="redactor__fila">
      <${Avatar} d=${d} id=${d.yo.id} />
      <label class="solo-lectores" for="redactor-texto">Escribe tu publicación</label>
      <textarea id="redactor-texto" rows=${texto.length > 120 || cita ? 4 : 2} maxlength="5000" value=${texto} onInput=${(e) => setTexto(e.target.value)}
        placeholder=${ayudaTexto || `¿Qué quieres compartir con la iglesia, ${d.yo.nombre.split(' ')[0]}? Escribe @ para mencionar a un hermano.`}></textarea>
    </div>
    <${Sugerencias} d=${d} texto=${texto} elegir=${men.elegir(setTexto)} />
    ${cita && html`<p class="redactor__cita">Compartiendo ${cita} (RVR1960)</p>`}
    ${tipo === 'encuesta' && html`<div class="redactor__encuesta">
      ${opciones.map((o, i) => html`<div class="redactor__opcion" key=${i}>
        <input value=${o} maxlength="120" placeholder=${`Opción ${i + 1}`} aria-label=${`Opción ${i + 1}`}
          onInput=${(e) => { const v = e.target.value; setOpciones((x) => x.map((y, j) => (j === i ? v : y))); }} />
        ${opciones.length > 2 && html`<button type="button" class="enlace enlace--peligro" onClick=${() => setOpciones((x) => x.filter((_, j) => j !== i))}>Quitar</button>`}
      </div>`)}
      ${opciones.length < 6 && html`<button type="button" class="boton boton--borde-oscuro mini" onClick=${() => setOpciones((x) => [...x, ''])}>Añadir opción</button>`}
      <label class="redactor__cierre">Cierra el (opcional) <input type="date" value=${cierra} onInput=${(e) => setCierra(e.target.value)} /></label>
    </div>`}
    ${tipo !== 'encuesta' && fotos.length > 0 && html`<div class="redactor__fotos">${fotos.map((f, i) => html`<div class="redactor__foto" key=${f.vista}>
      <img src=${f.vista} alt=${`Foto ${i + 1} que vas a publicar`} />
      <div class="redactor__foto-botones">
        ${fotos.length > 1 && html`<button type="button" class="boton boton--borde-oscuro mini" disabled=${i === 0} onClick=${() => moverFoto(i, -1)} aria-label="Mover antes">◀</button>
        <button type="button" class="boton boton--borde-oscuro mini" disabled=${i === fotos.length - 1} onClick=${() => moverFoto(i, 1)} aria-label="Mover después">▶</button>`}
        <button type="button" class="boton boton--peligro mini" onClick=${() => quitarFoto(i)}>Quitar</button>
      </div></div>`)}</div>`}
    ${tipo !== 'encuesta' && verEnlace && html`<label class="redactor__enlace">Enlace
      <input type="url" inputmode="url" placeholder="https://…" value=${enlace} onInput=${(e) => setEnlace(e.target.value)} maxlength="1000" /></label>`}
    <div class="redactor__acciones">
      <input ref=${archivo} type="file" accept="image/*" multiple hidden onChange=${(e) => { elegirFoto(e.target.files); e.target.value = ''; }} />
      ${tipo !== 'encuesta' && html`<button type="button" class="boton boton--borde-oscuro mini" onClick=${() => archivo.current.click()}>${fotos.length ? `Fotos (${fotos.length})` : 'Fotos'}</button>
      <button type="button" class="boton boton--borde-oscuro mini" aria-pressed=${verEnlace} onClick=${() => setVerEnlace(!verEnlace)}>Enlace</button>`}
      <button class="boton boton--principal" disabled=${enviando}>${enviando ? 'Publicando…' : 'Publicar'}</button>
    </div>
  </form>`;
}

// ---------- Comentarios ----------
function Comentarios({ d, p, pub, alCambiar }) {
  const [lista, setLista] = useState(null);
  const [texto, setTexto] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [reportar, setReportar] = useState(null);
  const men = usarMenciones();
  const cargar = async () => {
    try { setLista(datosDe(await sb.from('comentarios').select('*').eq('publicacion_id', pub.id).order('creado_en'))); }
    catch (e) { avisar(mensajeError(e)); setLista([]); }
  };
  useEffect(() => { cargar(); }, [pub.id]);
  const comentar = async (e) => {
    e.preventDefault();
    const t = texto.trim();
    if (!t) return;
    setEnviando(true);
    const { data, error } = await sb.from('comentarios').insert({ publicacion_id: pub.id, persona_id: d.yo.id, texto: t }).select('id').single();
    setEnviando(false);
    if (error) { avisar(mensajeError(error)); return; }
    const mencionados = men.finales(d, t);
    if (mencionados.length && data?.id) await sb.from('menciones').insert(mencionados.map((persona_id) => ({ publicacion_id: pub.id, comentario_id: data.id, persona_id })));
    men.limpiar();
    setTexto(''); cargar(); alCambiar(1);
  };
  const borrar = async (c) => {
    if (!(await confirmar('¿Borrar este comentario?', { si: 'Borrar' }))) return;
    const { data, error } = await sb.from('comentarios').delete().eq('id', c.id).select('id');
    if (error || !data?.length) { avisar(error ? mensajeError(error) : 'No puedes borrar este comentario.'); return; }
    cargar(); alCambiar(-1);
  };
  return html`<div class="comentarios">
    ${!lista ? html`<${Cargando} />` : lista.map((c) => html`<div class="comentario" key=${c.id}>
      <${Avatar} d=${d} id=${c.persona_id} chico />
      <div class="comentario__burbuja">
        <b><${NombrePersona} d=${d} id=${c.persona_id} /></b> <time datetime=${c.creado_en} title=${fechaLarga.format(new Date(c.creado_en))}>${haceCuanto(c.creado_en)}</time>
        <p><${ConEnlaces} d=${d} texto=${c.texto} /></p>
        ${(c.persona_id === d.yo.id || pub.persona_id === d.yo.id || p.veTodo) && html`<button class="enlace mini" onClick=${() => borrar(c)}>Borrar</button>`}
        ${c.persona_id !== d.yo.id && html` <button class="enlace mini" onClick=${() => setReportar(c)}>Reportar</button>`}
      </div></div>`)}
    <form class="comentario comentario--nuevo" onSubmit=${comentar}>
      <${Avatar} d=${d} id=${d.yo.id} chico />
      <label class="solo-lectores" for=${`com-${pub.id}`}>Escribe un comentario</label>
      <span class="comentario__entrada"><input id=${`com-${pub.id}`} value=${texto} maxlength="2000" placeholder="Escribe un comentario… (@ para mencionar)" onInput=${(e) => setTexto(e.target.value)} />
        <${Sugerencias} d=${d} texto=${texto} elegir=${men.elegir(setTexto)} /></span>
      <button class="boton boton--principal mini" disabled=${enviando || !texto.trim()}>Comentar</button>
    </form>
    ${reportar && html`<${Reportar} pub=${pub} comentario=${reportar} cerrar=${() => setReportar(null)} />`}
  </div>`;
}

// ---------- Una publicación ----------
function Publicacion({ d, p, pub, recargar, abrirFoto }) {
  const [reacciones, setReacciones] = useState(pub.reacciones || []);
  const [nComentarios, setNComentarios] = useState(pub.comentarios?.[0]?.count || 0);
  const [verComentarios, setVerComentarios] = useState(false);
  const [editando, setEditando] = useState(false);
  const [texto, setTexto] = useState(pub.texto);
  const mia = reacciones.find((r) => r.persona_id === d.yo.id);
  const esMia = pub.persona_id === d.yo.id;
  const [reportar, setReportar] = useState(false);
  const ocultar = async (v) => {
    const { error } = await sb.from('publicaciones').update({ oculta: v }).eq('id', pub.id);
    if (error) avisar(mensajeError(error)); else { toast(v ? 'Publicación ocultada.' : 'Publicación visible otra vez.'); recargar(); }
  };
  const [orando, setOrando] = useState((pub.oraciones_por || []).map((x) => x.persona_id));
  const yoOro = orando.includes(d.yo.id);
  const orar = async () => {
    const antes = orando;
    setOrando(yoOro ? orando.filter((x) => x !== d.yo.id) : [...orando, d.yo.id]);
    const r = yoOro ? await sb.from('oraciones_por').delete().match({ publicacion_id: pub.id, persona_id: d.yo.id })
      : await sb.from('oraciones_por').insert({ publicacion_id: pub.id });
    if (r.error) { setOrando(antes); avisar(mensajeError(r.error)); }
  };
  const respondio = async () => {
    const marcar = !pub.respondida;
    if (marcar && !(await confirmar('¿Dios respondió esta oración? Se mostrará como testimonio para animar a la iglesia.', { si: '¡Sí, Dios respondió!' }))) return;
    const { error } = await sb.from('publicaciones').update({ respondida: marcar, respondida_en: marcar ? new Date().toISOString() : null }).eq('id', pub.id);
    if (error) avisar(mensajeError(error)); else { toast(marcar ? '¡Gloria a Dios!' : 'Cambio guardado.'); recargar(); }
  };

  const reaccionar = async (tipo) => {
    const antes = reacciones;
    const quitar = mia?.tipo === tipo;
    const otras = reacciones.filter((r) => r.persona_id !== d.yo.id);
    setReacciones(quitar ? otras : [...otras, { persona_id: d.yo.id, tipo }]);
    const r = quitar
      ? await sb.from('reacciones').delete().match({ publicacion_id: pub.id, persona_id: d.yo.id })
      : await sb.from('reacciones').upsert({ publicacion_id: pub.id, persona_id: d.yo.id, tipo });
    if (r.error) { setReacciones(antes); avisar(mensajeError(r.error)); }
  };
  const borrar = async () => {
    if (!(await confirmar('¿Borrar esta publicación? También se borran sus comentarios.', { si: 'Borrar publicación' }))) return;
    const { data, error } = await sb.from('publicaciones').delete().eq('id', pub.id).select('id');
    if (error || !data?.length) { avisar(error ? mensajeError(error) : 'No puedes borrar esta publicación.'); return; }
    const rutas = [...new Set([pub.foto, ...(pub.fotos || [])].filter(Boolean))];
    if (rutas.length) sb.storage.from(BALDE).remove(rutas);
    toast('Publicación borrada.'); recargar();
  };
  const guardar = async () => {
    const t = texto.trim();
    if (!t && (pub.tipo !== 'normal' || (!pub.foto && !pub.enlace))) { avisar('La publicación no puede quedar vacía.'); return; }
    const { error } = await sb.from('publicaciones').update({ texto: t }).eq('id', pub.id);
    if (error) { avisar(mensajeError(error)); return; }
    setEditando(false); toast('Cambios guardados.'); recargar();
  };
  const fijar = async () => {
    const { error } = await sb.from('publicaciones').update({ fijada: !pub.fijada }).eq('id', pub.id);
    if (error) avisar(mensajeError(error)); else { toast(pub.fijada ? 'Ya no está fijada.' : 'Fijada arriba para todos.'); recargar(); }
  };
  const cuenta = (t) => reacciones.filter((r) => r.tipo === t).length;
  const quienes = (t) => reacciones.filter((r) => r.tipo === t).map((r) => nombreDe(d, r.persona_id)).join(', ');
  const total = reacciones.length;

  return html`<article class=${`publicacion bloque ${pub.fijada ? 'publicacion--fijada' : ''} ${pub.tipo && pub.tipo !== 'normal' ? `publicacion--${pub.tipo}` : ''}`} aria-labelledby=${`pub-${pub.id}`}>
    ${pub.oculta && html`<p class="publicacion__oculta">Oculta por los pastores: solo la ven su autor y los pastores.</p>`}
    ${pub.tipo === 'bienvenida' && html`<p class="publicacion__etiqueta"><span aria-hidden="true">🙌</span> Nuevo hermano</p>`}
    ${pub.tipo === 'oracion' && html`<p class="publicacion__etiqueta">${pub.respondida ? html`<span aria-hidden="true">✨</span> ¡Dios respondió esta oración!` : html`<span aria-hidden="true">🙏</span> Pedido de oración`}</p>`}
    ${pub.tipo === 'testimonio' && html`<p class="publicacion__etiqueta"><span aria-hidden="true">✨</span> Testimonio</p>`}
    ${pub.tipo === 'encuesta' && html`<p class="publicacion__etiqueta"><span aria-hidden="true">📊</span> Encuesta</p>`}
    <header class="publicacion__cabeza">
      <${Avatar} d=${d} id=${pub.persona_id} />
      <div class="publicacion__autor">
        <b id=${`pub-${pub.id}`}><${NombrePersona} d=${d} id=${pub.persona_id} /></b>
        <span><time datetime=${pub.creado_en} title=${fechaLarga.format(new Date(pub.creado_en))}>${haceCuanto(pub.creado_en)}</time>${pub.editado_en ? ' (editado)' : ''}${pub.fijada ? ' · Fijada por los pastores' : ''}</span>
      </div>
      ${html`<details class="menu-pub">
        <summary aria-label="Opciones de la publicación">⋯</summary>
        <div class="menu-pub__lista">
          ${esMia && html`<button onClick=${(e) => { e.target.closest('details').open = false; setEditando(true); }}>Editar texto</button>`}
          ${esMia && pub.tipo === 'oracion' && html`<button onClick=${(e) => { e.target.closest('details').open = false; respondio(); }}>${pub.respondida ? 'Quitar «Dios respondió»' : '¡Dios respondió!'}</button>`}
          ${p.veTodo && html`<button onClick=${(e) => { e.target.closest('details').open = false; fijar(); }}>${pub.fijada ? 'Quitar de arriba' : 'Fijar arriba'}</button>`}
          ${p.veTodo && html`<button onClick=${(e) => { e.target.closest('details').open = false; ocultar(!pub.oculta); }}>${pub.oculta ? 'Mostrar de nuevo' : 'Ocultar a todos'}</button>`}
          ${!esMia && html`<button onClick=${(e) => { e.target.closest('details').open = false; setReportar(true); }}>Reportar</button>`}
          ${(esMia || p.veTodo) && html`<button class="peligro" onClick=${(e) => { e.target.closest('details').open = false; borrar(); }}>Borrar</button>`}
        </div></details>`}
    </header>
    ${editando ? html`<div class="publicacion__editar">
        <textarea rows="4" maxlength="5000" value=${texto} onInput=${(e) => setTexto(e.target.value)} aria-label="Texto de la publicación"></textarea>
        <div class="fila-botones"><button class="boton boton--principal mini" onClick=${guardar}>Guardar cambios</button>
          <button class="boton boton--borde-oscuro mini" onClick=${() => { setTexto(pub.texto); setEditando(false); }}>Cancelar</button></div></div>`
      : pub.cita ? html`<blockquote class="publicacion__versiculo"><p>${pub.texto}</p>
          <footer><a href=${`#biblia/${pub.cita_ruta || ''}`.replace(/\/$/, '')}>${pub.cita}</a> · RVR1960</footer></blockquote>`
      : pub.texto && html`<p class="publicacion__texto"><${ConEnlaces} d=${d} texto=${pub.texto} /></p>`}
    ${pub.tipo === 'encuesta' && html`<${Encuesta} d=${d} pub=${pub} />`}
    ${pub.fotos?.length > 1 ? html`<${Album} pub=${pub} abrir=${abrirFoto} />` : pub.foto && html`<${FotoPublicacion} pub=${pub} abrir=${abrirFoto} />`}
    ${pub.tipo === 'oracion' && html`<div class="oracion">
      <button class=${`boton mini ${yoOro ? 'boton--principal' : 'boton--borde-oscuro'}`} aria-pressed=${yoOro} onClick=${orar}>
        ${yoOro ? '🙏 Estás orando' : '🙏 Estoy orando por ti'}</button>
      ${orando.length > 0 && html`<span class="oracion__quienes" title=${orando.map((x) => nombreDe(d, x)).join(', ')}>
        <span class="cumple-hoy__caras">${orando.slice(0, 5).map((x) => html`<${Retrato} key=${x} d=${d} id=${x} tam="c" />`)}</span>
        ${orando.length === 1 ? '1 hermano está orando' : `${orando.length} hermanos están orando`}</span>`}
      ${esMia && !pub.respondida && html`<button class="enlace" onClick=${respondio}>¡Dios respondió!</button>`}
    </div>`}
    ${pub.enlace && html`<${TarjetaEnlace} url=${pub.enlace} />`}
    ${(total > 0 || nComentarios > 0) && html`<p class="publicacion__resumen">
      ${REACCIONES.filter((r) => cuenta(r.id)).map((r) => html`<span title=${quienes(r.id)}>${r.texto} ${cuenta(r.id)}</span>`)}
      ${nComentarios > 0 && html`<button class="enlace" onClick=${() => setVerComentarios(!verComentarios)}>${nComentarios} ${nComentarios === 1 ? 'comentario' : 'comentarios'}</button>`}
    </p>`}
    <div class="publicacion__acciones" role="group" aria-label="Responder">
      ${REACCIONES.map((r) => html`<button key=${r.id} class=${`reaccion ${mia?.tipo === r.id ? 'reaccion--mia' : ''}`} aria-pressed=${mia?.tipo === r.id} onClick=${() => reaccionar(r.id)}>${r.texto}</button>`)}
      <button class="reaccion" aria-expanded=${verComentarios} onClick=${() => setVerComentarios(!verComentarios)}>Comentar</button>
    </div>
    ${verComentarios && html`<${Comentarios} d=${d} p=${p} pub=${pub} alCambiar=${(n) => setNComentarios((x) => x + n)} />`}
    ${reportar && html`<${Reportar} pub=${pub} cerrar=${() => setReportar(false)} />`}
  </article>`;
}

// ---------- Vista principal ----------
export function Comunidad({ d, p }) {
  const [limite, setLimite] = useState(POR_PAGINA);
  const [estado, setEstado] = useState({ lista: null, error: null, hayMas: false });
  const [nuevas, setNuevas] = useState(0);
  const [foto, setFoto] = useState(null);
  const [filtro, setFiltro] = useState('todas');
  const soloMias = filtro === 'mias';
  const setSoloMias = (v) => setFiltro(v ? 'mias' : 'todas');
  const [vista, setVista] = useState('muro');
  const compartir = (() => { try { return JSON.parse(sessionStorage.getItem('compartir-versiculo') || 'null'); } catch { return null; } })();

  const cargar = async () => {
    let q = sb.from('publicaciones').select('*, reacciones(persona_id,tipo), comentarios(count), oraciones_por(persona_id), encuesta_opciones(id,texto,orden)')
      .order('fijada', { ascending: false }).order('creado_en', { ascending: false }).limit(limite + 1);
    if (filtro === 'mias') q = q.eq('persona_id', d.yo.id);
    if (filtro === 'oracion') q = q.eq('tipo', 'oracion').eq('respondida', false);
    if (filtro === 'testimonios') q = q.or('tipo.eq.testimonio,and(tipo.eq.oracion,respondida.eq.true)');
    const r = await q;
    if (r.error) { setEstado((e) => ({ ...e, error: mensajeError(r.error) })); return; }
    const lista = r.data.slice(0, limite).map((x) => ({ ...x, autor: nombreDe(d, x.persona_id) }));
    setEstado({ lista, error: null, hayMas: r.data.length > limite });
    setNuevas(0);
  };
  useEffect(() => { cargar(); }, [limite, filtro]);
  useEffect(() => {
    const canal = sb.channel('comunidad')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'publicaciones' }, (m) => {
        if (m.new.persona_id !== d.yo.id) setNuevas((n) => n + 1);
      }).subscribe();
    return () => { sb.removeChannel(canal); };
  }, []);

  return html`<section class="vista contenedor comunidad">
    <header class="comunidad__cabeza">
      <h1>Comunidad</h1>
      <p class="vista__sub">Lo que los hermanos de Jesús Fuente de Vida comparten: testimonios, peticiones, fotos y enlaces. Solo lo ven los miembros aprobados.</p>
    </header>
    <div class="comunidad__vistas" role="tablist" aria-label="Comunidad">
      <button role="tab" class=${`reaccion ${vista === 'muro' ? 'reaccion--mia' : ''}`} aria-selected=${vista === 'muro'} onClick=${() => setVista('muro')}>Muro</button>
      <button role="tab" class=${`reaccion ${vista === 'hermanos' ? 'reaccion--mia' : ''}`} aria-selected=${vista === 'hermanos'} onClick=${() => setVista('hermanos')}>Hermanos</button>
      ${p.veTodo && html`<button role="tab" class=${`reaccion ${vista === 'reportes' ? 'reaccion--mia' : ''}`} aria-selected=${vista === 'reportes'} onClick=${() => setVista('reportes')}>Reportes</button>`}
    </div>
    ${vista === 'hermanos' ? html`<${Hermanos} d=${d} />` : vista === 'reportes' ? html`<${Reportes} d=${d} />` : html`<div class="comunidad__columnas">
      <div class="comunidad__muro">
        <${CumpleanosHoy} d=${d} />
        <${Redactor} key=${compartir?.cita || 'nuevo'} d=${d} inicial=${compartir}
          alPublicar=${() => { sessionStorage.removeItem('compartir-versiculo'); if (soloMias || limite !== POR_PAGINA) { setSoloMias(false); setLimite(POR_PAGINA); } else cargar(); }} />
        ${nuevas > 0 && html`<button class="boton boton--principal comunidad__nuevas" onClick=${() => { window.scrollTo({ top: 0, behavior: 'smooth' }); cargar(); }}>
          ${nuevas === 1 ? 'Hay 1 publicación nueva' : `Hay ${nuevas} publicaciones nuevas`}</button>`}
        <div class="comunidad__filtro" role="group" aria-label="Qué publicaciones ver">
          ${[['todas', 'Todas'], ['oracion', 'Oración'], ['testimonios', 'Testimonios'], ['mias', 'Mías']].map(([v, t]) => html`<button key=${v}
            class=${`reaccion ${filtro === v ? 'reaccion--mia' : ''}`} aria-pressed=${filtro === v} onClick=${() => setFiltro(v)}>${t}</button>`)}
        </div>
        ${estado.error && html`<${ErrorCarga} error=${estado.error} reintentar=${cargar} />`}
        ${!estado.lista && !estado.error ? html`<${Cargando} />`
          : estado.lista?.length === 0 ? html`<p class="vacio bloque">${{ mias: 'Todavía no has publicado nada.', oracion: 'No hay pedidos de oración pendientes.', testimonios: 'Todavía no hay testimonios. ¡Comparte lo que Dios ha hecho!' }[filtro] || 'Todavía no hay publicaciones. ¡Sé el primero en compartir algo con la iglesia!'}</p>`
          : estado.lista?.map((pub) => html`<${Publicacion} key=${`${pub.id}-${pub.editado_en}-${pub.fijada}-${pub.respondida}-${pub.oculta}`} d=${d} p=${p} pub=${pub} recargar=${cargar} abrirFoto=${setFoto} />`)}
        ${estado.hayMas && html`<button class="boton boton--borde-oscuro" onClick=${() => setLimite(limite + POR_PAGINA)}>Ver publicaciones anteriores</button>`}
      </div>
      <aside class="comunidad__lado">
        <div class="bloque">
          <h2>Para publicar con amor</h2>
          <blockquote class="comunidad__versiculo">«Ninguna palabra corrompida salga de vuestra boca, sino la que sea buena para la necesaria edificación, a fin de dar gracia a los oyentes.»<footer>Efesios 4:29</footer></blockquote>
          <ul class="comunidad__reglas">
            <li>Comparte lo que edifica: testimonios, fotos de la iglesia, peticiones de oración.</li>
            <li>No publiques datos privados de otras personas sin su permiso.</li>
            <li>Los pastores pueden fijar o quitar publicaciones.</li>
          </ul>
        </div>
        <a class="bloque comunidad__biblia" href="#biblia">
          <b>Biblia de estudio</b>
          <span>Lee la Reina-Valera 1960, subraya, toma notas y sigue tu plan de lectura.</span>
        </a>
      </aside>
    </div>`}
    ${foto && html`<${VisorFoto} url=${foto} cerrar=${() => setFoto(null)} />`}
  </section>`;
}

// ---------- Reportar (cualquiera) ----------
const MOTIVOS = ['No es apropiado para la iglesia', 'Ofende o falta el respeto', 'Es publicidad o engaño', 'Comparte datos privados de alguien'];
function Reportar({ pub, comentario, cerrar }) {
  const [motivo, setMotivo] = useState('');
  const [enviando, setEnviando] = useState(false);
  const enviar = async (e) => {
    e.preventDefault();
    if (!motivo.trim()) { avisar('Elige o escribe el motivo.'); return; }
    setEnviando(true);
    const { error } = await sb.from('reportes').insert({ publicacion_id: pub.id, comentario_id: comentario?.id || null, motivo: motivo.trim().slice(0, 300) });
    setEnviando(false);
    if (error) { avisar(error.code === '23505' ? 'Ya lo habías reportado. Los pastores lo están revisando.' : mensajeError(error)); return; }
    toast('Gracias. Los pastores lo revisarán.'); cerrar();
  };
  return html`<${Modal} titulo=${comentario ? 'Reportar comentario' : 'Reportar publicación'} cerrar=${cerrar}>
    <form class="formulario formulario--plano reportar" onSubmit=${enviar}>
      <p>Solo lo verán los pastores. Quien publicó no sabrá quién lo reportó.</p>
      <div class="reportar__motivos">${MOTIVOS.map((m) => html`<button type="button" key=${m} class=${`reaccion ${motivo === m ? 'reaccion--mia' : ''}`} onClick=${() => setMotivo(m)}>${m}</button>`)}</div>
      <label for="rep-motivo">Motivo</label>
      <textarea id="rep-motivo" rows="2" maxlength="300" value=${motivo} onInput=${(e) => setMotivo(e.target.value)}></textarea>
      <div class="fila-botones"><button class="boton boton--principal" disabled=${enviando}>${enviando ? 'Enviando…' : 'Enviar reporte'}</button>
        <button type="button" class="boton boton--borde-oscuro" onClick=${cerrar}>Cancelar</button></div>
    </form>
  <//>`;
}

// ---------- Reportes (pastores y administración) ----------
function Reportes({ d }) {
  const [lista, setLista] = useState(null);
  const cargar = async () => {
    const r = await sb.from('reportes').select('*, publicacion:publicaciones(id,texto,persona_id,oculta,foto,fotos), comentario:comentarios(id,texto,persona_id)')
      .eq('estado', 'pendiente').order('creado_en', { ascending: false });
    if (r.error) { avisar(mensajeError(r.error)); setLista([]); return; }
    setLista(r.data);
  };
  useEffect(() => { cargar(); }, []);
  const resolver = async (rep) => sb.from('reportes').update({ estado: 'resuelto', resuelto_por: d.yo.id })
    .eq(rep.comentario_id ? 'comentario_id' : 'publicacion_id', rep.comentario_id || rep.publicacion_id).eq('estado', 'pendiente');
  const accion = async (rep, que) => {
    if (que === 'borrar' && !(await confirmar(`¿Borrar ${rep.comentario_id ? 'este comentario' : 'esta publicación'}? No se puede deshacer.`, { si: 'Borrar' }))) return;
    let error = null;
    if (que === 'ocultar') ({ error } = await sb.from('publicaciones').update({ oculta: true }).eq('id', rep.publicacion_id));
    if (que === 'borrar') ({ error } = rep.comentario_id ? await sb.from('comentarios').delete().eq('id', rep.comentario_id)
      : await sb.from('publicaciones').delete().eq('id', rep.publicacion_id));
    if (error) { avisar(mensajeError(error)); return; }
    if (que !== 'borrar') await resolver(rep);
    toast({ ocultar: 'Publicación ocultada.', borrar: 'Borrado.', dejar: 'Reporte cerrado.' }[que]);
    cargar();
  };
  if (!lista) return html`<${Cargando} />`;
  if (!lista.length) return html`<p class="vacio bloque">No hay reportes pendientes.</p>`;
  return html`<ul class="reportes">${lista.map((rep) => {
    const obj = rep.comentario || rep.publicacion;
    if (!obj) return null;
    return html`<li class="reportes__item bloque" key=${rep.id}>
      <p class="reportes__motivo"><b>${rep.comentario_id ? 'Comentario reportado' : 'Publicación reportada'}</b> · ${rep.motivo}</p>
      <p class="fila__detalle">Lo reportó <${NombrePersona} d=${d} id=${rep.persona_id} /> · ${haceCuanto(rep.creado_en)}</p>
      <blockquote class="reportes__contenido"><${NombrePersona} d=${d} id=${obj.persona_id} />: ${obj.texto || '(solo fotos)'}</blockquote>
      <div class="fila-botones">
        ${!rep.comentario_id && !rep.publicacion?.oculta && html`<button class="boton boton--borde-oscuro mini" onClick=${() => accion(rep, 'ocultar')}>Ocultar</button>`}
        <button class="boton boton--peligro mini" onClick=${() => accion(rep, 'borrar')}>Borrar</button>
        <button class="boton boton--borde-oscuro mini" onClick=${() => accion(rep, 'dejar')}>Dejar como está</button>
      </div></li>`;
  })}</ul>`;
}
