// Caja: cuánto dinero hay en cada cuenta, el mes en curso, cuadres y depósitos.
import { html, useState, ejecutar, useConsulta, datosDe, Cargando, ErrorCarga, confirmar } from '../ui.js';
import { sb } from '../../conexion.js';
import { nombreDe } from '../datos.js';
import { dinero, suma, fecha, mesActual, nombreMes, rangoMes, useCatalogos, nombrePor, leerSaldos } from './comun.js';
import { FormEntrada } from './entradas.js';
import { FormSalida } from './salidas.js';
import { FormCuadre, FormTraslado, Diferencia } from './cuadre.js';

export function Caja({ d, p }) {
  const cat = useCatalogos();
  const c = useConsulta(async () => {
    const [desde, hasta] = rangoMes(mesActual());
    const [saldos, entradas, salidas, cuadres, traslados] = await Promise.all([
      leerSaldos(),
      sb.from('tesoreria_entradas').select('monto').gte('fecha', desde).lte('fecha', hasta),
      sb.from('tesoreria_salidas').select('monto').gte('fecha', desde).lte('fecha', hasta),
      sb.from('tesoreria_cuadres').select('*').order('fecha', { ascending: false }).order('creado_en', { ascending: false }).limit(12),
      sb.from('tesoreria_traslados').select('*').order('fecha', { ascending: false }).limit(8),
    ]);
    return { saldos, entradas: datosDe(entradas), salidas: datosDe(salidas), cuadres: datosDe(cuadres), traslados: datosDe(traslados) };
  }, []);
  const [abierto, setAbierto] = useState(null);   // { que: 'entrada' | 'salida' | 'cuadre' | 'traslado', cuenta? }

  if (c.error || cat.error) return html`<${ErrorCarga} error=${c.error || cat.error} reintentar=${() => { c.recargar(); cat.recargar(); }} />`;
  if (!c.datos || !cat.datos) return html`<${Cargando} />`;
  const { saldos, entradas, salidas, cuadres, traslados } = c.datos;
  const cuentas = cat.datos.cuentas.filter((x) => x.activo);
  const total = cuentas.reduce((s, x) => s + (saldos[x.id] || 0), 0);
  const entro = suma(entradas), salio = suma(salidas);
  const ultimoCuadre = (id) => cuadres.find((q) => q.cuenta_id === id);
  const listo = async () => { setAbierto(null); await c.recargar(); };
  const borrar = async (tabla, texto, id) => {
    if (!await confirmar(`¿Borrar ${texto}? Quedará anotado en el historial.`)) return;
    await ejecutar(() => sb.from(tabla).delete().eq('id', id), 'Borrado.', c.recargar);
  };

  return html`<div class="rejilla rejilla--dos">
    <section class="bloque">
      <h2>Dinero de la iglesia</h2>
      <dl class="cifras cifras--grandes">
        ${cuentas.map((x) => {
          const q = ultimoCuadre(x.id);
          return html`<div key=${x.id}><dt>${x.nombre}</dt><dd class=${(saldos[x.id] || 0) < 0 ? 'cifras--alerta' : ''}>${dinero(saldos[x.id])}</dd>
            <span class="ayuda">${q ? html`Último cuadre ${fecha(q.fecha)}: <${Diferencia} valor=${q.diferencia} />` : 'Sin cuadres todavía'}</span></div>`;
        })}
        <div><dt>Total</dt><dd>${dinero(total)}</dd></div>
      </dl>
      ${p.editaTesoreria && html`<div class="fila-botones">
        <button class="boton boton--principal mini" onClick=${() => setAbierto({ que: 'entrada' })}>Registrar entrada</button>
        <button class="boton boton--principal mini" onClick=${() => setAbierto({ que: 'salida' })}>Registrar salida</button>
        <button class="boton boton--borde-oscuro mini" onClick=${() => setAbierto({ que: 'cuadre' })}>Contar el dinero (cuadre)</button>
        <button class="boton boton--borde-oscuro mini" onClick=${() => setAbierto({ que: 'traslado' })}>Depositar o pasar dinero</button>
      </div>`}
      <h3>${nombreMes(mesActual())}</h3>
      <dl class="cifras">
        <div><dt>Entró</dt><dd>${dinero(entro)}</dd></div>
        <div><dt>Salió</dt><dd>${dinero(salio)}</dd></div>
        <div><dt>Diferencia</dt><dd class=${entro - salio < 0 ? 'cifras--alerta' : ''}>${dinero(entro - salio)}</dd></div>
      </dl>
    </section>

    <section class="bloque">
      <h2>Cuadres de caja</h2>
      <p class="ayuda">Cuenta el dinero que hay de verdad y compáralo con lo que el sistema calcula: saldo inicial + entradas − salidas ± depósitos.</p>
      ${cuadres.length === 0 ? html`<p class="vacio">Todavía no se ha contado el dinero. Hazlo después de cada culto o cuando recibas el estado del banco.</p>`
      : html`<div class="tabla-envoltura"><table class="tabla">
        <thead><tr><th>Fecha</th><th>Cuenta</th><th class="num">Debería</th><th class="num">Había</th><th>Resultado</th>${p.gestionaTesoreria && html`<th><span class="solo-lectores">Acciones</span></th>`}</tr></thead>
        <tbody>${cuadres.map((q) => html`<tr key=${q.id} title=${[q.notas, q.creado_por ? `Contó: ${nombreDe(d, q.creado_por)}` : ''].filter(Boolean).join(' · ')}>
          <td>${fecha(q.fecha)}</td><td>${nombrePor(cat.datos.cuentas, q.cuenta_id)}</td>
          <td class="num">${dinero(q.esperado)}</td><td class="num">${dinero(q.contado)}</td><td><${Diferencia} valor=${q.diferencia} /></td>
          ${p.gestionaTesoreria && html`<td><button class="quitar-x" aria-label="Borrar cuadre" onClick=${() => borrar('tesoreria_cuadres', 'este cuadre', q.id)}>×</button></td>`}
        </tr>`)}</tbody>
      </table></div>`}

      <h3>Depósitos y traslados</h3>
      ${traslados.length === 0 ? html`<p class="vacio">Sin depósitos registrados.</p>`
      : html`<ul class="filas">${traslados.map((t) => html`<li class="fila" key=${t.id}>
          <span class="fila__datos"><span class="fila__nombre">${dinero(t.monto)}: ${nombrePor(cat.datos.cuentas, t.de_cuenta)} → ${nombrePor(cat.datos.cuentas, t.a_cuenta)}</span>
            <span class="fila__detalle">${fecha(t.fecha)}${t.notas ? ` · ${t.notas}` : ''}</span></span>
          ${p.gestionaTesoreria && html`<button class="quitar-x" aria-label="Borrar depósito" onClick=${() => borrar('tesoreria_traslados', `el depósito de ${dinero(t.monto)}`, t.id)}>×</button>`}
        </li>`)}</ul>`}
    </section>

    ${abierto?.que === 'entrada' && html`<${FormEntrada} d=${d} p=${p} cat=${cat} entrada=${{}} cerrar=${() => setAbierto(null)}
      guardado=${async (otra) => { if (!otra) setAbierto(null); await c.recargar(); }} />`}
    ${abierto?.que === 'salida' && html`<${FormSalida} d=${d} p=${p} cat=${cat} salida=${{}} cerrar=${() => setAbierto(null)} guardado=${listo} />`}
    ${abierto?.que === 'cuadre' && html`<${FormCuadre} cat=${cat} cerrar=${() => setAbierto(null)} guardado=${listo} />`}
    ${abierto?.que === 'traslado' && html`<${FormTraslado} cat=${cat} cerrar=${() => setAbierto(null)} guardado=${listo} />`}
  </div>`;
}
