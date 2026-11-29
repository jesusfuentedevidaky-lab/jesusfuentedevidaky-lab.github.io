// Resumen general, como la hoja «Resumen» del Excel: totales y control por ministerio, categoría, ubicación y estado.
import { html } from '../ui.js';
import { dinero, totales, agrupar, nombreMinisterio, ESTADOS, valorDe } from './comun.js';

function Tabla({ titulo, filas }) {
  const max = Math.max(...filas.map((x) => x.valor), 1);
  return html`<section class="bloque">
    <h2>${titulo}</h2>
    <div class="tabla-envoltura"><table class="tabla">
      <thead><tr><th>${titulo.replace(/^(Patrimonio )?[Pp]or /, '').replace(/^./, (c) => c.toUpperCase())}</th><th class="num">Artículos</th><th class="num">Existencias</th><th class="num">Valor total</th></tr></thead>
      <tbody>${filas.map((x) => html`<tr key=${x.nombre}>
        <td>${x.nombre}<div class="barra-valor" style=${`width:${Math.round((x.valor / max) * 100)}%`}></div></td>
        <td class="num">${x.articulos}</td><td class="num">${x.existencias}</td><td class="num">${dinero(x.valor)}</td></tr>`)}</tbody>
    </table></div>
  </section>`;
}

export function Resumen({ d, items, general }) {
  if (!items.length) return html`<p class="vacio">Todavía no hay artículos para resumir.</p>`;
  const tot = totales(items);
  const sinValor = items.filter((i) => !Number(i.valor_unitario)).length;
  const caros = [...items].sort((a, b) => valorDe(b) - valorDe(a)).slice(0, 5);
  return html`<div>
    <dl class="cifras">
      <div><dt>Artículos registrados</dt><dd>${tot.articulos}</dd></div>
      <div><dt>Existencias totales</dt><dd>${tot.existencias}</dd></div>
      <div><dt>Valor patrimonial</dt><dd>${dinero(tot.valor)}</dd></div>
      <div><dt>Alertas de reposición</dt><dd class=${tot.alertas ? 'cifras--alerta' : ''}>${tot.alertas}</dd></div>
      <div><dt>Sin valor asignado</dt><dd class=${sinValor ? 'cifras--alerta' : ''}>${sinValor}</dd></div>
    </dl>
    <div class="rejilla rejilla--dos">
      ${general && html`<${Tabla} titulo="Patrimonio por ministerio" filas=${agrupar(items, (i) => nombreMinisterio(d, i.ministerio_id))} />`}
      <${Tabla} titulo="Por categoría" filas=${agrupar(items, (i) => i.categoria)} />
      <${Tabla} titulo="Por ubicación" filas=${agrupar(items, (i) => i.ubicacion)} />
      <${Tabla} titulo="Por estado" filas=${agrupar(items, (i) => ESTADOS[i.estado])} />
      <${Tabla} titulo="Por responsable" filas=${agrupar(items, (i) => i.responsable)} />
      <section class="bloque">
        <h2>Los de más valor</h2>
        <ul class="filas">${caros.map((i) => html`<li class="fila" key=${i.id}><span class="fila__datos">
          <span class="fila__nombre">${i.nombre}</span><span class="fila__detalle">${i.codigo} · ${i.ubicacion || 'sin ubicación'}</span></span>
          <b>${dinero(valorDe(i))}</b></li>`)}</ul>
      </section>
    </div>
  </div>`;
}
