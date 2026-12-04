// Equipo de un ministerio: integrantes, áreas (crear, renombrar, borrar) y quien dirige cada área (su cargo se nombra en Ajustes).
import { html, useState, ejecutar, confirmar } from './ui.js';
import { sb } from '../conexion.js';
import { nombreDe, cargoDeArea } from './datos.js';
import { PersonaFila } from './retrato.js';
import { BandejaServir } from './servir.js';

export function Equipo({ d, p, m, recargar }) {
  const esLiderM = p.admin || p.lideraMinisterio(m.id);
  const areas = d.areas.filter((a) => a.ministerio_id === m.id);
  const generales = d.integrantes.filter((i) => i.ministerio_id === m.id && !i.area_id);
  const [nuevaArea, setNuevaArea] = useState('');

  const crearArea = async (e) => {
    e.preventDefault();
    if (!nuevaArea.trim()) return;
    const ok = await ejecutar(() => sb.from('areas').insert({ ministerio_id: m.id, nombre: nuevaArea.trim() }), 'Área creada.', recargar);
    if (ok) setNuevaArea('');
  };

  return html`
    <${BandejaServir} d=${d} p=${p} m=${m} recargar=${recargar} />
    <div class="bloque">
      <h2>Equipo del ministerio</h2>
      <${ListaEquipo} d=${d} filas=${generales} lider=${p.veTodo || p.lideraMinisterio(m.id) || d.integrantes.some((x) => x.persona_id === d.yo.id && x.ministerio_id === m.id && x.area_id && x.rol === 'lider')} puedeQuitar=${(i) => p.admin || (esLiderM && i.rol === 'servidor')} recargar=${recargar} />
      ${esLiderM && html`<${AgregarPersona} d=${d} recargar=${recargar} ministerioId=${m.id} areaId=${null} roles=${['servidor']} />`}
    </div>
    <div class="bloque">
      <h2>Áreas</h2>
      ${areas.length === 0 && html`<p class="vacio">Este ministerio todavía no tiene áreas.${esLiderM ? ' Crea la primera abajo.' : ''}</p>`}
      <div class="rejilla">
        ${areas.filter((a) => esLiderM || p.veTodo || p.lideraArea(a.id) || d.integrantes.some((i) => i.area_id === a.id && i.persona_id === d.yo.id))
          .map((a) => html`<${Area} key=${a.id} d=${d} p=${p} a=${a} esLiderM=${esLiderM} recargar=${recargar} />`)}
      </div>
      ${esLiderM && html`<form class="agregar" onSubmit=${crearArea}>
        <div class="campo"><label for=${`na-${m.id}`}>Nueva área</label>
          <input id=${`na-${m.id}`} value=${nuevaArea} maxlength="80" placeholder="Por ejemplo: Cámaras"
            onInput=${(e) => setNuevaArea(e.target.value)} /></div>
        <button class="boton boton--principal mini" type="submit" disabled=${!nuevaArea.trim()}>Crear área</button>
      </form>`}
    </div>`;
}

function Area({ d, p, a, esLiderM, recargar }) {
  const filas = d.integrantes.filter((i) => i.area_id === a.id);
  const puedeAgregar = esLiderM || (p.lideraArea(a.id) && p.areaTiene(a.id, 'equipo'));
  const [editando, setEditando] = useState(false);
  const [nombre, setNombre] = useState(a.nombre);

  const borrar = async () => {
    if (!await confirmar(`¿Borrar el área «${a.nombre}»? Sus integrantes dejarán de estar asignados a ella y se borrará su chat.`)) return;
    ejecutar(() => sb.from('areas').delete().eq('id', a.id), 'Área borrada.', recargar);
  };
  const renombrar = async (e) => {
    e.preventDefault();
    if (!nombre.trim() || nombre.trim() === a.nombre) return setEditando(false);
    const ok = await ejecutar(() => sb.from('areas').update({ nombre: nombre.trim() }).eq('id', a.id), 'Área renombrada.', recargar);
    if (ok) setEditando(false);
  };

  return html`<div class="area">
    ${editando
      ? html`<form class="agregar agregar--sin-borde" onSubmit=${renombrar}>
          <div class="campo"><label for=${`ren-${a.id}`}>Nombre del área</label>
            <input id=${`ren-${a.id}`} value=${nombre} maxlength="80" onInput=${(e) => setNombre(e.target.value)} autofocus /></div>
          <button class="boton boton--principal mini" type="submit">Guardar</button>
          <button class="boton boton--borde-oscuro mini" type="button" onClick=${() => { setNombre(a.nombre); setEditando(false); }}>Cancelar</button>
        </form>`
      : html`<h3>${a.nombre}
          ${esLiderM && html`<span class="fila__acciones">
            <button class="boton boton--borde-oscuro mini" onClick=${() => setEditando(true)}>Renombrar</button>
            <button class="boton boton--peligro mini" onClick=${borrar}>Borrar</button></span>`}
        </h3>`}
    <${ListaEquipo} d=${d} filas=${filas} lider=${esLiderM || p.lideraArea(a.id)} puedeQuitar=${(i) => esLiderM || (puedeAgregar && i.rol === 'servidor')} recargar=${recargar} />
    ${puedeAgregar && html`<${AgregarPersona} d=${d} recargar=${recargar} ministerioId=${a.ministerio_id} areaId=${a.id}
      roles=${esLiderM ? ['servidor', 'lider'] : ['servidor']} />`}
  </div>`;
}

