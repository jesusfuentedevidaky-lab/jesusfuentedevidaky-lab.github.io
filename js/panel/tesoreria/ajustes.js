// Ajustes de Tesorería: cuentas (dónde está el dinero y con cuánto empezó) y métodos de pago.
import { html, useState, ejecutar, Cargando, ErrorCarga, Modal, Campo, avisar } from '../ui.js';
import { sb } from '../../conexion.js';
import { dinero, fecha, hoy, useCatalogos, nombrePor } from './comun.js';

const TIPOS_CUENTA = { efectivo: 'Efectivo (caja)', banco: 'Banco', otro: 'Otra' };

export function Ajustes({ p }) {
  const cat = useCatalogos();
  const [cuenta, setCuenta] = useState(null);
  const [metodo, setMetodo] = useState(null);
  if (cat.error) return html`<${ErrorCarga} error=${cat.error} reintentar=${cat.recargar} />`;
  if (!cat.datos) return html`<${Cargando} />`;
  const listo = async () => { setCuenta(null); setMetodo(null); await cat.recargar(); };

  return html`<div class="rejilla rejilla--dos">
    <section class="bloque">
      <h2>Cuentas</h2>
      <p class="ayuda">Dónde está el dinero. El <b>saldo inicial</b> es lo que había el día que empezaron a usar el sistema; los movimientos anteriores a esa fecha
        se guardan para los informes pero no cambian el saldo de hoy.</p>
      <ul class="filas">${cat.datos.cuentas.map((x) => html`<li class="fila" key=${x.id}>
        <span class="fila__datos"><span class="fila__nombre">${x.nombre}${!x.activo && html` <span class="chip chip--pendiente">Inactiva</span>`}</span>
          <span class="fila__detalle">${TIPOS_CUENTA[x.tipo]} · empezó con ${dinero(x.saldo_inicial)} el ${fecha(x.fecha_inicial)}</span></span>
        ${p.gestionaTesoreria && html`<button class="boton boton--borde-oscuro mini" onClick=${() => setCuenta(x)}>Editar</button>`}
      </li>`)}</ul>
      ${p.gestionaTesoreria && html`<button class="boton boton--borde-oscuro mini" onClick=${() => setCuenta({})}>Agregar cuenta</button>`}
    </section>
    <section class="bloque">
      <h2>Métodos de pago</h2>
      <p class="ayuda">Cada método deposita en una cuenta: por ejemplo, el efectivo va a la caja y Zelle al banco.</p>
      <ul class="filas">${cat.datos.metodos.map((x) => html`<li class="fila" key=${x.id}>
        <span class="fila__datos"><span class="fila__nombre">${x.nombre}${!x.activo && html` <span class="chip chip--pendiente">Inactivo</span>`}</span>
          <span class="fila__detalle">Va a: ${nombrePor(cat.datos.cuentas, x.cuenta_id)}</span></span>
        ${p.editaTesoreria && html`<button class="boton boton--borde-oscuro mini" onClick=${() => setMetodo(x)}>Editar</button>`}
      </li>`)}</ul>
      ${p.editaTesoreria && html`<button class="boton boton--borde-oscuro mini" onClick=${() => setMetodo({})}>Agregar método de pago</button>`}
    </section>
    <section class="bloque">
      <h2>Aviso de diezmo</h2>
      <p class="ayuda">Al registrar un diezmo a nombre de una persona por <b>menos de ${dinero(cat.datos.ajustes.diezmo_aviso)}</b>, se pregunta si de verdad
        es diezmo y no ofrenda. Pon 0 para no preguntar nunca.</p>
      ${p.gestionaTesoreria && html`<${FormAviso} actual=${cat.datos.ajustes.diezmo_aviso} guardado=${listo} />`}
    </section>
    ${cuenta && html`<${FormCuenta} cuenta=${cuenta} cerrar=${() => setCuenta(null)} guardado=${listo} />`}
    ${metodo && html`<${FormMetodo} cat=${cat} metodo=${metodo} cerrar=${() => setMetodo(null)} guardado=${listo} />`}
  </div>`;
}

