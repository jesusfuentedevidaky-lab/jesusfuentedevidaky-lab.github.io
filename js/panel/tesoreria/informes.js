// Informes del año: mes por mes, por tipo de entrada, por ministerio y por método.
// Se pueden imprimir (para la reunión de la iglesia) o bajar a Excel.
import { html, useState, useRef, useConsulta, datosDe, Cargando, ErrorCarga } from '../ui.js';
import { sb } from '../../conexion.js';
import { TIPOS, CATEGORIAS, MESES, dinero, suma, anioActual, aniosRecientes, rangoAnio, useCatalogos, nombrePor, donanteDe,
  nombreMinisterio, descargarCSV, imprimir } from './comun.js';

const agrupar = (filas, clave) => {
  const m = new Map();
  filas.forEach((x) => m.set(clave(x), (m.get(clave(x)) || 0) + Number(x.monto)));
  return [...m.entries()].sort((a, b) => b[1] - a[1]);
};

function Tabla({ titulo, filas, nombre }) {
  const total = filas.reduce((s, [, v]) => s + v, 0);
  if (!filas.length) return null;
  return html`<div><h3>${titulo}</h3><table class="tabla">
    <tbody>${filas.map(([k, v]) => html`<tr key=${k}><td>${nombre(k)}</td><td class="num">${dinero(v)}</td>
      <td class="num ayuda">${total ? Math.round((v / total) * 100) : 0}%</td></tr>`)}</tbody>
    <tfoot><tr><th>Total</th><th class="num">${dinero(total)}</th><th></th></tr></tfoot>
  </table></div>`;
}

