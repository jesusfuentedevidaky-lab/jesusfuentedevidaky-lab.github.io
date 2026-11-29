// Salidas de dinero: para qué fue, qué ministerio lo gastó, cuánto y de qué cuenta salió.
import { html, useState, ejecutar, useConsulta, datosDe, Cargando, ErrorCarga, Modal, Campo, confirmar, avisar } from '../ui.js';
import { sb } from '../../conexion.js';
import { CATEGORIAS, dinero, suma, fecha, hoy, mesActual, nombreMes, rangoMes, useCatalogos, nombrePor, nombreMinisterio, descargarCSV, leerSaldos } from './comun.js';
import { Cambios } from './historial.js';

const GENERAL = '__general';

export function Salidas({ d, p }) {
  const cat = useCatalogos();
  const [mes, setMes] = useState(mesActual());
  const [ministerio, setMinisterio] = useState('');
  const [categoria, setCategoria] = useState('');
  const [buscar, setBuscar] = useState('');
  const [editar, setEditar] = useState(null);
  const c = useConsulta(async () => {
    const [desde, hasta] = rangoMes(mes);
    return datosDe(await sb.from('tesoreria_salidas').select('*').gte('fecha', desde).lte('fecha', hasta)
      .order('fecha', { ascending: false }).order('creado_en', { ascending: false }));
  }, [mes]);

  if (c.error || cat.error) return html`<${ErrorCarga} error=${c.error || cat.error} reintentar=${() => { c.recargar(); cat.recargar(); }} />`;
  if (!c.datos || !cat.datos) return html`<${Cargando} />`;
  const t = buscar.trim().toLowerCase();
  const filas = c.datos.filter((s) => (!categoria || s.categoria === categoria)
    && (!ministerio || (ministerio === GENERAL ? !s.ministerio_id : s.ministerio_id === ministerio))
    && (!t || s.concepto.toLowerCase().includes(t) || (s.pagado_a || '').toLowerCase().includes(t)));
  const porMinisterio = [...new Set(filas.map((s) => s.ministerio_id))]
    .map((id) => [id, suma(filas.filter((s) => s.ministerio_id === id))]).sort((a, b) => b[1] - a[1]);

  const exportar = () => descargarCSV(`salidas-${mes}.csv`,
    ['Fecha', 'Para qué', 'Categoría', 'Ministerio', 'Monto', 'Método', 'Cuenta', 'Pagado a', 'Referencia', 'Notas'],
    filas.map((s) => [s.fecha, s.concepto, CATEGORIAS[s.categoria], nombreMinisterio(d, s.ministerio_id), Number(s.monto).toFixed(2),
      nombrePor(cat.datos.metodos, s.metodo_id), nombrePor(cat.datos.cuentas, s.cuenta_id), s.pagado_a, s.referencia, s.notas]));

  return html`<div class="bloque">
    <h2>Salidas <span class="contador">${filas.length}</span></h2>
    <dl class="cifras">
      <div><dt>Total de ${nombreMes(mes).toLowerCase()}</dt><dd>${dinero(suma(filas))}</dd></div>
      ${porMinisterio.slice(0, 5).map(([id, v]) => html`<div key=${id || 'g'}><dt>${nombreMinisterio(d, id)}</dt><dd>${dinero(v)}</dd></div>`)}
    </dl>
    <div class="barra-herramientas">
      ${p.editaTesoreria && html`<button class="boton boton--principal mini" onClick=${() => setEditar({})}>Registrar salida</button>`}
      <input type="month" aria-label="Mes" value=${mes} onChange=${(e) => e.target.value && setMes(e.target.value)} />
      <select aria-label="Ministerio" value=${ministerio} onChange=${(e) => setMinisterio(e.target.value)}>
        <option value="">Todos los ministerios</option><option value=${GENERAL}>Gasto general</option>
        ${d.ministerios.map((x) => html`<option value=${x.id}>${x.nombre}</option>`)}</select>
      <select aria-label="Categoría" value=${categoria} onChange=${(e) => setCategoria(e.target.value)}>
        <option value="">Todas las categorías</option>${Object.entries(CATEGORIAS).map(([v, x]) => html`<option value=${v}>${x}</option>`)}</select>
      <input class="buscador" type="search" placeholder="Buscar concepto o a quién se pagó" value=${buscar} onInput=${(e) => setBuscar(e.target.value)} aria-label="Buscar" />
      <button class="boton boton--borde-oscuro mini" onClick=${exportar} disabled=${!filas.length}>Exportar a Excel</button>
    </div>
    ${filas.length === 0 ? html`<p class="vacio">${c.datos.length ? 'Nada coincide con los filtros.' : `No hay salidas registradas en ${nombreMes(mes).toLowerCase()}.`}</p>`
    : html`<div class="tabla-envoltura"><table class="tabla">
      <thead><tr><th>Fecha</th><th>Para qué</th><th>Ministerio</th><th>Método</th><th class="num">Monto</th></tr></thead>
      <tbody>${filas.map((s) => html`<tr key=${s.id}>
        <td>${fecha(s.fecha)}</td>
        <td><button class="enlace" onClick=${() => setEditar(s)}>${s.concepto}</button><br /><small class="ayuda">${CATEGORIAS[s.categoria]}${s.pagado_a ? ` · ${s.pagado_a}` : ''}</small></td>
        <td>${nombreMinisterio(d, s.ministerio_id)}</td>
        <td>${nombrePor(cat.datos.metodos, s.metodo_id)}</td>
        <td class="num">${dinero(s.monto)}</td>
      </tr>`)}</tbody>
      <tfoot><tr><th colspan="4">Total</th><th class="num">${dinero(suma(filas))}</th></tr></tfoot>
    </table></div>`}
    ${editar && html`<${FormSalida} d=${d} p=${p} cat=${cat} salida=${editar} cerrar=${() => setEditar(null)}
      guardado=${async () => { setEditar(null); await c.recargar(); }} />`}
  </div>`;
}

