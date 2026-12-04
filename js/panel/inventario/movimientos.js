// Movimientos: entradas, salidas y ajustes por conteo, con motivo y comprobante. Todo queda en el historial.
import { html, useState, ejecutar, useConsulta, datosDe, Cargando, ErrorCarga, Modal, Campo, avisar, fmt } from '../ui.js';
import { sb } from '../../conexion.js';
import { nombreDe } from '../datos.js';
import { NombrePersona } from '../retrato.js';
import { MOVIMIENTOS, nombreMinisterio } from './comun.js';
import { descargarCSV } from '../tesoreria/comun.js';

const TIPOS = {
  entrada: { texto: 'Entrada', ayuda: 'Llegó más (compra, donación, devolución).', etiqueta: '¿Cuántas entran?' },
  salida: { texto: 'Salida', ayuda: 'Sale del inventario (préstamo, se gastó, se regaló).', etiqueta: '¿Cuántas salen?' },
  ajuste: { texto: 'Ajuste por conteo', ayuda: 'Contaste y hay otra cantidad: escribe la que hay de verdad.', etiqueta: '¿Cuántas hay de verdad?' },
};

export function FormMovimiento({ item, cerrar, guardado }) {
  const [f, setF] = useState({ tipo: 'salida', cuanto: '', motivo: '', documento: '' });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const n = parseInt(f.cuanto, 10);
  const queda = Number.isFinite(n) ? (f.tipo === 'entrada' ? item.cantidad + n : f.tipo === 'salida' ? item.cantidad - n : n) : null;
  const guardar = async (e) => {
    e.preventDefault();
    if (!Number.isFinite(n) || n < 0 || (n === 0 && f.tipo !== 'ajuste')) return avisar('Escribe una cantidad válida.');
    if (queda < 0) return avisar(`Solo hay ${item.cantidad}; no pueden salir ${n}.`);
    if (f.tipo !== 'entrada' && !f.motivo.trim()) return avisar('Escribe el motivo, para que se sepa qué pasó.');
    const ok = await ejecutar(() => sb.rpc('mover_inventario', { articulo: item.id, tipo: f.tipo, cuanto: n,
      motivo: f.motivo.trim() || null, documento: f.documento.trim() || null }), 'Movimiento registrado.');
    if (ok) guardado();
  };
  return html`<${Modal} titulo=${`Mover · ${item.nombre}`} cerrar=${cerrar}>
    <form class="formulario formulario--plano" onSubmit=${guardar}>
      <p class="ayuda">Hay <b>${item.cantidad} ${item.unidad.toLowerCase()}</b> (${item.codigo}).</p>
      <div class="opciones-fila" role="radiogroup" aria-label="Tipo de movimiento">
        ${Object.entries(TIPOS).map(([v, t]) => html`<label class="casillas"><input type="radio" name="mov-tipo" value=${v} checked=${f.tipo === v} onChange=${set('tipo')} /> ${t.texto}</label>`)}
      </div>
      <p class="ayuda">${TIPOS[f.tipo].ayuda}</p>
      <div class="fila-campos">
        <${Campo} id="mov-cuanto" etiqueta=${TIPOS[f.tipo].etiqueta} ancho="1 1 8rem">
          <input id="mov-cuanto" type="number" min="0" step="1" required value=${f.cuanto} onInput=${set('cuanto')} /><//>
        <${Campo} id="mov-doc" etiqueta="Comprobante (opcional)" ancho="2 1 12rem">
          <input id="mov-doc" maxlength="120" placeholder="Recibo, factura o nota" value=${f.documento} onInput=${set('documento')} /><//>
      </div>
      <${Campo} id="mov-motivo" etiqueta=${f.tipo === 'entrada' ? 'Motivo (opcional)' : 'Motivo'}>
        <input id="mov-motivo" maxlength="500" placeholder=${f.tipo === 'salida' ? 'Ej.: Prestado a Jóvenes para el campamento' : 'Ej.: Conteo de fin de mes'}
          value=${f.motivo} onInput=${set('motivo')} /><//>
      ${queda !== null && queda >= 0 && html`<p class="ayuda">Después quedarán <b>${queda}</b>.</p>`}
      <div class="acciones-form">
        <button class="boton boton--principal" type="submit">Registrar movimiento</button>
        <button class="boton boton--borde-oscuro" type="button" onClick=${cerrar}>Cancelar</button>
      </div>
    </form>
  <//>`;
}

