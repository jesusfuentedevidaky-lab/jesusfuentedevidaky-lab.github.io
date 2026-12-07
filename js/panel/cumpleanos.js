// Cumpleaños: los próximos, en orden, para todos los miembros. Solo día y mes (rpc cumpleanos, migración 041).
import { html, useConsulta, datosDe, Cargando, ErrorCarga } from './ui.js';
import { sb } from '../conexion.js';
import { PersonaFila } from './retrato.js';

const DIA = 86400000;
const bisiesto = (a) => (a % 4 === 0 && a % 100 !== 0) || a % 400 === 0;

// Próxima fecha del cumpleaños desde hoy (el 29 de febrero se celebra el 28 en años no bisiestos).
function proxima(mes, dia, hoy) {
  const en = (a) => new Date(a, mes - 1, mes === 2 && dia === 29 && !bisiesto(a) ? 28 : dia);
  const f = en(hoy.getFullYear());
  return f < hoy ? en(hoy.getFullYear() + 1) : f;
}

const cuando = (n) => n === 0 ? '¡Hoy!' : n === 1 ? 'Mañana' : `En ${n} días`;

export function Cumpleanos({ d }) {
  const { datos, error, cargando, recargar } = useConsulta(async () => datosDe(await sb.rpc('cumpleanos')), []);
  const ahora = new Date();
  const hoy = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate());
  const lista = (datos || [])
    .filter((x) => d.personas.some((y) => y.id === x.id))
    .map((x) => { const f = proxima(x.mes, x.dia, hoy); return { ...x, f, faltan: Math.round((f - hoy) / DIA) }; })
    .sort((a, b) => a.faltan - b.faltan || d.personas.find((y) => y.id === a.id).nombre.localeCompare(d.personas.find((y) => y.id === b.id).nombre, 'es'));
  return html`<section class="vista contenedor">
    <h1>Cumpleaños</h1>
    ${cargando ? html`<${Cargando} />` : error ? html`<${ErrorCarga} error=${error} reintentar=${recargar} />`
      : !lista.length ? html`<p class="ayuda">Todavía nadie ha puesto su cumpleaños. Ponlo en Mi perfil.</p>`
      : html`<ul class="filas cumpleanos">
        ${lista.map((x) => html`<li class=${`fila cumple ${x.faltan === 0 ? 'cumple--hoy' : ''}`} key=${x.id}>
          <${PersonaFila} d=${d} id=${x.id} tam="m" />
          <span class="cumple__fecha"><b>${x.f.toLocaleDateString('es', { day: 'numeric', month: 'long' })}</b>
            ${x.faltan <= 30 && html`<small>${cuando(x.faltan)}</small>`}</span>
        </li>`)}</ul>`}
  </section>`;
}
