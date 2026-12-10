// Seguimiento de personas: almas alcanzadas (Evangelismo) y visitantes (Bienvenida).
// Cada persona tiene un estado, quién la acompaña, próxima fecha de contacto y una bitácora.
import { html, useState, ejecutar, useConsulta, datosDe, Cargando, ErrorCarga, Modal, Campo, fmt, confirmar } from './ui.js';
import { sb } from '../conexion.js';
import { NombrePersona } from './retrato.js';
import { nombreDe } from './datos.js';

export const ESTADOS_SEG = { nuevo: 'Nuevo', contactado: 'Contactado', sin_respuesta: 'Sin respuesta', en_seguimiento: 'En seguimiento', integrado: 'Ya se congrega', no_desea: 'No desea contacto' };
const ORIGENES = { visita: 'Visitó la iglesia', evangelismo: 'Evangelismo', culto: 'Llegó a un culto', invitado: 'Lo invitó alguien', en_linea: 'Por internet', otro: 'Otro' };
const SITUACION = { primera_vez: 'Primera vez en una iglesia', cristiano: 'Es cristiano', alejado: 'Fue cristiano, lleva tiempo sin asistir' };
const DECISIONES = { ninguna: 'Sin decisión todavía', acepto_a_cristo: 'Aceptó a Cristo', reconcilio: 'Se reconcilió con Dios', quiere_bautizarse: 'Quiere bautizarse', bautizado: 'Bautizado' };
const MEDIOS = { llamada: 'Llamada', mensaje: 'Mensaje', visita: 'Visita', en_la_iglesia: 'En la iglesia', otro: 'Otro' };

