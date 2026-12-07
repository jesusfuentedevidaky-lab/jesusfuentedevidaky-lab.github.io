// Predicación: herramienta para que pastores, pastoras y predicadores preparen su prédica.
// Cada prédica es privada de quien la escribe (migración 042). Las citas se
// comprueban con la tabla de versículos por capítulo (sin depender de una Biblia conectada) y, al marcar
// la prédica como «lista», Proyección los ve.
import { html, useState, useEffect, useRef, useConsulta, datosDe, Cargando, ErrorCarga, Campo, toast, confirmar } from './ui.js';
import { sb, mensajeError } from '../conexion.js';
import { leerCita, refLibro } from './biblia.js';
import { VERSOS } from './versos-por-capitulo.js';
import { PersonaFila } from './retrato.js';

const VACIO = { introduccion: '', puntos: [{ titulo: '', desarrollo: '' }], conclusion: '', llamado: '', notas: '' };
const fechaLarga = (f) => { if (!f) return 'Sin fecha'; const t = new Date(`${f}T12:00`).toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }); return t[0].toUpperCase() + t.slice(1); };
const fechaCorta = (f) => f ? new Date(`${f}T12:00`).toLocaleDateString('es', { day: 'numeric', month: 'short', year: 'numeric' }) : 'Sin fecha';

// Abreviaturas comunes que el lector de citas no reconoce por sí solo.
const ABREV = { jn: 'juan', jua: 'juan', mt: 'mateo', mr: 'marcos', mc: 'marcos', lc: 'lucas', ro: 'romanos', gn: 'genesis', ex: 'exodo',
  lv: 'levitico', nm: 'numeros', dt: 'deuteronomio', jos: 'josue', jue: 'jueces', sal: 'salmos', sl: 'salmos', pr: 'proverbios', prov: 'proverbios',
  ec: 'eclesiastes', is: 'isaias', jer: 'jeremias', ez: 'ezequiel', dn: 'daniel', os: 'oseas', hch: 'hechos', ga: 'galatas', gl: 'galatas',
  ef: 'efesios', fil: 'filipenses', flp: 'filipenses', col: 'colosenses', heb: 'hebreos', stg: 'santiago', ap: 'apocalipsis', apoc: 'apocalipsis' };
const expandir = (t) => t.trim().replace(/^([1-3]\s?)?([a-zA-ZñÑáéíóúÁÉÍÓÚ]+)\.?(?=\s+\d)/, (m, num = '', nom) => `${num}${ABREV[nom.toLowerCase()] || nom}`);

// Comprueba la cita con la tabla de versículos (sin Biblia conectada) y la devuelve bien escrita.
export async function buscarPasaje(entrada) {
  entrada = expandir(entrada);
  const c = leerCita(entrada);
  if (!c) {
    const libro = leerCita(entrada.replace(/(\s)\d{1,3}/, '$11'));   // ¿el libro existe y el capítulo se pasa?
    if (libro) throw new Error(`${refLibro(libro.id)} solo tiene ${VERSOS[libro.id].length} capítulos.`);
    throw new Error('No reconozco esa cita. Escríbela así: Juan 3:16 o Romanos 8:28-30.');
  }
  const nombre = refLibro(c.id);
  const max = VERSOS[c.id]?.[c.cap - 1];
  if (!max) throw new Error(`${nombre} no tiene capítulo ${c.cap}.`);
  if (!c.vers) return { referencia: `${nombre} ${c.cap}`, texto: '' };
  const fin = Number((entrada.match(/[:.]\s*\d{1,3}\s*[-–]\s*(\d{1,3})/) || [])[1]) || 0;
  if (c.vers > max) throw new Error(`${nombre} ${c.cap} solo tiene ${max} versículos.`);
  if (fin && fin < c.vers) throw new Error('El último versículo debe ir después del primero.');
  if (fin > max) throw new Error(`${nombre} ${c.cap} solo tiene ${max} versículos.`);
  return { referencia: `${nombre} ${c.cap}:${c.vers}${fin > c.vers ? `-${fin}` : ''}`, texto: '' };
}

