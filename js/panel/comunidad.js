// Comunidad: publicaciones de los hermanos con texto, foto y enlace; «Amén» y comentarios.
import { html, useState, useEffect, useRef, toast, avisar, confirmar, datosDe, Cargando, ErrorCarga } from './ui.js';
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

function ConEnlaces({ texto }) {
  const partes = [];
  let ultimo = 0;
  for (const m of texto.matchAll(URL_RE)) {
    partes.push(texto.slice(ultimo, m.index));
    partes.push(html`<a href=${m[0]} target="_blank" rel="noopener nofollow">${m[0].replace(/^https?:\/\/(www\.)?/, '').slice(0, 48)}${m[0].length > 56 ? '…' : ''}</a>`);
    ultimo = m.index + m[0].length;
  }
  partes.push(texto.slice(ultimo));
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

// ---------- Escribir una publicación ----------
function Redactor({ d, alPublicar, inicial }) {
  const [texto, setTexto] = useState(inicial?.texto || '');
  const [enlace, setEnlace] = useState('');
  const [verEnlace, setVerEnlace] = useState(false);
  const [foto, setFoto] = useState(null);           // { blob, tipo, ext, ancho, alto, vista }
  const [enviando, setEnviando] = useState(false);
  const archivo = useRef();
  const cita = inicial?.cita || null;

  useEffect(() => () => foto?.vista && URL.revokeObjectURL(foto.vista), [foto]);

  const elegirFoto = async (f) => {
    if (!f) return;
    try { const c = await comprimirImagen(f); setFoto({ ...c, vista: URL.createObjectURL(c.blob) }); }
    catch (e) { avisar(e.message); }
  };
  const publicar = async (e) => {
    e.preventDefault();
    const t = texto.trim();
    let en = enlace.trim();
    if (en && !/^https?:\/\//i.test(en)) en = `https://${en}`;
    if (en) { try { new URL(en); } catch { avisar('Ese enlace no es válido. Cópialo completo desde el navegador.'); return; } }
    if (!en) en = t.match(URL_RE)?.[0] || '';
    if (!t && !foto && !en) { avisar('Escribe algo, agrega una foto o un enlace.'); return; }
    setEnviando(true);
    let ruta = null;
    try {
      if (foto) {
        ruta = `${d.yo.id}/${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${foto.ext}`;
        const { error } = await sb.storage.from(BALDE).upload(ruta, foto.blob, { contentType: foto.tipo, cacheControl: '31536000' });
        if (error) throw error;
      }
      const { error } = await sb.from('publicaciones').insert({
        persona_id: d.yo.id, texto: t, enlace: en || null, foto: ruta,
        ancho: foto?.ancho || null, alto: foto?.alto || null, cita, cita_ruta: inicial?.ruta || null,
      });
      if (error) throw error;
      setTexto(''); setEnlace(''); setVerEnlace(false); setFoto(null);
      toast('Publicado.');
      alPublicar?.();
    } catch (err) {
      if (ruta) sb.storage.from(BALDE).remove([ruta]);
      avisar(mensajeError(err));
    } finally { setEnviando(false); }
  };

  return html`<form class="redactor bloque" onSubmit=${publicar}
    onPaste=${(e) => { const f = [...(e.clipboardData?.files || [])].find((x) => x.type.startsWith('image/')); if (f) { e.preventDefault(); elegirFoto(f); } }}>
    <div class="redactor__fila">
      <${Avatar} d=${d} id=${d.yo.id} />
      <label class="solo-lectores" for="redactor-texto">Escribe tu publicación</label>
      <textarea id="redactor-texto" rows=${texto.length > 120 || cita ? 4 : 2} maxlength="5000" value=${texto} onInput=${(e) => setTexto(e.target.value)}
        placeholder=${`¿Qué quieres compartir con la iglesia, ${d.yo.nombre.split(' ')[0]}? Un testimonio, una petición, una foto…`}></textarea>
    </div>
    ${cita && html`<p class="redactor__cita">Compartiendo ${cita} (RVR1960)</p>`}
    ${foto && html`<div class="redactor__foto"><img src=${foto.vista} alt="Foto que vas a publicar" />
      <button type="button" class="boton boton--peligro mini" onClick=${() => setFoto(null)}>Quitar foto</button></div>`}
    ${verEnlace && html`<label class="redactor__enlace">Enlace
      <input type="url" inputmode="url" placeholder="https://…" value=${enlace} onInput=${(e) => setEnlace(e.target.value)} maxlength="1000" /></label>`}
    <div class="redactor__acciones">
      <input ref=${archivo} type="file" accept="image/*" hidden onChange=${(e) => { elegirFoto(e.target.files[0]); e.target.value = ''; }} />
      <button type="button" class="boton boton--borde-oscuro mini" onClick=${() => archivo.current.click()}>Foto</button>
      <button type="button" class="boton boton--borde-oscuro mini" aria-pressed=${verEnlace} onClick=${() => setVerEnlace(!verEnlace)}>Enlace</button>
      <button class="boton boton--principal" disabled=${enviando}>${enviando ? 'Publicando…' : 'Publicar'}</button>
    </div>
  </form>`;
}

// ---------- Comentarios ----------
function Comentarios({ d, p, pub, alCambiar }) {
  const [lista, setLista] = useState(null);
  const [texto, setTexto] = useState('');
  const [enviando, setEnviando] = useState(false);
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
    const { error } = await sb.from('comentarios').insert({ publicacion_id: pub.id, persona_id: d.yo.id, texto: t });
    setEnviando(false);
    if (error) { avisar(mensajeError(error)); return; }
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
        <p><${ConEnlaces} texto=${c.texto} /></p>
        ${(c.persona_id === d.yo.id || pub.persona_id === d.yo.id || p.veTodo) && html`<button class="enlace mini" onClick=${() => borrar(c)}>Borrar</button>`}
      </div></div>`)}
    <form class="comentario comentario--nuevo" onSubmit=${comentar}>
      <${Avatar} d=${d} id=${d.yo.id} chico />
      <label class="solo-lectores" for=${`com-${pub.id}`}>Escribe un comentario</label>
      <input id=${`com-${pub.id}`} value=${texto} maxlength="2000" placeholder="Escribe un comentario…" onInput=${(e) => setTexto(e.target.value)} />
      <button class="boton boton--principal mini" disabled=${enviando || !texto.trim()}>Comentar</button>
    </form>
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
    if (pub.foto) sb.storage.from(BALDE).remove([pub.foto]);
    toast('Publicación borrada.'); recargar();
  };
  const guardar = async () => {
    const t = texto.trim();
    if (!t && !pub.foto && !pub.enlace) { avisar('La publicación no puede quedar vacía.'); return; }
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
    ${pub.tipo === 'bienvenida' && html`<p class="publicacion__etiqueta"><span aria-hidden="true">🙌</span> Nuevo hermano</p>`}
    <header class="publicacion__cabeza">
      <${Avatar} d=${d} id=${pub.persona_id} />
      <div class="publicacion__autor">
        <b id=${`pub-${pub.id}`}><${NombrePersona} d=${d} id=${pub.persona_id} /></b>
        <span><time datetime=${pub.creado_en} title=${fechaLarga.format(new Date(pub.creado_en))}>${haceCuanto(pub.creado_en)}</time>${pub.editado_en ? ' (editado)' : ''}${pub.fijada ? ' · Fijada por los pastores' : ''}</span>
      </div>
      ${(esMia || p.veTodo) && html`<details class="menu-pub">
        <summary aria-label="Opciones de la publicación">⋯</summary>
        <div class="menu-pub__lista">
          ${esMia && html`<button onClick=${(e) => { e.target.closest('details').open = false; setEditando(true); }}>Editar texto</button>`}
          ${p.veTodo && html`<button onClick=${(e) => { e.target.closest('details').open = false; fijar(); }}>${pub.fijada ? 'Quitar de arriba' : 'Fijar arriba'}</button>`}
          <button class="peligro" onClick=${(e) => { e.target.closest('details').open = false; borrar(); }}>Borrar</button>
        </div></details>`}
    </header>
    ${editando ? html`<div class="publicacion__editar">
        <textarea rows="4" maxlength="5000" value=${texto} onInput=${(e) => setTexto(e.target.value)} aria-label="Texto de la publicación"></textarea>
        <div class="fila-botones"><button class="boton boton--principal mini" onClick=${guardar}>Guardar cambios</button>
          <button class="boton boton--borde-oscuro mini" onClick=${() => { setTexto(pub.texto); setEditando(false); }}>Cancelar</button></div></div>`
      : pub.cita ? html`<blockquote class="publicacion__versiculo"><p>${pub.texto}</p>
          <footer><a href=${`#biblia/${pub.cita_ruta || ''}`.replace(/\/$/, '')}>${pub.cita}</a> · RVR1960</footer></blockquote>`
      : pub.texto && html`<p class="publicacion__texto"><${ConEnlaces} texto=${pub.texto} /></p>`}
    ${pub.foto && html`<${FotoPublicacion} pub=${pub} abrir=${abrirFoto} />`}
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
  </article>`;
}

// ---------- Vista principal ----------
export function Comunidad({ d, p }) {
  const [limite, setLimite] = useState(POR_PAGINA);
  const [estado, setEstado] = useState({ lista: null, error: null, hayMas: false });
  const [nuevas, setNuevas] = useState(0);
  const [foto, setFoto] = useState(null);
  const [soloMias, setSoloMias] = useState(false);
  const [vista, setVista] = useState('muro');
  const compartir = (() => { try { return JSON.parse(sessionStorage.getItem('compartir-versiculo') || 'null'); } catch { return null; } })();

  const cargar = async () => {
    let q = sb.from('publicaciones').select('*, reacciones(persona_id,tipo), comentarios(count)')
      .order('fijada', { ascending: false }).order('creado_en', { ascending: false }).limit(limite + 1);
    if (soloMias) q = q.eq('persona_id', d.yo.id);
    const r = await q;
    if (r.error) { setEstado((e) => ({ ...e, error: mensajeError(r.error) })); return; }
    const lista = r.data.slice(0, limite).map((x) => ({ ...x, autor: nombreDe(d, x.persona_id) }));
    setEstado({ lista, error: null, hayMas: r.data.length > limite });
    setNuevas(0);
  };
  useEffect(() => { cargar(); }, [limite, soloMias]);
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
    </div>
    ${vista === 'hermanos' ? html`<${Hermanos} d=${d} />` : html`<div class="comunidad__columnas">
      <div class="comunidad__muro">
        <${CumpleanosHoy} d=${d} />
        <${Redactor} key=${compartir?.cita || 'nuevo'} d=${d} inicial=${compartir}
          alPublicar=${() => { sessionStorage.removeItem('compartir-versiculo'); if (soloMias || limite !== POR_PAGINA) { setSoloMias(false); setLimite(POR_PAGINA); } else cargar(); }} />
        ${nuevas > 0 && html`<button class="boton boton--principal comunidad__nuevas" onClick=${() => { window.scrollTo({ top: 0, behavior: 'smooth' }); cargar(); }}>
          ${nuevas === 1 ? 'Hay 1 publicación nueva' : `Hay ${nuevas} publicaciones nuevas`}</button>`}
        <div class="comunidad__filtro" role="group" aria-label="Qué publicaciones ver">
          <button class=${`reaccion ${!soloMias ? 'reaccion--mia' : ''}`} aria-pressed=${!soloMias} onClick=${() => setSoloMias(false)}>Todas</button>
          <button class=${`reaccion ${soloMias ? 'reaccion--mia' : ''}`} aria-pressed=${soloMias} onClick=${() => setSoloMias(true)}>Mis publicaciones</button>
        </div>
        ${estado.error && html`<${ErrorCarga} error=${estado.error} reintentar=${cargar} />`}
        ${!estado.lista && !estado.error ? html`<${Cargando} />`
          : estado.lista?.length === 0 ? html`<p class="vacio bloque">${soloMias ? 'Todavía no has publicado nada.' : 'Todavía no hay publicaciones. ¡Sé el primero en compartir algo con la iglesia!'}</p>`
          : estado.lista?.map((pub) => html`<${Publicacion} key=${`${pub.id}-${pub.editado_en}-${pub.fijada}`} d=${d} p=${p} pub=${pub} recargar=${cargar} abrirFoto=${setFoto} />`)}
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
