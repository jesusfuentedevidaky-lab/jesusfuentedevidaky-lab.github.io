// Calendario de toda la iglesia: todas las actividades de todos los ministerios, por mes.
import { html, useState, useConsulta, datosDe, Cargando, ErrorCarga, Modal, fmt, cuando } from './ui.js';
import { sb } from '../conexion.js';
import { TIPOS, DetalleActividad, cargarAgenda } from './programacion.js';

const mesFmt = new Intl.DateTimeFormat('es', { month: 'long', year: 'numeric' });
const DIAS = ['lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom'];
const clave = (f) => `${f.getFullYear()}-${f.getMonth()}-${f.getDate()}`;

export function Calendario({ d, p }) {
  const [mes, setMes] = useState(() => { const h = new Date(); return new Date(h.getFullYear(), h.getMonth(), 1); });
  const [filtro, setFiltro] = useState('');
  const [abierta, setAbierta] = useState(null);
  const [dia, setDia] = useState(null);
  const inicio = new Date(mes); inicio.setDate(1 - ((mes.getDay() + 6) % 7));
  const fin = new Date(inicio); fin.setDate(inicio.getDate() + 42);
  const c = useConsulta(() => cargarAgenda({ desde: inicio, hasta: fin }), [mes.getTime()]);

  const mover = (n) => setMes(new Date(mes.getFullYear(), mes.getMonth() + n, 1));
  const acts = (c.datos?.actividades || []).filter((a) => !filtro || a.ministerio_id === filtro);
  const porDia = {};
  acts.forEach((a) => { (porDia[clave(new Date(a.inicio))] ||= []).push(a); });
  const hoy = clave(new Date());
  const celdas = Array.from({ length: 42 }, (_, i) => { const f = new Date(inicio); f.setDate(inicio.getDate() + i); return f; });
  const nombreM = (id) => d.ministerios.find((m) => m.id === id);
  const delMes = acts.filter((a) => new Date(a.inicio).getMonth() === mes.getMonth());

  return html`<section class="vista contenedor">
    <h1>Calendario de la iglesia</h1>
    <div class="barra-herramientas calendario__barra">
      <button class="boton boton--borde-oscuro mini" onClick=${() => mover(-1)} aria-label="Mes anterior">‹</button>
      <h2 class="calendario__mes">${mesFmt.format(mes)}</h2>
      <button class="boton boton--borde-oscuro mini" onClick=${() => mover(1)} aria-label="Mes siguiente">›</button>
      <button class="enlace" onClick=${() => { const h = new Date(); setMes(new Date(h.getFullYear(), h.getMonth(), 1)); }}>Hoy</button>
      <select aria-label="Filtrar por ministerio" value=${filtro} onChange=${(e) => setFiltro(e.target.value)}>
        <option value="">Todos los ministerios</option>${d.ministerios.map((m) => html`<option value=${m.id}>${m.nombre}</option>`)}</select>
    </div>
    ${c.error ? html`<${ErrorCarga} error=${c.error} reintentar=${c.recargar} />` : !c.datos ? html`<${Cargando} />` : html`
      <div class="calendario" role="grid" aria-label=${mesFmt.format(mes)}>
        ${DIAS.map((x) => html`<div class="calendario__dia-semana" role="columnheader">${x}</div>`)}
        ${celdas.map((f) => {
          const lista = porDia[clave(f)] || [];
          const fuera = f.getMonth() !== mes.getMonth();
          return html`<button role="gridcell" class=${`calendario__celda ${fuera ? 'calendario__celda--fuera' : ''} ${clave(f) === hoy ? 'calendario__celda--hoy' : ''}`}
            key=${clave(f)} onClick=${() => lista.length && setDia({ f, lista })} aria-label=${`${fmt.dia.format(f)}: ${lista.length} actividades`}>
            <span class="calendario__num">${f.getDate()}</span>
            ${lista.slice(0, 3).map((a) => html`<span class=${`calendario__evento m-${nombreM(a.ministerio_id)?.clave}`}>${fmt.hora.format(new Date(a.inicio)).replace(' ', '')} ${a.titulo}</span>`)}
            ${lista.length > 3 && html`<span class="calendario__mas">+${lista.length - 3} más</span>`}
          </button>`;
        })}
      </div>
      <div class="bloque calendario__lista">
        <h2>Este mes</h2>
        ${delMes.length === 0 ? html`<p class="vacio">No hay actividades este mes.</p>` : html`<ul class="filas">${delMes.map((a) => html`<li class="fila" key=${a.id}>
          <button class="fila__abrir" onClick=${() => setAbierta(a)}>
            <span class="fecha-mini"><b>${new Date(a.inicio).getDate()}</b>${fmt.diaCorto.format(new Date(a.inicio)).split(' ')[0]}</span>
            <span class="fila__datos"><span class="fila__nombre">${a.titulo}</span>
              <span class="fila__detalle">${TIPOS[a.tipo]} · ${nombreM(a.ministerio_id)?.nombre} · ${cuando(a.inicio, a.fin)}</span></span>
            ${a.publica && html`<span class="chip">Pública</span>`}</button></li>`)}</ul>`}
      </div>`}
    ${dia && html`<${Modal} titulo=${fmt.dia.format(dia.f)} cerrar=${() => setDia(null)}>
      <ul class="filas">${dia.lista.map((a) => html`<li class="fila" key=${a.id}><button class="fila__abrir" onClick=${() => { setDia(null); setAbierta(a); }}>
        <span class="fila__datos"><span class="fila__nombre">${a.titulo}</span><span class="fila__detalle">${nombreM(a.ministerio_id)?.nombre} · ${cuando(a.inicio, a.fin)}</span></span></button></li>`)}</ul>
    <//>`}
    ${abierta && html`<${DetalleActividad} d=${d} p=${p} actividad=${abierta} agenda=${c.datos} recargar=${c.recargar} cerrar=${() => setAbierta(null)} />`}
  </section>`;
}