export function ListaEquipo({ d, filas, puedeQuitar = () => false, recargar, lider = false }) {
  if (filas.length === 0) return html`<p class="vacio">Nadie asignado todavía.</p>`;
  const orden = [...filas].sort((x, y) => (x.rol === 'lider' ? 0 : 1) - (y.rol === 'lider' ? 0 : 1)
    || nombreDe(d, x.persona_id).localeCompare(nombreDe(d, y.persona_id)));
  return html`<ul class="filas">${orden.map((i) => html`<li class="fila" key=${i.id}>
    <span class="fila__datos fila__nombre"><${PersonaFila} d=${d} id=${i.persona_id} lider=${lider} /></span>
    <span class="chip ${i.rol === 'lider' ? 'chip--lider' : ''}">${i.rol !== 'lider' ? 'Servidor' : i.area_id ? cargoDeArea(d, i.area_id) : 'Líder'}</span>
    ${puedeQuitar(i) && html`<button class="boton boton--peligro mini"
      onClick=${async () => await confirmar(`¿Quitar a ${nombreDe(d, i.persona_id)}?`) && ejecutar(() => sb.from('integrantes').delete().eq('id', i.id), 'Persona quitada.', recargar)}>Quitar</button>`}
  </li>`)}</ul>`;
}

function AgregarPersona({ d, recargar, ministerioId, areaId, roles }) {
  const [persona, setPersona] = useState('');
  const [rol, setRol] = useState(roles[0]);
  const yaEstan = d.integrantes.filter((i) => i.ministerio_id === ministerioId && (i.area_id || null) === areaId).map((i) => i.persona_id);
  const opciones = d.personas.filter((x) => x.estado === 'aprobado' && !yaEstan.includes(x.id));
  const idBase = `ag-${areaId || ministerioId}`;
  const agregar = async (e) => {
    e.preventDefault();
    if (!persona) return;
    const ok = await ejecutar(() => sb.from('integrantes').insert({ persona_id: persona, ministerio_id: ministerioId, area_id: areaId, rol }),
      'Persona agregada.', recargar);
    if (ok) setPersona('');
  };
  return html`<form class="agregar" onSubmit=${agregar}>
    <div class="campo"><label for=${idBase}>Agregar persona</label>
      <select id=${idBase} value=${persona} onChange=${(e) => setPersona(e.target.value)}>
        <option value="">Elegir…</option>
        ${opciones.map((x) => html`<option value=${x.id}>${x.nombre}</option>`)}
      </select></div>
    ${roles.length > 1 && html`<div class="campo" style="flex:0 1 10rem"><label for=${`${idBase}-rol`}>Como</label>
      <select id=${`${idBase}-rol`} value=${rol} onChange=${(e) => setRol(e.target.value)}>
        <option value="servidor">Servidor</option><option value="lider">${areaId ? cargoDeArea(d, areaId) : 'Líder'}</option>
      </select></div>`}
    <button class="boton boton--principal mini" type="submit" disabled=${!persona}>Agregar</button>
  </form>`;
}
