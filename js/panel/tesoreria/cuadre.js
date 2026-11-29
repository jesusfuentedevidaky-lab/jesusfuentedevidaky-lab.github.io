// Formularios de caja: contar el dinero (cuadre) y pasar dinero entre cuentas (depósitos).
import { html, useState, useEffect, ejecutar, Modal, Campo, avisar } from '../ui.js';
import { sb } from '../../conexion.js';
import { dinero, hoy, leerSaldos } from './comun.js';

const BILLETES = [100, 50, 20, 10, 5, 2, 1];

// Muestra si lo contado cuadra con lo esperado.
export function Diferencia({ valor }) {
  const v = Math.round(Number(valor) * 100) / 100;
  if (v === 0) return html`<span class="chip">Cuadra</span>`;
  return v > 0 ? html`<span class="chip chip--pendiente">Sobran ${dinero(v)}</span>`
    : html`<span class="chip chip--peligro">Faltan ${dinero(-v)}</span>`;
}

export function FormCuadre({ cat, cuentaInicial, cerrar, guardado }) {
  const cuentas = cat.datos.cuentas.filter((x) => x.activo);
  const [f, setF] = useState({ cuenta_id: cuentaInicial || cuentas[0]?.id || '', fecha: hoy(), contado: '', notas: '' });
  const [esperado, setEsperado] = useState(null);
  const [conteo, setConteo] = useState(null);   // { 100: n, 50: n, …, monedas: $ }
  const cuenta = cuentas.find((x) => x.id === f.cuenta_id);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  useEffect(() => {
    let vivo = true;
    setEsperado(null);
    leerSaldos(f.fecha).then((s) => vivo && setEsperado(s[f.cuenta_id] ?? 0)).catch(() => vivo && setEsperado(undefined));
    return () => { vivo = false; };
  }, [f.cuenta_id, f.fecha]);

  const totalConteo = conteo ? BILLETES.reduce((s, b) => s + b * (Number(conteo[b]) || 0), 0) + (Number(conteo.monedas) || 0) : 0;
  const contado = conteo ? totalConteo : Number(String(f.contado).replace(',', '.'));
  const hayContado = conteo ? true : f.contado !== '' && Number.isFinite(contado);
  const diferencia = esperado != null && hayContado ? contado - esperado : null;

  const guardar = async (e) => {
    e.preventDefault();
    if (!hayContado || contado < 0) return avisar('Escribe cuánto dinero hay.');
    const detalle = conteo ? `Conteo: ${BILLETES.filter((b) => Number(conteo[b])).map((b) => `${conteo[b]}×$${b}`).join(', ')}${Number(conteo.monedas) ? `, monedas ${dinero(conteo.monedas)}` : ''}` : '';
    const notas = [f.notas.trim(), detalle].filter(Boolean).join(' · ') || null;
    const ok = await ejecutar(() => sb.from('tesoreria_cuadres').insert({ cuenta_id: f.cuenta_id, fecha: f.fecha, contado: Math.round(contado * 100) / 100, notas }),
      'Cuadre guardado.');
    if (ok) guardado();
  };

  return html`<${Modal} titulo="Contar el dinero (cuadre)" cerrar=${cerrar}>
    <form class="formulario formulario--plano" onSubmit=${guardar}>
      <div class="fila-campos">
        <${Campo} id="cua-cuenta" etiqueta="Cuenta" ancho="1 1 10rem">
          <select id="cua-cuenta" value=${f.cuenta_id} onChange=${set('cuenta_id')}>${cuentas.map((x) => html`<option value=${x.id}>${x.nombre}</option>`)}</select><//>
        <${Campo} id="cua-fecha" etiqueta="Fecha" ancho="1 1 9rem"><input id="cua-fecha" type="date" required max=${hoy()} value=${f.fecha} onInput=${set('fecha')} /><//>
      </div>
      <dl class="cifras">
        <div><dt>Debería haber</dt><dd>${esperado === null ? '…' : esperado === undefined ? '—' : dinero(esperado)}</dd></div>
        <div><dt>Hay</dt><dd>${hayContado ? dinero(contado) : '—'}</dd></div>
        <div><dt>Resultado</dt><dd>${diferencia == null ? '—' : html`<${Diferencia} valor=${diferencia} />`}</dd></div>
      </dl>
      ${conteo ? html`<div class="tarjeta-form conteo-billetes">
          ${BILLETES.map((b) => html`<${Campo} id=${`bil-${b}`} etiqueta=${`Billetes de $${b}`} ancho="1 1 7rem">
            <input id=${`bil-${b}`} type="number" min="0" step="1" inputmode="numeric" value=${conteo[b] || ''} onInput=${(e) => setConteo({ ...conteo, [b]: e.target.value })} /><//>`)}
          <${Campo} id="bil-monedas" etiqueta="Monedas ($)" ancho="1 1 7rem">
            <input id="bil-monedas" type="number" min="0" step="0.01" inputmode="decimal" value=${conteo.monedas || ''} onInput=${(e) => setConteo({ ...conteo, monedas: e.target.value })} /><//>
          <button class="boton boton--borde-oscuro mini" type="button" onClick=${() => setConteo(null)}>Escribir el total en su lugar</button>
        </div>`
      : html`<div class="fila-campos">
          <${Campo} id="cua-contado" etiqueta="¿Cuánto dinero hay de verdad? (USD)" ancho="1 1 12rem">
            <input id="cua-contado" type="number" min="0" step="0.01" inputmode="decimal" value=${f.contado} onInput=${set('contado')} /><//>
          ${cuenta?.tipo === 'efectivo' && html`<button class="boton boton--borde-oscuro mini alinear-abajo" type="button" onClick=${() => setConteo({})}>Contar billetes</button>`}
        </div>`}
      <${Campo} id="cua-notas" etiqueta="Notas (opcional)" ayuda="Si no cuadra, anota la posible razón.">
        <textarea id="cua-notas" rows="2" maxlength="300" value=${f.notas} onInput=${set('notas')}></textarea><//>
      <div class="acciones-form">
        <button class="boton boton--principal" type="submit">Guardar cuadre</button>
        <button class="boton boton--borde-oscuro" type="button" onClick=${cerrar}>Cancelar</button>
      </div>
    </form>
  <//>`;
}

