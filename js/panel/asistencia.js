// Asistencia: conteo por fecha y grupo (sin nombres). Niños por salón, ujieres por culto, jóvenes por reunión…
import { html, useState, ejecutar, useConsulta, datosDe, Cargando, ErrorCarga, Campo, fmt, confirmar } from './ui.js';
import { sb } from '../conexion.js';

// textos: { titulo, grupos: ['Adultos', 'Niños', …], ayuda }
export function Asistencia({ d, p, m, textos = {} }) {
  const grupos = textos.grupos || ['General'];
  const c = useConsulta(async () => {
    const desde = new Date(Date.now() - 120 * 86400000).toISOString().slice(0, 10);
    const filas = datosDe(await sb.from('asistencia').select('*').eq('ministerio_id', m.id).gte('fecha', desde).order('fecha', { ascending: false }));
    const acts = datosDe(await sb.from('actividades').select('id,titulo,inicio').gte('inicio', new Date(Date.now() - 14 * 86400000).toISOString())
      .lte('inicio', new Date(Date.now() + 86400000).toISOString()).order('inicio', { ascending: false }).limit(30));
    return { filas, acts };
  }, [m.id]);
  const hoy = new Date().toISOString().slice(0, 10);
  const [f, setF] = useState({ fecha: hoy, grupo: grupos[0], cantidad: '', nuevos: '', actividad_id: '', notas: '' });
  if (c.error) return html`<${ErrorCarga} error=${c.error} reintentar=${c.recargar} />`;
  if (!c.datos) return html`<${Cargando} />`;
  const { filas, acts } = c.datos;
  const puede = p.admin || p.pertenece(m.id);

  // Agrupar por fecha para ver el total de cada día.
  const porFecha = {};
  filas.forEach((x) => { (porFecha[x.fecha] ||= []).push(x); });
  const fechas = Object.keys(porFecha).sort().reverse();
  const totales = fechas.map((k) => porFecha[k].reduce((s, x) => s + x.cantidad, 0));
  const ultimas = totales.slice(0, 8).reverse();
  const maximo = Math.max(1, ...ultimas);
  const promedio = totales.length ? Math.round(totales.reduce((a, b) => a + b, 0) / totales.length) : 0;
  const nuevos = filas.reduce((s, x) => s + x.nuevos, 0);

  const anotar = async (e) => {
    e.preventDefault();
    const ok = await ejecutar(() => sb.from('asistencia').insert({ ministerio_id: m.id, fecha: f.fecha, grupo: f.grupo.trim() || 'General', cantidad: Number(f.cantidad) || 0,
      nuevos: Number(f.nuevos) || 0, actividad_id: f.actividad_id || null, notas: f.notas.trim() || null, registrado_por: d.yo.id }), 'Asistencia anotada.', c.recargar);
    if (ok) setF({ ...f, cantidad: '', nuevos: '', notas: '' });
  };

  return html`<div class="bloque">
    <h2>${textos.titulo || 'Asistencia'}</h2>
    ${textos.ayuda && html`<p class="ayuda">${textos.ayuda}</p>`}
    <dl class="cifras">
      <div><dt>Promedio por día</dt><dd>${promedio}</dd></div>
      <div><dt>Última vez</dt><dd>${totales[0] ?? 0}</dd></div>
      <div><dt>Nuevos (4 meses)</dt><dd>${nuevos}</dd></div>
    </dl>
    ${ultimas.length > 1 && html`<figure class="barras" aria-label="Asistencia de los últimos días">
      ${ultimas.map((v, i) => { const k = fechas[ultimas.length - 1 - i]; return html`<div class="barras__col" key=${k}>
        <span class="barras__valor">${v}</span><span class="barras__barra" style=${`height:${Math.round((v / maximo) * 100)}%`}></span>
        <span class="barras__dia">${fmt.diaCorto.format(new Date(`${k}T12:00`)).replace(/\.$/, '')}</span></div>`; })}
    </figure>`}
    ${puede && html`<form class="formulario formulario--plano tarjeta-form" onSubmit=${anotar}>
      <div class="fila-campos">
        <${Campo} id="as-fecha" etiqueta="Fecha" ancho="0 1 10rem"><input id="as-fecha" type="date" required max=${hoy} value=${f.fecha} onInput=${(e) => setF({ ...f, fecha: e.target.value })} /><//>
        <${Campo} id="as-grupo" etiqueta="Grupo" ancho="1 1 10rem">
          <input id="as-grupo" list="as-grupos" maxlength="60" value=${f.grupo} onInput=${(e) => setF({ ...f, grupo: e.target.value })} />
          <datalist id="as-grupos">${grupos.map((g) => html`<option value=${g}></option>`)}</datalist><//>
        <${Campo} id="as-cant" etiqueta="Cuántos" ancho="0 1 6rem"><input id="as-cant" type="number" min="0" required inputmode="numeric" value=${f.cantidad} onInput=${(e) => setF({ ...f, cantidad: e.target.value })} /><//>
        <${Campo} id="as-nuevos" etiqueta="Nuevos" ancho="0 1 6rem"><input id="as-nuevos" type="number" min="0" inputmode="numeric" value=${f.nuevos} onInput=${(e) => setF({ ...f, nuevos: e.target.value })} /><//>
      </div>
      ${acts.length > 0 && html`<${Campo} id="as-act" etiqueta="Actividad (opcional)"><select id="as-act" value=${f.actividad_id} onChange=${(e) => setF({ ...f, actividad_id: e.target.value })}>
        <option value="">Ninguna</option>${acts.map((a) => html`<option value=${a.id}>${a.titulo} · ${fmt.diaCorto.format(new Date(a.inicio))}</option>`)}</select><//>`}
      <div class="acciones-form"><button class="boton boton--principal mini" type="submit">Anotar asistencia</button></div>
    </form>`}
    ${fechas.length === 0 ? html`<p class="vacio">Todavía no hay asistencia anotada.</p>` : html`<div class="tabla-envoltura"><table class="tabla">
      <thead><tr><th>Fecha</th><th>Grupo</th><th>Cuántos</th><th>Nuevos</th><th><span class="solo-lectores">Acciones</span></th></tr></thead>
      <tbody>${filas.map((x) => html`<tr key=${x.id}><td>${fmt.diaCorto.format(new Date(`${x.fecha}T12:00`))}</td><td>${x.grupo}</td><td><b>${x.cantidad}</b></td><td>${x.nuevos || '—'}</td>
        <td>${(x.registrado_por === d.yo.id || p.gestiona(m.id)) && html`<button class="enlace enlace--peligro" onClick=${async () => await confirmar('¿Borrar este conteo?') && ejecutar(() => sb.from('asistencia').delete().eq('id', x.id), 'Borrado.', c.recargar)}>Borrar</button>`}</td></tr>`)}</tbody>
    </table></div>`}
  </div>`;
}