const hoyLocal = () => { const h = new Date(); return new Date(h.getTime() - h.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
const primeraMayus = (t) => t.charAt(0).toUpperCase() + t.slice(1);
// Agrupa por mes y por día según la fecha de visita (o el día en que se anotó), lo más reciente primero.
function agrupar(lista) {
  const fechaDe = (s) => s.fecha_visita || (s.creado_en ? new Date(s.creado_en).toLocaleDateString('en-CA') : '0000-00-00');
  const orden = [...lista].sort((a, b) => fechaDe(b).localeCompare(fechaDe(a)) || a.nombre.localeCompare(b.nombre, 'es'));
  const meses = [];
  for (const s of orden) {
    const f = fechaDe(s), claveMes = f.slice(0, 7);
    let mes = meses.find((x) => x.clave === claveMes);
    if (!mes) meses.push(mes = { clave: claveMes, total: 0, dias: [],
      titulo: primeraMayus(new Date(`${claveMes}-15T12:00`).toLocaleDateString('es', { month: 'long', year: 'numeric' })) });
    let dia = mes.dias.find((x) => x.clave === f);
    if (!dia) mes.dias.push(dia = { clave: f, lista: [],
      titulo: primeraMayus(new Date(`${f}T12:00`).toLocaleDateString('es', { weekday: 'long', day: 'numeric', month: 'long' })) });
    dia.lista.push(s); mes.total++;
  }
  return meses;
}

// textos: { titulo, nuevo, vacio, origen }
export function Seguimiento({ d, p, m, textos = {} }) {
  const c = useConsulta(async () => datosDe(await sb.from('seguimientos').select('*').eq('ministerio_id', m.id).order('actualizado_en', { ascending: false })), [m.id]);
  const [filtro, setFiltro] = useState('activos');
  const [buscar, setBuscar] = useState('');
  const [abierto, setAbierto] = useState(null);
  if (c.error) return html`<${ErrorCarga} error=${c.error} reintentar=${c.recargar} />`;
  if (!c.datos) return html`<${Cargando} />`;
  const hoy = new Date().toISOString().slice(0, 10);
  const q = buscar.trim().toLowerCase();
  const lista = c.datos.filter((s) => (filtro === 'activos' ? !['integrado', 'no_desea'].includes(s.estado)
      : filtro === 'mios' ? s.asignado_a === d.yo.id : filtro === 'todos' ? true : s.estado === filtro)
    && (!q || s.nombre.toLowerCase().includes(q) || (s.zona || '').toLowerCase().includes(q)));
  const pendientesHoy = c.datos.filter((s) => s.proximo_contacto && s.proximo_contacto <= hoy && !['integrado', 'no_desea'].includes(s.estado)).length;
  const decisiones = c.datos.filter((s) => ['acepto_a_cristo', 'reconcilio', 'quiere_bautizarse', 'bautizado'].includes(s.decision)).length;
  const integrados = c.datos.filter((s) => s.estado === 'integrado').length;

  return html`<div class="bloque">
    <h2>${textos.titulo || 'Seguimiento'}</h2>
    <dl class="cifras">
      <div><dt>Personas</dt><dd>${c.datos.length}</dd></div>
      <div><dt>Contactar hoy</dt><dd class=${pendientesHoy ? 'cifras--alerta' : ''}>${pendientesHoy}</dd></div>
      <div><dt>Decisiones por Cristo</dt><dd>${decisiones}</dd></div>
      <div><dt>Ya se congregan</dt><dd>${integrados}</dd></div>
    </dl>
    <div class="barra-herramientas">
      <input class="buscador" type="search" placeholder="Buscar por nombre o zona" value=${buscar} onInput=${(e) => setBuscar(e.target.value)} aria-label="Buscar persona" />
      <select aria-label="Mostrar" value=${filtro} onChange=${(e) => setFiltro(e.target.value)}>
        <option value="activos">En proceso</option><option value="mios">A mi cargo</option><option value="todos">Todos</option>
        ${Object.entries(ESTADOS_SEG).map(([v, t]) => html`<option value=${v}>${t}</option>`)}
      </select>
      ${p.puede(m.id, 'seguimiento') && html`<button class="boton boton--principal mini" onClick=${() => setAbierto({ origen: textos.origen || 'otro' })}>${textos.nuevo || 'Agregar persona'}</button>`}
    </div>
    ${lista.length === 0 && html`<p class="vacio">${c.datos.length ? 'Nadie en esta lista.' : (textos.vacio || 'Todavía no hay personas en seguimiento.')}</p>`}
    ${agrupar(lista).map((mes) => html`<section class="grupo-mes" key=${mes.clave}>
      <h3 class="grupo-mes__titulo">${mes.titulo} <span class="contador">${mes.total}</span></h3>
      ${mes.dias.map((dia) => html`<div class="grupo-dia" key=${dia.clave}>
      <h4 class="grupo-dia__titulo">${dia.titulo} <small>${dia.lista.length === 1 ? '1 persona' : `${dia.lista.length} personas`}</small></h4>
    <ul class="filas">${dia.lista.map((s) => html`<li class="fila" key=${s.id}>
      <button class="fila__abrir" onClick=${() => setAbierto(s)}>
        <span class="fila__datos"><span class="fila__nombre">${s.nombre}</span>
          <span class="fila__detalle">${ORIGENES[s.origen]}${s.asignado_a ? ` · acompaña ${nombreDe(d, s.asignado_a)}` : ' · sin asignar'}${s.zona ? ` · ${s.zona}` : ''}${s.edad != null ? ` · ${s.edad} años` : ''}${s.situacion ? ` · ${SITUACION[s.situacion]}` : ''}</span></span>
        ${s.persona_id && html`<span class="chip chip--lider">Tiene cuenta</span>`}
        ${s.por_tarjeta && html`<span class="chip">Tarjeta</span>`}
        ${s.decision !== 'ninguna' && html`<span class="chip chip--lider">${DECISIONES[s.decision]}</span>`}
        ${s.proximo_contacto && !['integrado', 'no_desea'].includes(s.estado) && html`<span class=${`chip ${s.proximo_contacto <= hoy ? 'chip--pendiente' : ''}`}>
          ${s.proximo_contacto <= hoy ? 'Contactar ya' : `Contactar ${fmt.diaCorto.format(new Date(`${s.proximo_contacto}T12:00`))}`}</span>`}
        <span class="chip">${ESTADOS_SEG[s.estado]}</span>
      </button></li>`)}</ul></div>`)}
    </section>`)}
    ${abierto && html`<${FichaPersona} d=${d} p=${p} m=${m} s=${abierto} cerrar=${() => setAbierto(null)} guardado=${async (cerrarla = true) => { if (cerrarla) setAbierto(null); await c.recargar(); }} />`}
  </div>`;
}

function FichaPersona({ d, p, m, s, cerrar, guardado }) {
  const nuevo = !s.id;
  const [f, setF] = useState({
    nombre: s.nombre || '', telefono: s.telefono || '', correo: s.correo || '', zona: s.zona || '', origen: s.origen || 'otro',
    decision: s.decision || 'ninguna', estado: s.estado || 'nuevo', proximo_contacto: s.proximo_contacto || '', asignado_a: s.asignado_a || '', notas: s.notas || '',
    fecha_visita: s.fecha_visita || (s.id ? '' : hoyLocal()), edad: s.edad ?? '',
  });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  // Editan el equipo con permiso de seguimiento y la persona a quien se le asignó acompañarlo.
  const edita = p.veTodo || p.puede(m.id, 'seguimiento') || (!nuevo && s.asignado_a === d.yo.id);
  const equipo = d.personas.filter((x) => d.integrantes.some((i) => i.persona_id === x.id && i.ministerio_id === m.id));
  const guardar = async (e) => {
    e.preventDefault();
    const fila = { ...f, nombre: f.nombre.trim(), telefono: f.telefono.trim() || null, correo: f.correo.trim() || null, zona: f.zona.trim() || null,
      proximo_contacto: f.proximo_contacto || null, asignado_a: f.asignado_a || null, notas: f.notas.trim() || null, actualizado_en: new Date().toISOString(),
      fecha_visita: f.fecha_visita || null, edad: f.edad === '' || f.edad === null ? null : Math.max(0, Math.min(120, parseInt(f.edad, 10) || 0)) };
    const ok = await ejecutar(() => nuevo ? sb.from('seguimientos').insert({ ...fila, ministerio_id: m.id, creado_por: d.yo.id }) : sb.from('seguimientos').update(fila).eq('id', s.id),
      nuevo ? 'Persona agregada.' : 'Cambios guardados.');
    if (ok) guardado();
  };
  const borrar = async () => {
    if (!await confirmar(`¿Borrar a ${s.nombre} y toda su bitácora? Si ya se congrega, mejor márcalo como «Ya se congrega».`)) return;
    if (await ejecutar(() => sb.from('seguimientos').delete().eq('id', s.id), 'Borrado.')) guardado();
  };
  return html`<${Modal} titulo=${nuevo ? 'Agregar persona' : s.nombre} cerrar=${cerrar}>
    <form class="formulario formulario--plano" onSubmit=${guardar}>
      ${s.persona_id && html`<p class="ficha-cuenta">Ya tiene cuenta en el panel: <${NombrePersona} d=${d} id=${s.persona_id} /></p>`}
      ${s.por_tarjeta && html`<dl class="datos-tarjeta">
        <div><dt>Visitó</dt><dd>${s.fecha_visita ? new Date(`${s.fecha_visita}T12:00`).toLocaleDateString('es', { day: 'numeric', month: 'long', year: 'numeric' }) : '—'}</dd></div>
        <div><dt>Edad</dt><dd>${s.edad ?? '—'}</dd></div>
        ${s.sexo && html`<div><dt>Sexo</dt><dd>${s.sexo === 'F' ? 'Mujer' : 'Hombre'}</dd></div>`}
        <div><dt>Supo de nosotros</dt><dd>${s.como_supo === 'redes' ? 'Redes sociales' : s.como_supo === 'amigo' ? `Amigo o familia${s.invitado_por ? `: ${s.invitado_por}` : ''}` : '—'}</dd></div>
        <div><dt>Se identifica</dt><dd>${SITUACION[s.situacion] || '—'}</dd></div>
      </dl>`}
      <${Campo} id="sg-nombre" etiqueta="Nombre"><input id="sg-nombre" required maxlength="120" value=${f.nombre} onInput=${set('nombre')} /><//>
      <div class="fila-campos">
        <${Campo} id="sg-fvisita" etiqueta="Fecha de visita"><input id="sg-fvisita" type="date" value=${f.fecha_visita} onInput=${set('fecha_visita')} /><//>
        <${Campo} id="sg-edad" etiqueta="Edad"><input id="sg-edad" type="number" min="0" max="120" inputmode="numeric" value=${f.edad} onInput=${set('edad')} /><//>
      </div>
      <div class="fila-campos">
        <${Campo} id="sg-tel" etiqueta="Teléfono"><input id="sg-tel" type="tel" maxlength="30" value=${f.telefono} onInput=${set('telefono')} /><//>
        <${Campo} id="sg-correo" etiqueta="Correo"><input id="sg-correo" type="email" maxlength="120" value=${f.correo} onInput=${set('correo')} /><//>
      </div>
      <div class="fila-campos">
        <${Campo} id="sg-zona" etiqueta="Zona o ciudad" ayuda="No anotes la dirección exacta."><input id="sg-zona" maxlength="120" placeholder="Ej.: Fairdale" value=${f.zona} onInput=${set('zona')} /><//>
        <${Campo} id="sg-origen" etiqueta="¿Cómo llegó?"><select id="sg-origen" value=${f.origen} onChange=${set('origen')}>
          ${Object.entries(ORIGENES).map(([v, t]) => html`<option value=${v}>${t}</option>`)}</select><//>
      </div>
      <div class="fila-campos">
        <${Campo} id="sg-dec" etiqueta="Decisión de fe"><select id="sg-dec" value=${f.decision} onChange=${set('decision')}>
          ${Object.entries(DECISIONES).map(([v, t]) => html`<option value=${v}>${t}</option>`)}</select><//>
        <${Campo} id="sg-estado" etiqueta="Estado"><select id="sg-estado" value=${f.estado} onChange=${set('estado')}>
          ${Object.entries(ESTADOS_SEG).map(([v, t]) => html`<option value=${v}>${t}</option>`)}</select><//>
      </div>
      <div class="fila-campos">
        <${Campo} id="sg-asig" etiqueta="Quién lo acompaña"><select id="sg-asig" value=${f.asignado_a} onChange=${set('asignado_a')}>
          <option value="">Sin asignar</option>${equipo.map((x) => html`<option value=${x.id}>${x.nombre}</option>`)}</select><//>
        <${Campo} id="sg-prox" etiqueta="Próximo contacto"><input id="sg-prox" type="date" value=${f.proximo_contacto} onInput=${set('proximo_contacto')} /><//>
      </div>
      <${Campo} id="sg-notas" etiqueta="Notas y motivos de oración"><textarea id="sg-notas" rows="3" maxlength="2000" value=${f.notas} onInput=${set('notas')}></textarea><//>
      <div class="acciones-form">
        ${edita && html`<button class="boton boton--principal" type="submit">${nuevo ? 'Agregar' : 'Guardar'}</button>`}
        <button class="boton boton--borde-oscuro" type="button" onClick=${cerrar}>Cerrar</button>
        ${!nuevo && p.puede(m.id, 'seguimiento') && html`<button class="boton boton--peligro" type="button" onClick=${borrar}>Borrar</button>`}
      </div>
    </form>
    ${!nuevo && html`<${Bitacora} d=${d} s=${s} anota=${edita} alAnotar=${() => guardado(false)} />`}
  <//>`;
}

function Bitacora({ d, s, anota, alAnotar }) {
  const c = useConsulta(async () => datosDe(await sb.from('seguimiento_notas').select('*').eq('seguimiento_id', s.id).order('creado_en', { ascending: false })), [s.id]);
  const [texto, setTexto] = useState('');
  const [medio, setMedio] = useState('llamada');
  const anotar = async (e) => {
    e.preventDefault();
    const ok = await ejecutar(async () => {
      const r = await sb.from('seguimiento_notas').insert({ seguimiento_id: s.id, persona_id: d.yo.id, medio, texto: texto.trim() });
      if (r.error) return r;
      return sb.from('seguimientos').update({ actualizado_en: new Date().toISOString(), ...(s.estado === 'nuevo' ? { estado: 'contactado' } : {}) }).eq('id', s.id);
    }, 'Contacto anotado.', c.recargar);
    if (ok) { setTexto(''); alAnotar(); }
  };
  return html`<section class="bitacora"><h3 class="subtitulo-modal">Bitácora de contactos</h3>
    ${anota && html`<form class="agregar" onSubmit=${anotar}>
      <div class="campo" style="flex:0 1 9rem"><label for="bi-medio">Medio</label>
        <select id="bi-medio" value=${medio} onChange=${(e) => setMedio(e.target.value)}>${Object.entries(MEDIOS).map(([v, t]) => html`<option value=${v}>${t}</option>`)}</select></div>
      <div class="campo"><label for="bi-texto">¿Qué pasó?</label><input id="bi-texto" required maxlength="2000" placeholder="Ej.: Oramos por su familia, vendrá el domingo" value=${texto} onInput=${(e) => setTexto(e.target.value)} /></div>
      <button class="boton boton--principal mini" type="submit" disabled=${!texto.trim()}>Anotar</button>
    </form>`}
    ${c.error && html`<${ErrorCarga} error=${c.error} />`}
    ${c.datos && (c.datos.length === 0 ? html`<p class="vacio">Sin contactos anotados.</p>` : html`<ul class="filas">${c.datos.map((n) => html`<li class="fila" key=${n.id}>
      <span class="fila__datos"><span>${n.texto}</span><span class="fila__detalle">${MEDIOS[n.medio]} · <${NombrePersona} d=${d} id=${n.persona_id} /> · ${fmt.fechaHora.format(new Date(n.creado_en))}</span></span></li>`)}</ul>`)}
  </section>`;
}