// Memoria de la iglesia (migración 043): si alguien ya pegó el texto de esta cita, se usa solo.
// Para un pasaje («Juan 3:16-18») también sirve si están guardados todos sus versículos sueltos.
async function textoGuardado(referencia) {
  const m = referencia.match(/^(.+):(\d+)-(\d+)$/);
  const refs = m ? [referencia, ...Array.from({ length: Number(m[3]) - Number(m[2]) + 1 }, (_, i) => `${m[1]}:${Number(m[2]) + i}`)] : [referencia];
  const { data } = await sb.from('textos_biblicos').select('referencia,texto').in('referencia', refs);
  const mapa = new Map((data || []).map((x) => [x.referencia, x.texto]));
  if (mapa.has(referencia)) return mapa.get(referencia);
  if (m && refs.slice(1).every((r) => mapa.has(r))) return refs.slice(1).map((r) => `${r.split(':')[1]} ${mapa.get(r)}`).join(' ');
  return '';
}
async function recordarTexto(referencia, texto) {
  await sb.from('textos_biblicos').upsert({ referencia, texto }, { onConflict: 'referencia' });
}

export function Predicacion({ d }) {
  const { datos, error, cargando, recargar } = useConsulta(async () =>
    datosDe(await sb.from('predicas').select('id,titulo,fecha,estado,actualizado_en').order('fecha', { ascending: false, nullsFirst: true })), []);
  const [actual, setActual] = useState(null);
  const [pulpito, setPulpito] = useState(false);

  const nueva = async () => {
    const { data, error: e } = await sb.from('predicas').insert({ titulo: '', contenido: VACIO }).select('id').single();
    if (e) { toast(mensajeError(e), false); return; }
    await recargar(); setActual(data.id);
  };

  if (actual && pulpito) return html`<${Pulpito} id=${actual} d=${d} cerrar=${() => setPulpito(false)} />`;
  return html`<section class="vista contenedor predicacion">
    <h1>Predicación</h1>
    <div class="predicacion__rejilla">
      <aside class="bloque predicacion__lista">
        <button class="boton boton--principal" type="button" onClick=${nueva}>Nueva prédica</button>
        ${cargando ? html`<${Cargando} />` : error ? html`<${ErrorCarga} error=${error} reintentar=${recargar} />`
          : !datos.length ? html`<p class="ayuda">Aún no tienes prédicas.</p>`
          : html`<ul class="predicas">${datos.map((x) => html`<li key=${x.id}>
              <button type="button" class=${`predica-item ${x.id === actual ? 'predica-item--activa' : ''}`} onClick=${() => setActual(x.id)}>
                <b>${x.titulo || 'Sin título'}</b>
                <small>${fechaCorta(x.fecha)} · ${x.estado === 'lista' ? 'Lista' : 'Borrador'}</small>
              </button></li>`)}</ul>`}
      </aside>
      <div>
        ${actual ? html`<${Editor} key=${actual} id=${actual} alCambiar=${recargar} alBorrar=${() => { setActual(null); recargar(); }} pulpito=${() => setPulpito(true)} />`
          : html`<div class="bloque predicacion__vacio"><p>Elige una prédica de la lista o empieza una nueva.</p></div>`}
      </div>
    </div>
  </section>`;
}

