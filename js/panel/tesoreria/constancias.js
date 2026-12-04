// Constancias anuales: lo que dio cada persona en el año, listo para imprimir a su nombre.
import { html, useState, useRef, useConsulta, datosDe, Cargando, ErrorCarga } from '../ui.js';
import { sb } from '../../conexion.js';
import { PersonaFila } from '../retrato.js';
import { TIPOS, dinero, suma, fecha, hoy, anioActual, aniosRecientes, rangoAnio, useCatalogos, nombrePor, donanteDe, imprimir } from './comun.js';

// Enero a marzo: lo normal es preparar las del año anterior.
const anioPorDefecto = () => (new Date().getMonth() < 3 ? anioActual() - 1 : anioActual());
const claveDe = (e) => e.persona_id || `nombre:${(e.donante || '').trim().toLowerCase()}`;

export function Constancias({ d }) {
  const cat = useCatalogos();
  const [anio, setAnio] = useState(anioPorDefecto());
  const [buscar, setBuscar] = useState('');
  const [elegidas, setElegidas] = useState(null);   // claves de las personas a mostrar
  const hoja = useRef();
  const c = useConsulta(async () => {
    const [desde, hasta] = rangoAnio(anio);
    return datosDe(await sb.from('tesoreria_entradas').select('*').gte('fecha', desde).lte('fecha', hasta)
      .or('persona_id.not.is.null,donante.not.is.null').order('fecha'));
  }, [anio]);

  if (c.error || cat.error) return html`<${ErrorCarga} error=${c.error || cat.error} reintentar=${() => { c.recargar(); cat.recargar(); }} />`;
  if (!c.datos || !cat.datos) return html`<${Cargando} />`;
  const grupos = new Map();
  c.datos.forEach((e) => {
    const k = claveDe(e);
    if (!grupos.has(k)) grupos.set(k, { clave: k, nombre: donanteDe(d, e), filas: [] });
    grupos.get(k).filas.push(e);
  });
  const personas = [...grupos.values()].sort((a, b) => a.nombre.localeCompare(b.nombre));
  const t = buscar.trim().toLowerCase();
  const visibles = personas.filter((x) => !t || x.nombre.toLowerCase().includes(t));

  if (elegidas) {
    const lista = personas.filter((x) => elegidas.includes(x.clave));
    return html`<div class="bloque">
      <div class="barra-herramientas">
        <button class="boton boton--borde-oscuro mini" onClick=${() => setElegidas(null)}>← Volver a la lista</button>
        <button class="boton boton--principal mini" onClick=${() => imprimir(hoja.current)}>Imprimir ${lista.length > 1 ? `las ${lista.length} constancias` : 'constancia'}</button>
      </div>
      <div ref=${hoja}>${lista.map((x) => html`<${Constancia} key=${x.clave} cat=${cat} anio=${anio} persona=${x} />`)}</div>
    </div>`;
  }

  return html`<div class="bloque">
    <h2>Constancias de contribuciones</h2>
    <p class="ayuda">Elige el año y la persona. La constancia sale a su nombre con cada diezmo y ofrenda del año, lista para imprimir o guardar como PDF. Las ofrendas anónimas no aparecen.</p>
    <div class="barra-herramientas">
      <select aria-label="Año" value=${anio} onChange=${(e) => setAnio(Number(e.target.value))}>${aniosRecientes().map((a) => html`<option value=${a}>${a}</option>`)}</select>
      <input class="buscador" type="search" placeholder="Buscar persona" value=${buscar} onInput=${(e) => setBuscar(e.target.value)} aria-label="Buscar persona" />
      <button class="boton boton--borde-oscuro mini" disabled=${!personas.length} onClick=${() => setElegidas(personas.map((x) => x.clave))}>Imprimir todas (${personas.length})</button>
    </div>
    ${visibles.length === 0 ? html`<p class="vacio">${personas.length ? 'Nadie coincide con la búsqueda.' : `No hay contribuciones a nombre de alguien en ${anio}.`}</p>`
    : html`<div class="tabla-envoltura"><table class="tabla">
      <thead><tr><th>Persona</th><th class="num">Veces</th><th class="num">Total del año</th><th><span class="solo-lectores">Acciones</span></th></tr></thead>
      <tbody>${visibles.map((x) => html`<tr key=${x.clave}>
        <td>${x.clave.startsWith('nombre:') ? x.nombre : html`<${PersonaFila} d=${d} id=${x.clave} />`}</td><td class="num">${x.filas.length}</td><td class="num">${dinero(suma(x.filas))}</td>
        <td><button class="boton boton--principal mini" onClick=${() => setElegidas([x.clave])}>Ver constancia</button></td>
      </tr>`)}</tbody>
    </table></div>`}
  </div>`;
}

function Constancia({ cat, anio, persona }) {
  const porTipo = Object.keys(TIPOS).map((k) => [k, suma(persona.filas.filter((e) => e.tipo === k))]).filter(([, v]) => v > 0);
  return html`<article class="hoja constancia">
    <header class="hoja__cabeza">
      <h2>Jesús Fuente de Vida</h2>
      <p>8804 National Tpke · Fairdale, KY 40118</p>
    </header>
    <h3 class="constancia__titulo">Constancia de contribuciones · Año ${anio}</h3>
    <p><b>Para:</b> ${persona.nombre}<br /><b>Fecha de emisión:</b> ${fecha(hoy())}</p>
    <p>Damos gracias a Dios por su fidelidad y generosidad. A continuación, el detalle de sus contribuciones a la iglesia
      del 1 de enero al 31 de diciembre de ${anio}.</p>
    <table class="tabla">
      <thead><tr><th>Fecha</th><th>Tipo</th><th>Método</th><th class="num">Cantidad</th></tr></thead>
      <tbody>${persona.filas.map((e) => html`<tr key=${e.id}><td>${fecha(e.fecha)}</td><td>${TIPOS[e.tipo]}</td>
        <td>${nombrePor(cat.datos.metodos, e.metodo_id)}</td><td class="num">${dinero(e.monto)}</td></tr>`)}</tbody>
      <tfoot>
        ${porTipo.length > 1 && porTipo.map(([k, v]) => html`<tr key=${k}><td colspan="3">Total ${TIPOS[k].toLowerCase()}</td><td class="num">${dinero(v)}</td></tr>`)}
        <tr><th colspan="3">Total del año</th><th class="num">${dinero(suma(persona.filas))}</th></tr>
      </tfoot>
    </table>
    <p class="constancia__legal">No se entregaron bienes ni servicios a cambio de estas contribuciones, aparte de beneficios
      religiosos intangibles.<br /><i>No goods or services were provided in exchange for these contributions other than intangible religious benefits.</i></p>
    <p class="constancia__versiculo">«Cada uno dé como propuso en su corazón: no con tristeza, ni por necesidad, porque Dios ama al dador alegre.» — 2 Corintios 9:7</p>
    <div class="constancia__firmas">
      <div><span></span>Tesorería</div>
      <div><span></span>Pastor</div>
    </div>
  </article>`;
}