const describir = (mv) => {
  const base = MOVIMIENTOS[mv.accion] || mv.accion;
  if (mv.accion === 'alta') return `${base} con ${mv.despues}`;
  if (mv.accion === 'baja') return `${base} (tenía ${mv.antes})`;
  if (mv.antes !== mv.despues && mv.despues !== null) return `${base}: ${mv.antes} → ${mv.despues}`;
  return base;
};
const detalle = (d, mv) => [fmt.fechaHora.format(new Date(mv.fecha)), mv.persona_id && html`<${NombrePersona} d=${d} id=${mv.persona_id} />`, mv.motivo,
  mv.documento && `Comprobante: ${mv.documento}`].filter(Boolean).flatMap((v, i) => i ? [' · ', v] : [v]);

export function HistorialArticulo({ d, item, cerrar }) {
  const c = useConsulta(async () => datosDe(await sb.from('movimientos_inventario').select('*').eq('item_id', item.id)
    .order('fecha', { ascending: false }).limit(100)), [item.id]);
  return html`<${Modal} titulo=${`Historial · ${item.nombre}`} cerrar=${cerrar}>
    ${c.error && html`<${ErrorCarga} error=${c.error} reintentar=${c.recargar} />`}
    ${!c.datos && !c.error ? html`<${Cargando} />` : c.datos?.length === 0 ? html`<p class="vacio">Sin movimientos.</p>` : html`<ul class="filas">
      ${(c.datos || []).map((mv) => html`<li class="fila" key=${mv.id}><span class="fila__datos"><span class="fila__nombre">${describir(mv)}</span>
        <span class="fila__detalle">${detalle(d, mv)}</span></span></li>`)}
    </ul>`}
  <//>`;
}

// Todos los movimientos que la persona puede ver (los de su ministerio, o todos si ve toda la iglesia).
export function Movimientos({ d, items, ministerio }) {
  const [tipo, setTipo] = useState('');
  const c = useConsulta(async () => {
    let q = sb.from('movimientos_inventario').select('*').order('fecha', { ascending: false }).limit(300);
    if (ministerio) q = q.eq('ministerio_id', ministerio);
    return datosDe(await q);
  }, [ministerio]);
  if (c.error) return html`<${ErrorCarga} error=${c.error} reintentar=${c.recargar} />`;
  if (!c.datos) return html`<${Cargando} />`;
  const nombre = (mv) => items.find((i) => i.id === mv.item_id)?.nombre || mv.codigo || 'Artículo dado de baja';
  const filas = c.datos.filter((mv) => !tipo || mv.accion === tipo);
  const exportar = () => descargarCSV(`movimientos-inventario-${new Date().toISOString().slice(0, 10)}.csv`,
    ['Fecha', 'Código', 'Artículo', 'Ministerio', 'Movimiento', 'Antes', 'Después', 'Persona', 'Motivo', 'Comprobante'],
    filas.map((mv) => [new Date(mv.fecha).toLocaleString('es'), mv.codigo, nombre(mv), nombreMinisterio(d, mv.ministerio_id), MOVIMIENTOS[mv.accion] || mv.accion,
      mv.antes, mv.despues, mv.persona_id ? nombreDe(d, mv.persona_id) : '', mv.motivo, mv.documento]));
  return html`<div class="bloque">
    <h2>Movimientos <span class="contador">${filas.length}</span></h2>
    <div class="barra-herramientas">
      <select aria-label="Tipo de movimiento" value=${tipo} onChange=${(e) => setTipo(e.target.value)}>
        <option value="">Todos los movimientos</option>${Object.entries(MOVIMIENTOS).map(([v, x]) => html`<option value=${v}>${x}</option>`)}</select>
      <button class="boton boton--borde-oscuro mini" onClick=${exportar} disabled=${!filas.length}>Exportar a Excel</button>
    </div>
    ${filas.length === 0 ? html`<p class="vacio">No hay movimientos.</p>` : html`<ul class="filas">
      ${filas.map((mv) => html`<li class="fila" key=${mv.id}><span class="fila__datos">
        <span class="fila__nombre"><code>${mv.codigo}</code> ${nombre(mv)} — ${describir(mv)}</span>
        <span class="fila__detalle">${detalle(d, mv)}</span></span></li>`)}
    </ul>`}
    ${c.datos.length === 300 && html`<p class="ayuda">Se muestran los 300 más recientes.</p>`}
  </div>`;
}
