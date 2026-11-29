// Lista de artículos: buscar, filtrar, totales como el Excel, exportar e imprimir.
import { html, useState, useRef } from '../ui.js';
import { imprimir } from '../tesoreria/comun.js';
import { ESTADOS, dinero, valorDe, pideReponer, totales, nombreMinisterio, opciones, CATEGORIAS, UBICACIONES, exportar } from './comun.js';

export function Articulos({ d, p, items, general, puedeCrear, abrir, mover, historial, escanear }) {
  const [buscar, setBuscar] = useState('');
  const [categoria, setCategoria] = useState('');
  const [ubicacion, setUbicacion] = useState('');
  const [estado, setEstado] = useState('');
  const [soloAlertas, setSoloAlertas] = useState(false);
  const hoja = useRef();

  const t = buscar.trim().toLowerCase();
  const campos = (i) => [i.codigo, i.nombre, i.marca, i.serie, i.responsable, i.ubicacion, i.categoria].filter(Boolean).join(' ').toLowerCase();
  const filas = items.filter((i) => (!t || campos(i).includes(t)) && (!categoria || i.categoria === categoria)
    && (!ubicacion || i.ubicacion === ubicacion) && (!estado || i.estado === estado) && (!soloAlertas || pideReponer(i)));
  const tot = totales(filas);
  const hayFiltro = t || categoria || ubicacion || estado || soloAlertas;

  return html`<div class="bloque" ref=${hoja}>
    <dl class="cifras">
      <div><dt>Artículos registrados</dt><dd>${tot.articulos}</dd></div>
      <div><dt>Existencias totales</dt><dd>${tot.existencias}</dd></div>
      <div><dt>Valor patrimonial</dt><dd>${dinero(tot.valor)}</dd></div>
      <div><dt>Alertas de reposición</dt><dd class=${tot.alertas ? 'cifras--alerta' : ''}>${tot.alertas}</dd></div>
    </dl>
    <div class="barra-herramientas no-imprimir">
      ${puedeCrear && html`<button class="boton boton--principal mini" onClick=${() => abrir({})}>Registrar artículo</button>`}
      <button class="boton boton--borde-oscuro mini" onClick=${escanear}>Escanear código</button>
      <input class="buscador" type="search" placeholder="Buscar por código, nombre, marca, serie o responsable" value=${buscar}
        onInput=${(e) => setBuscar(e.target.value)} aria-label="Buscar en el inventario" />
      <select aria-label="Categoría" value=${categoria} onChange=${(e) => setCategoria(e.target.value)}>
        <option value="">Todas las categorías</option>${opciones(CATEGORIAS, items, 'categoria').filter((x) => items.some((i) => i.categoria === x)).map((x) => html`<option>${x}</option>`)}</select>
      <select aria-label="Ubicación" value=${ubicacion} onChange=${(e) => setUbicacion(e.target.value)}>
        <option value="">Todas las ubicaciones</option>${opciones(UBICACIONES, items, 'ubicacion').filter((x) => items.some((i) => i.ubicacion === x)).map((x) => html`<option>${x}</option>`)}</select>
      <select aria-label="Estado" value=${estado} onChange=${(e) => setEstado(e.target.value)}>
        <option value="">Todos los estados</option>${Object.entries(ESTADOS).map(([v, x]) => html`<option value=${v}>${x}</option>`)}</select>
      <label class="casillas"><input type="checkbox" checked=${soloAlertas} onChange=${(e) => setSoloAlertas(e.target.checked)} /> Solo por reponer</label>
      <button class="boton boton--borde-oscuro mini" disabled=${!filas.length}
        onClick=${() => exportar(d, filas, `inventario-${new Date().toISOString().slice(0, 10)}.csv`)}>Exportar a Excel</button>
      <button class="boton boton--borde-oscuro mini" disabled=${!filas.length} onClick=${() => imprimir(hoja.current)}>Imprimir</button>
    </div>
    ${filas.length === 0 ? html`<p class="vacio">${hayFiltro ? 'Nada coincide con los filtros.' : 'Todavía no hay artículos. Regístralos a mano o escanea su código.'}</p>`
    : html`<div class="tabla-envoltura"><table class="tabla">
      <thead><tr><th>Código</th><th>Artículo</th>${general && html`<th>Ministerio</th>`}<th class="num">Existencia</th>
        <th class="num">Valor</th><th>Ubicación</th><th>Estado</th><th class="no-imprimir"><span class="solo-lectores">Acciones</span></th></tr></thead>
      <tbody>${filas.map((i) => html`<tr key=${i.id}>
        <td><code>${i.codigo}</code></td>
        <td><button class="enlace" onClick=${() => abrir(i)}>${i.nombre}</button><br />
          <small class="ayuda">${[i.categoria, i.marca, i.responsable && `a cargo de ${i.responsable}`].filter(Boolean).join(' · ')}</small></td>
        ${general && html`<td>${nombreMinisterio(d, i.ministerio_id)}</td>`}
        <td class="num"><b>${i.cantidad}</b> <small class="ayuda">${i.unidad.toLowerCase()}</small>
          ${pideReponer(i) && html`<br /><span class="chip chip--pendiente">Reponer</span>`}</td>
        <td class="num">${dinero(valorDe(i))}<br /><small class="ayuda">${dinero(i.valor_unitario)} c/u</small></td>
        <td>${i.ubicacion || '—'}</td>
        <td><span class=${`chip ${i.estado === 'bueno' ? '' : 'chip--pendiente'}`}>${ESTADOS[i.estado]}</span></td>
        <td class="no-imprimir acciones-fila">
          ${p.editaInventario(i.ministerio_id) && html`<button class="boton boton--borde-oscuro mini" onClick=${() => mover(i)}>Mover</button>`}
          <button class="boton boton--borde-oscuro mini" onClick=${() => historial(i)}>Historial</button></td>
      </tr>`)}</tbody>
      <tfoot><tr><th colspan=${general ? 3 : 2}>Total${hayFiltro ? ' (filtrado)' : ''}</th><th class="num">${tot.existencias}</th>
        <th class="num">${dinero(tot.valor)}</th><th colspan="3"></th></tr></tfoot>
    </table></div>`}
  </div>`;
}