export function FormSalida({ d, p, cat, salida, cerrar, guardado }) {
  const nueva = !salida.id;
  const metodos = cat.datos.metodos.filter((x) => x.activo || x.id === salida.metodo_id);
  const [f, setF] = useState({
    fecha: salida.fecha || hoy(), concepto: salida.concepto || '', categoria: salida.categoria || 'otro',
    ministerio_id: salida.ministerio_id || '', monto: salida.monto ?? '', metodo_id: salida.metodo_id || metodos[0]?.id || '',
    pagado_a: salida.pagado_a || '', referencia: salida.referencia || '', notas: salida.notas || '',
  });
  const soloVer = !p.editaTesoreria;
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const saldos = useConsulta(() => leerSaldos(), []);
  const cuentaDe = (m) => cat.datos.cuentas.find((c) => c.id === m?.cuenta_id);
  // Opción legible: primero la cuenta de donde sale el dinero, luego el método si no es obvio.
  const etiqueta = (m) => { const c = cuentaDe(m); if (!c) return m.nombre; return c.tipo === 'efectivo' ? `${c.nombre}` : `${c.nombre} · ${m.nombre}`; };
  const metodoElegido = metodos.find((x) => x.id === f.metodo_id);
  const cuentaElegida = !nueva && f.metodo_id === salida.metodo_id
    ? cat.datos.cuentas.find((c) => c.id === salida.cuenta_id) : cuentaDe(metodoElegido);
  const disponible = cuentaElegida && saldos.datos ? (saldos.datos[cuentaElegida.id] || 0) + (nueva ? 0 : Number(salida.monto || 0) * (salida.cuenta_id === cuentaElegida.id ? 1 : 0)) : null;
  const montoNum = Number(String(f.monto).replace(',', '.')) || 0;

  const guardar = async (e) => {
    e.preventDefault();
    const monto = Math.round(Number(String(f.monto).replace(',', '.')) * 100) / 100;
    if (!(monto > 0)) return avisar('Escribe una cantidad mayor que cero.');
    // Si el método no cambió, la salida se queda en su cuenta (los registros viejos están en Caja).
    const cuenta_id = !nueva && f.metodo_id === salida.metodo_id ? salida.cuenta_id : null;
    const fila = { ...f, monto, cuenta_id, concepto: f.concepto.trim(), ministerio_id: f.ministerio_id || null,
      pagado_a: f.pagado_a.trim() || null, referencia: f.referencia.trim() || null, notas: f.notas.trim() || null };
    const ok = await ejecutar(() => nueva ? sb.from('tesoreria_salidas').insert(fila) : sb.from('tesoreria_salidas').update(fila).eq('id', salida.id),
      nueva ? `Salida de ${dinero(monto)} registrada.` : 'Cambios guardados.');
    if (ok) guardado();
  };
  const borrar = async () => {
    if (!await confirmar(`¿Borrar la salida «${salida.concepto}» de ${dinero(salida.monto)}? Quedará anotado en el historial.`)) return;
    if (await ejecutar(() => sb.from('tesoreria_salidas').delete().eq('id', salida.id), 'Salida borrada.')) guardado();
  };

  return html`<${Modal} titulo=${nueva ? 'Registrar salida' : salida.concepto} cerrar=${cerrar}>
    <form class="formulario formulario--plano" onSubmit=${guardar}>
      <fieldset disabled=${soloVer} class="sin-borde">
      <${Campo} id="sal-concepto" etiqueta="¿Para qué es?">
        <input id="sal-concepto" required maxlength="200" placeholder="Ej.: Cuerdas para la guitarra" value=${f.concepto} onInput=${set('concepto')} /><//>
      <div class="fila-campos">
        <${Campo} id="sal-min" etiqueta="¿Qué ministerio lo gasta?" ancho="1 1 11rem">
          <select id="sal-min" value=${f.ministerio_id} onChange=${set('ministerio_id')}>
            <option value="">Gasto general de la iglesia</option>${d.ministerios.map((x) => html`<option value=${x.id}>${x.nombre}</option>`)}</select><//>
        <${Campo} id="sal-cat" etiqueta="Categoría" ancho="1 1 11rem">
          <select id="sal-cat" value=${f.categoria} onChange=${set('categoria')}>${Object.entries(CATEGORIAS).map(([v, x]) => html`<option value=${v}>${x}</option>`)}</select><//>
      </div>
      <div class="fila-campos">
        <${Campo} id="sal-monto" etiqueta="Cantidad (USD)" ancho="1 1 8rem">
          <input id="sal-monto" required inputmode="decimal" type="number" min="0.01" step="0.01" value=${f.monto} onInput=${set('monto')} /><//>
        <${Campo} id="sal-fecha" etiqueta="Fecha" ancho="1 1 9rem"><input id="sal-fecha" type="date" required value=${f.fecha} onInput=${set('fecha')} /><//>
        <${Campo} id="sal-metodo" etiqueta="¿De dónde sale el dinero?" ancho="1 1 12rem">
          <select id="sal-metodo" required value=${f.metodo_id} onChange=${set('metodo_id')}>
            ${metodos.map((x) => html`<option value=${x.id}>${etiqueta(x)}</option>`)}</select><//>
      </div>
      ${disponible !== null && html`<p class="ayuda">Hay ${dinero(disponible)} en ${cuentaElegida.nombre}.${montoNum > disponible
        ? html` <b class="cifras--alerta">Con esta salida quedaría en ${dinero(disponible - montoNum)}.</b>` : ''}</p>`}
      <div class="fila-campos">
        <${Campo} id="sal-a" etiqueta="Pagado a (opcional)"><input id="sal-a" maxlength="120" placeholder="Tienda o persona" value=${f.pagado_a} onInput=${set('pagado_a')} /><//>
        <${Campo} id="sal-ref" etiqueta="Recibo o referencia (opcional)"><input id="sal-ref" maxlength="120" value=${f.referencia} onInput=${set('referencia')} /><//>
      </div>
      <${Campo} id="sal-notas" etiqueta="Más información (opcional)"><textarea id="sal-notas" rows="2" maxlength="1000" value=${f.notas} onInput=${set('notas')}></textarea><//>
      </fieldset>
      <div class="acciones-form">
        ${!soloVer && html`<button class="boton boton--principal" type="submit">${nueva ? 'Registrar' : 'Guardar'}</button>`}
        <button class="boton boton--borde-oscuro" type="button" onClick=${cerrar}>${soloVer ? 'Cerrar' : 'Cancelar'}</button>
        ${!nueva && p.gestionaTesoreria && html`<button class="boton boton--peligro" type="button" onClick=${borrar}>Borrar</button>`}
      </div>
    </form>
    ${!nueva && html`<${Cambios} d=${d} filaId=${salida.id} />`}
  <//>`;
}
