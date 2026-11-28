// Recursos de un ministerio: lecciones (Niños), coreografías (Danza), estudios y bosquejos
// (Damas, Caballeros, Jóvenes, Evangelismo), guiones (Audiovisuales), devocionales.
import { html, useState, ejecutar, useConsulta, datosDe, Cargando, ErrorCarga, Modal, Campo, fmt, confirmar } from './ui.js';
import { sb } from '../conexion.js';
import { nombreDe } from './datos.js';

export const TIPOS_RECURSO = {
  leccion: 'Lección', coreografia: 'Coreografía', estudio: 'Estudio bíblico', bosquejo: 'Bosquejo',
  guion: 'Guion', devocional: 'Devocional', documento: 'Documento', otro: 'Otro',
};

// textos: { titulo, nuevo, vacio, tipos: ['leccion', …], conCancion, ayudaContenido }
export function Recursos({ d, p, m, textos = {} }) {
  const tipos = textos.tipos || ['documento', 'estudio', 'devocional', 'otro'];
  const c = useConsulta(async () => {
    const lista = datosDe(await sb.from('recursos').select('*').eq('ministerio_id', m.id).order('fecha', { ascending: false, nullsFirst: false }).order('creado_en', { ascending: false }));
    const canciones = textos.conCancion ? datosDe(await sb.from('canciones').select('id,titulo').order('titulo')) : [];
    return { lista, canciones };
  }, [m.id]);
  const [buscar, setBuscar] = useState('');
  const [filtro, setFiltro] = useState('');
  const [ver, setVer] = useState(null);
  const [editar, setEditar] = useState(null);
  if (c.error) return html`<${ErrorCarga} error=${c.error} reintentar=${c.recargar} />`;
  if (!c.datos) return html`<${Cargando} />`;
  const q = buscar.trim().toLowerCase();
  const lista = c.datos.lista.filter((r) => (!filtro || r.tipo === filtro)
    && (!q || r.titulo.toLowerCase().includes(q) || (r.cita || '').toLowerCase().includes(q) || r.contenido.toLowerCase().includes(q)));
  const puedeCrear = p.admin || p.pertenece(m.id);
  const cancion = (id) => c.datos.canciones.find((x) => x.id === id)?.titulo;
  const hoy = new Date().toISOString().slice(0, 10);

  return html`<div class="bloque">
    <h2>${textos.titulo || 'Recursos'} <span class="contador">${c.datos.lista.length}</span></h2>
    <div class="barra-herramientas">
      <input class="buscador" type="search" placeholder="Buscar por título, cita o contenido" value=${buscar} onInput=${(e) => setBuscar(e.target.value)} aria-label="Buscar" />
      ${tipos.length > 1 && html`<select aria-label="Tipo" value=${filtro} onChange=${(e) => setFiltro(e.target.value)}>
        <option value="">Todos</option>${tipos.map((t) => html`<option value=${t}>${TIPOS_RECURSO[t]}</option>`)}</select>`}
      ${puedeCrear && html`<button class="boton boton--principal mini" onClick=${() => setEditar({ tipo: tipos[0] })}>${textos.nuevo || 'Nuevo recurso'}</button>`}
    </div>
    ${lista.length === 0 && html`<p class="vacio">${c.datos.lista.length ? 'Nada coincide con la búsqueda.' : (textos.vacio || 'Todavía no hay recursos.')}</p>`}
    <ul class="filas">${lista.map((r) => html`<li class="fila" key=${r.id}>
      <button class="fila__abrir" onClick=${() => setVer(r)}>
        ${r.fecha && html`<span class=${`fecha-mini ${r.fecha < hoy ? 'fecha-mini--pasada' : ''}`}><b>${Number(r.fecha.slice(8))}</b>${fmt.diaCorto.format(new Date(`${r.fecha}T12:00`)).split(' ').at(-1)}</span>`}
        <span class="fila__datos"><span class="fila__nombre">${r.titulo}</span>
          <span class="fila__detalle">${TIPOS_RECURSO[r.tipo]}${r.cita ? ` · ${r.cita}` : ''}${r.cancion_id ? ` · ${cancion(r.cancion_id) || 'Canción'}` : ''}</span></span>
      </button></li>`)}</ul>
    ${ver && html`<${Modal} titulo=${ver.titulo} cerrar=${() => setVer(null)}>
      <p class="fila__detalle">${TIPOS_RECURSO[ver.tipo]}${ver.fecha ? ` · para el ${fmt.dia.format(new Date(`${ver.fecha}T12:00`))}` : ''} · ${nombreDe(d, ver.creado_por)}</p>
      ${ver.cita && html`<p class="cita-biblica">${ver.cita}</p>`}
      ${ver.cancion_id && html`<p>Canción: <b>${cancion(ver.cancion_id)}</b></p>`}
      ${ver.enlace && html`<p><a href=${ver.enlace} target="_blank" rel="noopener">Abrir enlace (video, documento…)</a></p>`}
      <div class="letra letra--prosa">${ver.contenido || 'Sin contenido escrito.'}</div>
      ${(ver.creado_por === d.yo.id || p.gestiona(m.id)) && html`<button class="boton boton--borde-oscuro mini" onClick=${() => { setEditar(ver); setVer(null); }}>Editar</button>`}
    <//>`}
    ${editar && html`<${FormRecurso} d=${d} p=${p} m=${m} r=${editar} tipos=${tipos} textos=${textos} canciones=${c.datos.canciones}
      cerrar=${() => setEditar(null)} guardado=${async () => { setEditar(null); await c.recargar(); }} />`}
  </div>`;
}

function FormRecurso({ d, p, m, r, tipos, textos, canciones, cerrar, guardado }) {
  const nuevo = !r.id;
  const [f, setF] = useState({ tipo: r.tipo, titulo: r.titulo || '', cita: r.cita || '', contenido: r.contenido || '', enlace: r.enlace || '', fecha: r.fecha || '', cancion_id: r.cancion_id || '' });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const guardar = async (e) => {
    e.preventDefault();
    const fila = { tipo: f.tipo, titulo: f.titulo.trim(), cita: f.cita.trim() || null, contenido: f.contenido, enlace: f.enlace.trim() || null,
      fecha: f.fecha || null, cancion_id: f.cancion_id || null, editado_en: new Date().toISOString() };
    const ok = await ejecutar(() => nuevo ? sb.from('recursos').insert({ ...fila, ministerio_id: m.id, creado_por: d.yo.id }) : sb.from('recursos').update(fila).eq('id', r.id),
      nuevo ? 'Guardado.' : 'Cambios guardados.');
    if (ok) guardado();
  };
  const borrar = async () => {
    if (!await confirmar(`¿Borrar «${r.titulo}»?`)) return;
    if (await ejecutar(() => sb.from('recursos').delete().eq('id', r.id), 'Borrado.')) guardado();
  };
  return html`<${Modal} titulo=${nuevo ? (textos.nuevo || 'Nuevo recurso') : 'Editar'} cerrar=${cerrar}>
    <form class="formulario formulario--plano" onSubmit=${guardar}>
      <div class="fila-campos">
        ${tipos.length > 1 && html`<${Campo} id="re-tipo" etiqueta="Tipo" ancho="0 1 11rem">
          <select id="re-tipo" value=${f.tipo} onChange=${set('tipo')}>${tipos.map((t) => html`<option value=${t}>${TIPOS_RECURSO[t]}</option>`)}</select><//>`}
        <${Campo} id="re-titulo" etiqueta="Título" ancho="1 1 14rem"><input id="re-titulo" required maxlength="150" value=${f.titulo} onInput=${set('titulo')} /><//>
      </div>
      <div class="fila-campos">
        <${Campo} id="re-cita" etiqueta="Pasaje bíblico" ancho="1 1 10rem"><input id="re-cita" maxlength="120" placeholder="Ej.: Salmo 23" value=${f.cita} onInput=${set('cita')} /><//>
        <${Campo} id="re-fecha" etiqueta=${textos.etiquetaFecha || 'Fecha (opcional)'} ancho="0 1 11rem"><input id="re-fecha" type="date" value=${f.fecha} onInput=${set('fecha')} /><//>
      </div>
      ${textos.conCancion && html`<${Campo} id="re-can" etiqueta="Canción">
        <select id="re-can" value=${f.cancion_id} onChange=${set('cancion_id')}><option value="">Sin canción</option>
          ${canciones.map((x) => html`<option value=${x.id}>${x.titulo}</option>`)}</select><//>`}
      <${Campo} id="re-cont" etiqueta="Contenido" ayuda=${textos.ayudaContenido}>
        <textarea id="re-cont" rows="12" maxlength="30000" value=${f.contenido} onInput=${set('contenido')}></textarea><//>
      <${Campo} id="re-enl" etiqueta="Enlace (video, PDF, Google Drive…)"><input id="re-enl" type="url" maxlength="500" value=${f.enlace} onInput=${set('enlace')} /><//>
      <div class="acciones-form">
        <button class="boton boton--principal" type="submit">${nuevo ? 'Guardar' : 'Guardar cambios'}</button>
        <button class="boton boton--borde-oscuro" type="button" onClick=${cerrar}>Cancelar</button>
        ${!nuevo && (r.creado_por === d.yo.id || p.gestiona(m.id)) && html`<button class="boton boton--peligro" type="button" onClick=${borrar}>Borrar</button>`}
      </div>
    </form>
  <//>`;
}