function Editor({ id, alCambiar, alBorrar, pulpito }) {
  const [f, setF] = useState(null);
  const [vers, setVers] = useState([]);
  const [estado, setEstado] = useState('');      // '', 'guardando', 'guardado', 'error'
  const [cita, setCita] = useState('');
  const [buscando, setBuscando] = useState(false);
  const espera = useRef(null);
  const ultimo = useRef(null);

  useEffect(() => {
    (async () => {
      const [a, b] = await Promise.all([
        sb.from('predicas').select('id,titulo,fecha,texto_base,contenido,estado').eq('id', id).single(),
        sb.from('predica_versiculos').select('id,orden,referencia,texto').eq('predica_id', id).order('orden'),
      ]);
      if (a.error) { toast(mensajeError(a.error), false); return; }
      setF({ ...a.data, contenido: { ...VACIO, ...(a.data.contenido || {}) } });
      setVers(b.data || []);
    })();
    return () => { if (espera.current) { clearTimeout(espera.current); guardar(ultimo.current); } };
  }, [id]);

  async function guardar(x) {
    if (!x) return;
    espera.current = null;
    setEstado('guardando');
    const { error } = await sb.from('predicas').update({ titulo: x.titulo, fecha: x.fecha || null, texto_base: x.texto_base, contenido: x.contenido, estado: x.estado }).eq('id', id);
    setEstado(error ? 'error' : 'guardado');
    if (error) toast(mensajeError(error), false); else alCambiar();
  }
  const cambiar = (nuevo) => {
    setF(nuevo); ultimo.current = nuevo; setEstado('');
    clearTimeout(espera.current);
    espera.current = setTimeout(() => guardar(nuevo), 1200);
  };
  if (!f) return html`<${Cargando} />`;
  const c = f.contenido;
  const campo = (k) => (e) => cambiar({ ...f, [k]: e.target.value });
  const parte = (k) => (e) => cambiar({ ...f, contenido: { ...c, [k]: e.target.value } });
  const punto = (i, k) => (e) => cambiar({ ...f, contenido: { ...c, puntos: c.puntos.map((pt, j) => j === i ? { ...pt, [k]: e.target.value } : pt) } });
  const moverPunto = (i, paso) => { const p2 = [...c.puntos]; const j = i + paso; if (j < 0 || j >= p2.length) return; [p2[i], p2[j]] = [p2[j], p2[i]]; cambiar({ ...f, contenido: { ...c, puntos: p2 } }); };
  const quitarPunto = async (i) => { if (await confirmar('¿Quitar este punto de la prédica?', { si: 'Quitar punto' })) cambiar({ ...f, contenido: { ...c, puntos: c.puntos.filter((_, j) => j !== i) } }); };

  const anadir = async (entrada) => {
    const t = (entrada ?? cita).trim();
    if (!t) return;
    setBuscando(true);
    try {
      const { referencia } = await buscarPasaje(t);
      const texto = await textoGuardado(referencia);
      const orden = (vers.at(-1)?.orden || 0) + 1;
      const { data, error } = await sb.from('predica_versiculos').insert({ predica_id: id, orden, referencia, texto }).select('id,orden,referencia,texto').single();
      if (error) throw error;
      setVers([...vers, data]); if (entrada === undefined) setCita('');
      toast(texto ? `${referencia} añadido con su texto` : `${referencia} añadido`);
    } catch (e) { toast(mensajeError(e), false); }
    setBuscando(false);
  };
  const moverVers = async (i, paso) => {
    const j = i + paso; if (j < 0 || j >= vers.length) return;
    const a = vers[i], b = vers[j];
    const nuevo = [...vers]; nuevo[i] = { ...b, orden: a.orden }; nuevo[j] = { ...a, orden: b.orden };
    setVers(nuevo);
    const r = await Promise.all([sb.from('predica_versiculos').update({ orden: b.orden }).eq('id', a.id), sb.from('predica_versiculos').update({ orden: a.orden }).eq('id', b.id)]);
    if (r.some((x) => x.error)) toast('No se pudo cambiar el orden. Recarga la página.', false);
  };
  const quitarVers = async (v) => {
    if (!(await confirmar(`¿Quitar ${v.referencia} de la prédica?`, { si: 'Quitar versículo' }))) return;
    const { error } = await sb.from('predica_versiculos').delete().eq('id', v.id);
    if (error) toast(mensajeError(error), false); else setVers(vers.filter((x) => x.id !== v.id));
  };
  const guardarTexto = async (v, texto) => {
    const t = texto.trim();
    if (!t) return;
    const { error } = await sb.from('predica_versiculos').update({ texto: t.slice(0, 6000) }).eq('id', v.id);
    if (error) { toast(mensajeError(error), false); return; }
    setVers(vers.map((x) => x.id === v.id ? { ...x, texto: t } : x));
    await recordarTexto(v.referencia, t.slice(0, 6000));
    toast('Texto guardado. La próxima vez que alguien añada esta cita, saldrá solo.');
  };
  const borrar = async () => {
    if (!(await confirmar('¿Eliminar esta prédica? No se puede deshacer.', { si: 'Eliminar prédica' }))) return;
    clearTimeout(espera.current); espera.current = null;
    const { error } = await sb.from('predicas').delete().eq('id', id);
    if (error) toast(mensajeError(error), false); else { toast('Prédica eliminada'); alBorrar(); }
  };
  const lista = f.estado === 'lista';

  return html`<div class="predica-editor">
    <div class="predica-editor__barra">
      <span class=${`guardado guardado--${estado || 'nada'}`} role="status">${estado === 'guardando' ? 'Guardando…' : estado === 'guardado' ? 'Guardado' : estado === 'error' ? 'No se guardó' : ''}</span>
      <button class="boton boton--borde-oscuro mini" type="button" onClick=${() => { if (espera.current) { clearTimeout(espera.current); guardar(ultimo.current); } pulpito(); }}>Modo púlpito</button>
      <button class="enlace enlace--peligro" type="button" onClick=${borrar}>Eliminar</button>
    </div>

    <div class="bloque">
      <${Campo} id="pr-titulo" etiqueta="Título"><input id="pr-titulo" value=${f.titulo} maxlength="200" onInput=${campo('titulo')} /><//>
      <div class="fila-campos">
        <${Campo} id="pr-fecha" etiqueta="Fecha en que se predica"><input id="pr-fecha" type="date" value=${f.fecha || ''} onInput=${campo('fecha')} /><//>
        <${Campo} id="pr-base" etiqueta="Texto base"><div class="predica-base">
          <input id="pr-base" value=${f.texto_base} maxlength="120" placeholder="Juan 4:13-14" onInput=${campo('texto_base')} />
          <button class="boton boton--borde-oscuro mini" type="button" disabled=${!f.texto_base.trim() || buscando} onClick=${() => anadir(f.texto_base)}>Añadir a versículos</button></div><//>
      </div>
      <label class="interruptor predica-lista"><input type="checkbox" checked=${lista} onChange=${(e) => { cambiar({ ...f, estado: e.target.checked ? 'lista' : 'borrador' }); }} />
        Lista: Proyección puede ver los versículos</label>
    </div>

    <div class="bloque">
      <h2>Bosquejo</h2>
      <${Campo} id="pr-intro" etiqueta="Introducción"><textarea id="pr-intro" rows="4" value=${c.introduccion} onInput=${parte('introduccion')} /><//>
      ${c.puntos.map((pt, i) => html`<fieldset class="predica-punto" key=${i}>
        <legend>Punto ${i + 1}</legend>
        <div class="predica-punto__acciones">
          <button class="enlace" type="button" disabled=${i === 0} onClick=${() => moverPunto(i, -1)} aria-label="Subir punto">Subir</button>
          <button class="enlace" type="button" disabled=${i === c.puntos.length - 1} onClick=${() => moverPunto(i, 1)} aria-label="Bajar punto">Bajar</button>
          ${c.puntos.length > 1 && html`<button class="enlace enlace--peligro" type="button" onClick=${() => quitarPunto(i)}>Quitar</button>`}
        </div>
        <${Campo} id=${`pr-p${i}`} etiqueta="Idea principal"><input id=${`pr-p${i}`} value=${pt.titulo} onInput=${punto(i, 'titulo')} /><//>
        <${Campo} id=${`pr-d${i}`} etiqueta="Desarrollo"><textarea id=${`pr-d${i}`} rows="5" value=${pt.desarrollo} onInput=${punto(i, 'desarrollo')} /><//>
      </fieldset>`)}
      <p><button class="boton boton--borde-oscuro mini" type="button" onClick=${() => cambiar({ ...f, contenido: { ...c, puntos: [...c.puntos, { titulo: '', desarrollo: '' }] } })}>Añadir punto</button></p>
      <${Campo} id="pr-conc" etiqueta="Conclusión"><textarea id="pr-conc" rows="4" value=${c.conclusion} onInput=${parte('conclusion')} /><//>
      <${Campo} id="pr-llamado" etiqueta="Llamado y oración final"><textarea id="pr-llamado" rows="3" value=${c.llamado} onInput=${parte('llamado')} /><//>
      <${Campo} id="pr-notas" etiqueta="Ilustraciones y notas personales"><textarea id="pr-notas" rows="3" value=${c.notas} onInput=${parte('notas')} /><//>
    </div>

    <div class="bloque">
      <h2>Versículos</h2>
      <form class="predica-cita" onSubmit=${(e) => { e.preventDefault(); anadir(); }}>
        <label class="solo-lectores" for="pr-cita">Cita bíblica</label>
        <input id="pr-cita" value=${cita} placeholder="Romanos 8:28-30" onInput=${(e) => setCita(e.target.value)} />
        <button class="boton boton--principal mini" type="submit" disabled=${buscando || !cita.trim()}>${buscando ? 'Buscando…' : 'Añadir'}</button>
      </form>
      ${!vers.length ? html`<p class="ayuda">Los versículos que añadas salen aquí en el orden en que los vas a leer.</p>`
        : html`<ol class="predica-versos">${vers.map((v, i) => html`<li key=${v.id}>
          <div class="predica-versos__cab"><b>${v.referencia}</b>
            <span><button class="enlace" type="button" disabled=${i === 0} onClick=${() => moverVers(i, -1)}>Subir</button>
            <button class="enlace" type="button" disabled=${i === vers.length - 1} onClick=${() => moverVers(i, 1)}>Bajar</button>
            <button class="enlace enlace--peligro" type="button" onClick=${() => quitarVers(v)}>Quitar</button></span></div>
          ${v.texto ? html`<p>${v.texto}</p>` : html`<textarea class="predica-versos__texto" rows="2" placeholder="Opcional: pega aquí el texto del versículo"
            onChange=${(e) => guardarTexto(v, e.target.value)}></textarea>`}</li>`)}</ol>`}
    </div>
  </div>`;
}

