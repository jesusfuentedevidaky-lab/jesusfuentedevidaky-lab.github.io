// Supervisión pastoral: resumen de toda la iglesia, equipos, conversaciones, peticiones y registro de cambios.
import { html, useState, useConsulta, datosDe, Cargando, ErrorCarga, Subpestanas, fmt } from './ui.js';
import { sb } from '../conexion.js';
import { PersonaFila, NombrePersona } from './retrato.js';
import { ListaEquipo } from './equipo.js';
import { TodasLasConversaciones } from './chat.js';
import { Solicitudes } from './solicitudes.js';
import { Avisos } from './avisos.js';
import { Inventario } from './inventario.js';
import { CultosPublicos } from './cultos.js';
import { PedirCambios } from './pedidos.js';

export function Supervision({ d, p }) {
  const [vista, setVista] = useState('resumen');
  return html`<section class="vista contenedor">
    <h1>Supervisión pastoral</h1>
    <p class="vista__sub">«Apacentad la grey de Dios que está entre vosotros, cuidando de ella» (1 Pedro 5:2).</p>
    <${Subpestanas} actual=${vista} cambiar=${setVista} pestanas=${[
      { id: 'resumen', texto: 'Resumen' }, { id: 'cultos', texto: 'Cultos de la página' }, { id: 'equipos', texto: 'Equipos' }, { id: 'chat', texto: 'Conversaciones' },
      { id: 'oracion', texto: 'Oración' }, { id: 'visitas', texto: 'Visitas' }, { id: 'voluntarios', texto: 'Quieren servir' },
      { id: 'avisos', texto: 'Avisos generales' }, ...(p.pastor ? [{ id: 'pedir', texto: 'Pedir cambios' }] : []), { id: 'inventario', texto: 'Inventario' }, { id: 'registro', texto: 'Registro de cambios' },
    ]} />
    ${vista === 'resumen' && html`<${Resumen} d=${d} />`}
    ${vista === 'cultos' && html`<${CultosPublicos} />`}
    ${vista === 'equipos' && html`<${Equipos} d=${d} />`}
    ${vista === 'chat' && html`<${TodasLasConversaciones} d=${d} p=${p} />`}
    ${vista === 'oracion' && html`<${Solicitudes} d=${d} p=${p} tipo="oracion" />`}
    ${vista === 'visitas' && html`<${Solicitudes} d=${d} p=${p} tipo="visita" />`}
    ${vista === 'voluntarios' && html`<${Solicitudes} d=${d} p=${p} tipo="voluntario" />`}
    ${vista === 'avisos' && html`<${Avisos} d=${d} p=${p} />`}
    ${vista === 'pedir' && p.pastor && html`<${PedirCambios} d=${d} />`}
    ${vista === 'inventario' && html`<${Inventario} d=${d} p=${p} m=${null} general=${true} />`}
    ${vista === 'registro' && html`<${Registro} d=${d} />`}
  </section>`;
}

function Resumen({ d }) {
  const c = useConsulta(async () => {
    const ahora = new Date().toISOString();
    const semana = new Date(Date.now() + 7 * 86400000).toISOString();
    const hace30 = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
    const [acts, pets, segs, asis] = await Promise.all([
      sb.from('actividades').select('id,ministerio_id,titulo,inicio,fin').gte('fin', ahora).lte('inicio', semana).order('inicio'),
      sb.from('peticiones').select('id,tipo').eq('estado', 'nueva'),
      sb.from('seguimientos').select('id,ministerio_id,estado,decision'),
      sb.from('asistencia').select('ministerio_id,fecha,cantidad,nuevos').gte('fecha', hace30),
    ]);
    return { acts: datosDe(acts), pets: datosDe(pets), segs: datosDe(segs), asis: datosDe(asis) };
  }, []);
  if (c.error) return html`<${ErrorCarga} error=${c.error} reintentar=${c.recargar} />`;
  if (!c.datos) return html`<${Cargando} />`;
  const { acts, pets, segs, asis } = c.datos;
  const sirven = new Set(d.integrantes.map((i) => i.persona_id)).size;
  const aprobados = d.personas.filter((x) => x.estado === 'aprobado').length;
  const pendientes = d.personas.filter((x) => x.estado === 'pendiente').length;
  const decisiones = segs.filter((s) => s.decision !== 'ninguna').length;
  const nuevos = asis.reduce((s, x) => s + x.nuevos, 0);
  const sinLider = d.ministerios.filter((m) => !d.integrantes.some((i) => i.ministerio_id === m.id && !i.area_id && i.rol === 'lider'));

  return html`
    <dl class="cifras cifras--grandes">
      <div><dt>Personas con cuenta</dt><dd>${aprobados}</dd></div>
      <div><dt>Sirviendo en un ministerio</dt><dd>${sirven}</dd></div>
      <div><dt>Peticiones de oración sin atender</dt><dd class=${pets.some((x) => x.tipo === 'oracion') ? 'cifras--alerta' : ''}>${pets.filter((x) => x.tipo === 'oracion').length}</dd></div>
      <div><dt>Visitas por recibir</dt><dd>${pets.filter((x) => x.tipo === 'visita').length}</dd></div>
      <div><dt>Decisiones por Cristo anotadas</dt><dd>${decisiones}</dd></div>
      <div><dt>Personas nuevas (30 días)</dt><dd>${nuevos}</dd></div>
    </dl>
    ${(pendientes > 0 || sinLider.length > 0) && html`<div class="aviso-suave">
      ${pendientes > 0 && html`<p><b>${pendientes}</b> ${pendientes === 1 ? 'cuenta espera' : 'cuentas esperan'} aprobación en Administración.</p>`}
      ${sinLider.length > 0 && html`<p>Ministerios sin líder: ${sinLider.map((m) => m.nombre).join(', ')}.</p>`}
    </div>`}
    <div class="bloque">
      <h2>Esta semana</h2>
      ${acts.length === 0 ? html`<p class="vacio">No hay actividades en los próximos 7 días.</p>` : html`<ul class="filas">${acts.map((a) => html`<li class="fila" key=${a.id}>
        <span class="fecha-mini"><b>${new Date(a.inicio).getDate()}</b>${fmt.diaCorto.format(new Date(a.inicio)).split(' ')[0]}</span>
        <span class="fila__datos"><span class="fila__nombre">${a.titulo}</span><span class="fila__detalle">${d.ministerios.find((m) => m.id === a.ministerio_id)?.nombre} · ${fmt.hora.format(new Date(a.inicio))}</span></span></li>`)}</ul>`}
    </div>
    <div class="bloque">
      <h2>Ministerios</h2>
      <div class="tabla-envoltura"><table class="tabla">
        <thead><tr><th>Ministerio</th><th>Líder</th><th>Personas</th><th>Áreas</th><th>Actividades (7 días)</th><th>En seguimiento</th></tr></thead>
        <tbody>${d.ministerios.map((m) => {
          const lideres = d.integrantes.filter((i) => i.ministerio_id === m.id && !i.area_id && i.rol === 'lider');
          return html`<tr key=${m.id}><td><b>${m.nombre}</b></td>
            <td>${lideres.length ? lideres.map((l) => html`<${PersonaFila} key=${l.id} d=${d} id=${l.persona_id} />`) : html`<span class="chip chip--pendiente">Sin líder</span>`}</td>
            <td>${new Set(d.integrantes.filter((i) => i.ministerio_id === m.id).map((i) => i.persona_id)).size}</td>
            <td>${d.areas.filter((a) => a.ministerio_id === m.id).length}</td>
            <td>${acts.filter((a) => a.ministerio_id === m.id).length}</td>
            <td>${segs.filter((s) => s.ministerio_id === m.id && !['integrado', 'no_desea'].includes(s.estado)).length}</td></tr>`;
        })}</tbody></table></div>
    </div>`;
}