export function FormTraslado({ cat, cerrar, guardado }) {
  const cuentas = cat.datos.cuentas.filter((x) => x.activo);
  const caja = cuentas.find((x) => x.tipo === 'efectivo') || cuentas[0];
  const banco = cuentas.find((x) => x.id !== caja?.id);
  const [f, setF] = useState({ de_cuenta: caja?.id || '', a_cuenta: banco?.id || '', monto: '', fecha: hoy(), notas: '' });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const guardar = async (e) => {
    e.preventDefault();
    const monto = Math.round(Number(String(f.monto).replace(',', '.')) * 100) / 100;
    if (!(monto > 0)) return avisar('Escribe una cantidad mayor que cero.');
    if (f.de_cuenta === f.a_cuenta) return avisar('Elige dos cuentas distintas.');
    const ok = await ejecutar(() => sb.from('tesoreria_traslados').insert({ ...f, monto, notas: f.notas.trim() || null }), `Se pasaron ${dinero(monto)}.`);
    if (ok) guardado();
  };
  const opciones = cuentas.map((x) => html`<option value=${x.id}>${x.nombre}</option>`);
  return html`<${Modal} titulo="Depositar o pasar dinero entre cuentas" cerrar=${cerrar}>
    <form class="formulario formulario--plano" onSubmit=${guardar}>
      <p class="ayuda">Úsalo cuando lleves el efectivo de la caja al banco, o al revés. No cuenta como gasto ni como ofrenda.</p>
      <div class="fila-campos">
        <${Campo} id="tra-de" etiqueta="Sale de" ancho="1 1 10rem"><select id="tra-de" value=${f.de_cuenta} onChange=${set('de_cuenta')}>${opciones}</select><//>
        <${Campo} id="tra-a" etiqueta="Entra a" ancho="1 1 10rem"><select id="tra-a" value=${f.a_cuenta} onChange=${set('a_cuenta')}>${opciones}</select><//>
      </div>
      <div class="fila-campos">
        <${Campo} id="tra-monto" etiqueta="Cantidad (USD)" ancho="1 1 8rem">
          <input id="tra-monto" required type="number" min="0.01" step="0.01" inputmode="decimal" value=${f.monto} onInput=${set('monto')} /><//>
        <${Campo} id="tra-fecha" etiqueta="Fecha" ancho="1 1 9rem"><input id="tra-fecha" type="date" required value=${f.fecha} onInput=${set('fecha')} /><//>
      </div>
      <${Campo} id="tra-notas" etiqueta="Notas (opcional)"><input id="tra-notas" maxlength="300" placeholder="Ej.: Depósito del domingo" value=${f.notas} onInput=${set('notas')} /><//>
      <div class="acciones-form">
        <button class="boton boton--principal" type="submit">Guardar</button>
        <button class="boton boton--borde-oscuro" type="button" onClick=${cerrar}>Cancelar</button>
      </div>
    </form>
  <//>`;
}