// Vista limpia para predicar o imprimir.
function Pulpito({ id, cerrar }) {
  const { datos, error, cargando, recargar } = useConsulta(async () => {
    const [a, b] = await Promise.all([
      sb.from('predicas').select('titulo,fecha,texto_base,contenido').eq('id', id).single(),
      sb.from('predica_versiculos').select('referencia,texto').eq('predica_id', id).order('orden'),
    ]);
    return { ...datosDe(a), versiculos: datosDe(b) };
  }, [id]);
  const [letra, setLetra] = useState(1.35);
  if (cargando) return html`<${Cargando} />`;
  if (error) return html`<${ErrorCarga} error=${error} reintentar=${recargar} />`;
  const c = { ...VACIO, ...(datos.contenido || {}) };
  const base = datos.versiculos.find((v) => datos.texto_base && v.referencia.replace(/\s/g, '').toLowerCase() === datos.texto_base.replace(/\s/g, '').toLowerCase());
  const parrafos = (t) => (t || '').split(/\n{2,}/).filter((x) => x.trim()).map((x) => html`<p>${x}</p>`);
  return html`<section class="pulpito" style=${`--letra:${letra}rem`}>
    <div class="pulpito__controles">
      <button class="boton boton--borde-oscuro mini" type="button" onClick=${cerrar}>Volver a editar</button>
      <button class="boton boton--borde-oscuro mini" type="button" onClick=${() => setLetra(Math.max(1, letra - 0.15))} aria-label="Letra más pequeña">A−</button>
      <button class="boton boton--borde-oscuro mini" type="button" onClick=${() => setLetra(Math.min(2.4, letra + 0.15))} aria-label="Letra más grande">A+</button>
      <button class="boton boton--principal mini" type="button" onClick=${() => window.print()}>Imprimir</button>
    </div>
    <article class="pulpito__hoja">
      <p class="pulpito__fecha">${fechaLarga(datos.fecha)}</p>
      <h1>${datos.titulo || 'Sin título'}</h1>
      ${datos.texto_base && html`<blockquote class="pulpito__base">${base ? html`«${base.texto}»` : ''} <cite>${datos.texto_base}</cite></blockquote>`}
      ${c.introduccion && html`<h2>Introducción</h2>${parrafos(c.introduccion)}`}
      ${c.puntos.filter((pt) => pt.titulo || pt.desarrollo).map((pt, i) => html`<h2>${i + 1}. ${pt.titulo}</h2>${parrafos(pt.desarrollo)}`)}
      ${c.conclusion && html`<h2>Conclusión</h2>${parrafos(c.conclusion)}`}
      ${c.llamado && html`<h2>Llamado</h2>${parrafos(c.llamado)}`}
      ${datos.versiculos.length > 0 && html`<h2>Versículos</h2><ol class="pulpito__versos">${datos.versiculos.map((v) => html`<li><b>${v.referencia}</b>${v.texto ? ` ${v.texto}` : ''}</li>`)}</ol>`}
      ${c.notas && html`<h2>Notas</h2>${parrafos(c.notas)}`}
    </article>
  </section>`;
}