function FormCuenta({ cuenta, cerrar, guardado }) {
  const nueva = !cuenta.id;
  const [f, setF] = useState({ nombre: cuenta.nombre || '', tipo: cuenta.tipo || 'banco', saldo_inicial: cuenta.saldo_inicial ?? 0,
    fecha_inicial: cuenta.fecha_inicial || hoy(), activo: cuenta.activo ?? true });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const guardar = async (e) => {
    e.preventDefault();
    const saldo = Number(String(f.saldo_inicial).replace(',', '.'));
    if (!Number.isFinite(saldo)) return avisar('Escribe un saldo inicial válido.');
    const fila = { ...f, nombre: f.nombre.trim(), saldo_inicial: Math.round(saldo * 100) / 100 };
    const ok = await ejecutar(() => nueva ? sb.from('tesoreria_cuentas').insert(fila) : sb.from('tesoreria_cuentas').update(fila).eq('id', cuenta.id), 'Cuenta guardada.');
    if (ok) guardado();
  };
  return html`<${Modal} titulo=${nueva ? 'Agregar cuenta' : cuenta.nombre} cerrar=${cerrar}>
    <form class="formulario formulario--plano" onSubmit=${guardar}>
      <div class="fila-campos">
        <${Campo} id="cta-nombre" etiqueta="Nombre" ancho="2 1 12rem"><input id="cta-nombre" required maxlength="60" placeholder="Ej.: Banco (cuenta de ahorros)" value=${f.nombre} onInput=${set('nombre')} /><//>
        <${Campo} id="cta-tipo" etiqueta="Tipo" ancho="1 1 9rem">
          <select id="cta-tipo" value=${f.tipo} onChange=${set('tipo')}>${Object.entries(TIPOS_CUENTA).map(([v, x]) => html`<option value=${v}>${x}</option>`)}</select><//>
      </div>
      <div class="fila-campos">
        <${Campo} id="cta-saldo" etiqueta="Saldo inicial (USD)" ancho="1 1 9rem">
          <input id="cta-saldo" type="number" step="0.01" inputmode="decimal" value=${f.saldo_inicial} onInput=${set('saldo_inicial')} /><//>
        <${Campo} id="cta-fecha" etiqueta="Desde el día" ancho="1 1 9rem"><input id="cta-fecha" type="date" required value=${f.fecha_inicial} onInput=${set('fecha_inicial')} /><//>
      </div>
      <label class="casillas"><input type="checkbox" checked=${f.activo} onChange=${set('activo')} /> Cuenta en uso</label>
      <div class="acciones-form">
        <button class="boton boton--principal" type="submit">Guardar</button>
        <button class="boton boton--borde-oscuro" type="button" onClick=${cerrar}>Cancelar</button>
      </div>
    </form>
  <//>`;
}

function FormMetodo({ cat, metodo, cerrar, guardado }) {
  const nuevo = !metodo.id;
  const [f, setF] = useState({ nombre: metodo.nombre || '', cuenta_id: metodo.cuenta_id || cat.datos.cuentas[0]?.id || '', activo: metodo.activo ?? true });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const guardar = async (e) => {
    e.preventDefault();
    const fila = { ...f, nombre: f.nombre.trim() };
    const ok = await ejecutar(() => nuevo ? sb.from('tesoreria_metodos').insert(fila) : sb.from('tesoreria_metodos').update(fila).eq('id', metodo.id), 'Método guardado.');
    if (ok) guardado();
  };
  return html`<${Modal} titulo=${nuevo ? 'Agregar método de pago' : metodo.nombre} cerrar=${cerrar}>
    <form class="formulario formulario--plano" onSubmit=${guardar}>
      <div class="fila-campos">
        <${Campo} id="met-nombre" etiqueta="Nombre" ancho="1 1 10rem"><input id="met-nombre" required maxlength="40" placeholder="Ej.: Cash App" value=${f.nombre} onInput=${set('nombre')} /><//>
        <${Campo} id="met-cuenta" etiqueta="El dinero va a" ancho="1 1 10rem">
          <select id="met-cuenta" value=${f.cuenta_id} onChange=${set('cuenta_id')}>${cat.datos.cuentas.map((x) => html`<option value=${x.id}>${x.nombre}</option>`)}</select><//>
      </div>
      ${!nuevo && html`<p class="ayuda">Cambiar la cuenta solo afecta a lo que se registre de aquí en adelante.</p>`}
      <label class="casillas"><input type="checkbox" checked=${f.activo} onChange=${set('activo')} /> Se sigue usando</label>
      <div class="acciones-form">
        <button class="boton boton--principal" type="submit">Guardar</button>
        <button class="boton boton--borde-oscuro" type="button" onClick=${cerrar}>Cancelar</button>
      </div>
    </form>
  <//>`;
}

function FormAviso({ actual, guardado }) {
  const [valor, setValor] = useState(actual);
  const guardar = async (e) => {
    e.preventDefault();
    const n = Math.round(Number(String(valor).replace(',', '.')) * 100) / 100;
    if (!Number.isFinite(n) || n < 0) return avisar('Escribe una cantidad de 0 o más.');
    const ok = await ejecutar(() => sb.from('tesoreria_ajustes').update({ diezmo_aviso: n, editado_en: new Date().toISOString() }).eq('id', 1), 'Aviso de diezmo guardado.');
    if (ok) guardado();
  };
  return html`<form class="formulario formulario--plano" onSubmit=${guardar}>
    <div class="fila-campos">
      <${Campo} id="aviso-diezmo" etiqueta="Preguntar si el diezmo es menor de (USD)" ancho="1 1 12rem">
        <input id="aviso-diezmo" type="number" min="0" step="1" inputmode="decimal" value=${valor} onInput=${(e) => setValor(e.target.value)} /><//>
    </div>
    <div class="acciones-form"><button class="boton boton--borde-oscuro mini" type="submit">Guardar</button></div>
  </form>`;
}