function Equipos({ d }) {
  return html`<div class="rejilla">
    ${d.ministerios.map((m) => {
      const del = d.integrantes.filter((i) => i.ministerio_id === m.id);
      const areas = d.areas.filter((a) => a.ministerio_id === m.id);
      return html`<div class="bloque" key=${m.id}>
        <h2>${m.nombre} <span class="contador">${new Set(del.map((i) => i.persona_id)).size}</span></h2>
        <${ListaEquipo} d=${d} filas=${del.filter((i) => !i.area_id)} lider />
        ${areas.map((a) => html`<div class="area" key=${a.id}><h3>${a.nombre}</h3>
          <${ListaEquipo} d=${d} filas=${del.filter((i) => i.area_id === a.id)} lider /></div>`)}
      </div>`;
    })}
  </div>`;
}

const TABLAS = { cargos_generales: 'Cargos', integrantes: 'Integrantes', personas: 'Cuentas', puestos: 'Turnos', actividades: 'Actividades', seguimientos: 'Seguimiento' };
const ACCIONES = { INSERT: 'Creó', UPDATE: 'Cambió', DELETE: 'Borró' };

function Registro({ d }) {
  const c = useConsulta(async () => datosDe(await sb.from('registro_cambios').select('*').order('hecho_en', { ascending: false }).limit(150)), []);
  if (c.error) return html`<${ErrorCarga} error=${c.error} reintentar=${c.recargar} />`;
  if (!c.datos) return html`<${Cargando} />`;
  const describir = (r) => {
    const x = r.datos || {};
    if (r.tabla === 'integrantes') return html`<${NombrePersona} d=${d} id=${x.persona_id} /> en ${d.ministerios.find((m) => m.id === x.ministerio_id)?.nombre || 'un ministerio'} (${x.rol})`;
    if (r.tabla === 'cargos_generales') return html`${x.cargo} de <${NombrePersona} d=${d} id=${x.persona_id} />`;
    if (r.tabla === 'personas') return `${x.nombre}: ${x.estado}`;
    if (r.tabla === 'puestos') return html`${x.puesto}: <${NombrePersona} d=${d} id=${x.persona_id} />`;
    return x.titulo || x.nombre || '';
  };
  return html`<div class="bloque">
    <h2>Registro de cambios</h2>
    <p class="ayuda">Quién cambió qué y cuándo. Sirve para resolver dudas y para restaurar algo borrado por error.</p>
    ${c.datos.length === 0 ? html`<p class="vacio">Sin cambios todavía.</p>` : html`<div class="tabla-envoltura"><table class="tabla">
      <thead><tr><th>Cuándo</th><th>Quién</th><th>Qué</th><th>Detalle</th></tr></thead>
      <tbody>${c.datos.map((r) => html`<tr key=${r.id}><td>${fmt.fechaHora.format(new Date(r.hecho_en))}</td><td>${r.hecho_por ? html`<${PersonaFila} d=${d} id=${r.hecho_por} />` : 'Sistema'}</td>
        <td>${ACCIONES[r.accion] || r.accion} · ${TABLAS[r.tabla] || r.tabla}</td><td>${describir(r)}</td></tr>`)}</tbody></table></div>`}
  </div>`;
}