// ---------- Para Audiovisuales · Proyección: solo la cita y el comienzo del versículo, en orden ----------
const comienzo = (t, palabras = 9) => {
  const w = (t || '').replace(/^\d+\s+/, '').split(/\s+/);
  return w.length > palabras ? `${w.slice(0, palabras).join(' ')}…` : w.join(' ');
};

export function VersiculosPredica({ d }) {
  const { datos, error, cargando, recargar } = useConsulta(async () => datosDe(await sb.rpc('versiculos_predicas')), []);
  if (cargando) return html`<${Cargando} />`;
  if (error) return html`<${ErrorCarga} error=${error} reintentar=${recargar} />`;
  const grupos = [];
  for (const v of datos || []) {
    let g = grupos.find((x) => x.id === v.predica_id);
    if (!g) grupos.push(g = { id: v.predica_id, fecha: v.fecha, autor: v.autor_id, versos: [] });
    g.versos.push(v);
  }
  if (!grupos.length) return html`<p class="ayuda">Todavía no hay versículos de prédicas listas.</p>`;
  return html`<div class="versiculos-proy">${grupos.map((g) => html`<div class="bloque" key=${g.id}>
    <div class="versiculos-proy__cab"><h2>${fechaLarga(g.fecha)}</h2><${PersonaFila} d=${d} id=${g.autor} /></div>
    <ol class="guia-versos">${g.versos.map((v) => html`<li key=${v.orden + v.referencia}>
      <b>${v.referencia}</b> <span>${comienzo(v.texto)}</span></li>`)}</ol>
  </div>`)}</div>`;
}