export function Informes({ d }) {
  const cat = useCatalogos();
  const [anio, setAnio] = useState(anioActual());
  const hoja = useRef();
  const c = useConsulta(async () => {
    const [desde, hasta] = rangoAnio(anio);
    const [e, s] = await Promise.all([
      sb.from('tesoreria_entradas').select('*').gte('fecha', desde).lte('fecha', hasta).order('fecha'),
      sb.from('tesoreria_salidas').select('*').gte('fecha', desde).lte('fecha', hasta).order('fecha'),
    ]);
    return { entradas: datosDe(e), salidas: datosDe(s) };
  }, [anio]);

  if (c.error || cat.error) return html`<${ErrorCarga} error=${c.error || cat.error} reintentar=${() => { c.recargar(); cat.recargar(); }} />`;
  if (!c.datos || !cat.datos) return html`<${Cargando} />`;
  const { entradas, salidas } = c.datos;
  const delMes = (filas, i) => filas.filter((x) => Number(x.fecha.slice(5, 7)) === i + 1);
  const meses = MESES.map((nombre, i) => {
    const e = delMes(entradas, i), s = delMes(salidas, i);
    return { nombre, diezmos: suma(e.filter((x) => x.tipo === 'diezmo')), ofrendas: suma(e.filter((x) => x.tipo === 'ofrenda')),
      otras: suma(e.filter((x) => !['diezmo', 'ofrenda'].includes(x.tipo))), entradas: suma(e), salidas: suma(s) };
  });
  const totalE = suma(entradas), totalS = suma(salidas);
  const maximo = Math.max(1, ...meses.map((m) => Math.max(m.entradas, m.salidas)));

  const exportarEntradas = () => descargarCSV(`entradas-${anio}.csv`, ['Fecha', 'Quién dio', 'Tipo', 'Monto', 'Método', 'Cuenta', 'Referencia', 'Notas'],
    entradas.map((e) => [e.fecha, donanteDe(d, e), TIPOS[e.tipo], Number(e.monto).toFixed(2), nombrePor(cat.datos.metodos, e.metodo_id),
      nombrePor(cat.datos.cuentas, e.cuenta_id), e.referencia, e.notas]));
  const exportarSalidas = () => descargarCSV(`salidas-${anio}.csv`, ['Fecha', 'Para qué', 'Categoría', 'Ministerio', 'Monto', 'Método', 'Cuenta', 'Pagado a', 'Referencia', 'Notas'],
    salidas.map((s) => [s.fecha, s.concepto, CATEGORIAS[s.categoria], nombreMinisterio(d, s.ministerio_id), Number(s.monto).toFixed(2),
      nombrePor(cat.datos.metodos, s.metodo_id), nombrePor(cat.datos.cuentas, s.cuenta_id), s.pagado_a, s.referencia, s.notas]));
  const exportarResumen = () => descargarCSV(`resumen-${anio}.csv`, ['Mes', 'Diezmos', 'Ofrendas', 'Otras entradas', 'Total entradas', 'Salidas', 'Diferencia'],
    [...meses.map((m) => [m.nombre, m.diezmos, m.ofrendas, m.otras, m.entradas, m.salidas, m.entradas - m.salidas].map((v) => typeof v === 'number' ? v.toFixed(2) : v)),
      ['Total', ...['diezmos', 'ofrendas', 'otras', 'entradas', 'salidas'].map((k) => suma(meses.map((m) => ({ monto: m[k] }))).toFixed(2)), (totalE - totalS).toFixed(2)]]);

  return html`<div class="bloque">
    <div class="barra-herramientas">
      <select aria-label="Año" value=${anio} onChange=${(e) => setAnio(Number(e.target.value))}>${aniosRecientes().map((a) => html`<option value=${a}>${a}</option>`)}</select>
      <button class="boton boton--principal mini" onClick=${() => imprimir(hoja.current)}>Imprimir informe</button>
      <button class="boton boton--borde-oscuro mini" onClick=${exportarResumen}>Exportar resumen</button>
      <button class="boton boton--borde-oscuro mini" onClick=${exportarEntradas} disabled=${!entradas.length}>Exportar entradas</button>
      <button class="boton boton--borde-oscuro mini" onClick=${exportarSalidas} disabled=${!salidas.length}>Exportar salidas</button>
    </div>
    <article class="hoja" ref=${hoja}>
      <header class="hoja__cabeza"><h2>Informe de tesorería ${anio}</h2><p>Jesús Fuente de Vida · Fairdale, KY</p></header>
      <dl class="cifras">
        <div><dt>Entradas</dt><dd>${dinero(totalE)}</dd></div>
        <div><dt>Salidas</dt><dd>${dinero(totalS)}</dd></div>
        <div><dt>Diferencia</dt><dd class=${totalE - totalS < 0 ? 'cifras--alerta' : ''}>${dinero(totalE - totalS)}</dd></div>
      </dl>
      <figure class="barras barras--doble" aria-label="Entradas y salidas por mes">
        ${meses.map((m) => html`<div class="barras__col" key=${m.nombre}>
          <span class="barras__valor"></span>
          <span class="barras__par"><span class="barras__barra" style=${`height:${(m.entradas / maximo) * 100}%`} title=${`Entradas ${dinero(m.entradas)}`}></span>
            <span class="barras__barra barras__barra--salida" style=${`height:${(m.salidas / maximo) * 100}%`} title=${`Salidas ${dinero(m.salidas)}`}></span></span>
          <span class="barras__dia">${m.nombre.slice(0, 3)}</span></div>`)}
      </figure>
      <p class="leyenda"><span class="leyenda__muestra"></span> Entradas <span class="leyenda__muestra leyenda__muestra--salida"></span> Salidas</p>
      <div class="tabla-envoltura"><table class="tabla">
        <thead><tr><th>Mes</th><th class="num">Diezmos</th><th class="num">Ofrendas</th><th class="num">Otras</th><th class="num">Entradas</th><th class="num">Salidas</th><th class="num">Diferencia</th></tr></thead>
        <tbody>${meses.map((m) => html`<tr key=${m.nombre}><td>${m.nombre}</td><td class="num">${dinero(m.diezmos)}</td><td class="num">${dinero(m.ofrendas)}</td>
          <td class="num">${dinero(m.otras)}</td><td class="num">${dinero(m.entradas)}</td><td class="num">${dinero(m.salidas)}</td>
          <td class="num ${m.entradas - m.salidas < 0 ? 'cifras--alerta' : ''}">${dinero(m.entradas - m.salidas)}</td></tr>`)}</tbody>
        <tfoot><tr><th>Total</th>${['diezmos', 'ofrendas', 'otras', 'entradas', 'salidas'].map((k) => html`<th class="num">${dinero(suma(meses.map((m) => ({ monto: m[k] }))))}</th>`)}
          <th class="num">${dinero(totalE - totalS)}</th></tr></tfoot>
      </table></div>
      <div class="rejilla rejilla--dos">
        <${Tabla} titulo="Entradas por tipo" filas=${agrupar(entradas, (x) => x.tipo)} nombre=${(k) => TIPOS[k]} />
        <${Tabla} titulo="Entradas por método de pago" filas=${agrupar(entradas, (x) => x.metodo_id)} nombre=${(k) => nombrePor(cat.datos.metodos, k)} />
        <${Tabla} titulo="Salidas por ministerio" filas=${agrupar(salidas, (x) => x.ministerio_id || '')} nombre=${(k) => nombreMinisterio(d, k || null)} />
        <${Tabla} titulo="Salidas por categoría" filas=${agrupar(salidas, (x) => x.categoria)} nombre=${(k) => CATEGORIAS[k]} />
      </div>
    </article>
  </div>`;
}
