// Historial de Tesorería: cada alta, cambio y borrado, con quién lo hizo y cuándo.
// La base de datos lo anota sola; nadie puede editarlo ni borrarlo desde el panel.
import { html, useState, useConsulta, datosDe, Cargando, ErrorCarga, fmt } from '../ui.js';
import { sb } from '../../conexion.js';
import { PersonaFila, NombrePersona } from '../retrato.js';
import { TIPOS, CATEGORIAS, dinero, fecha } from './comun.js';

const TABLAS = {
  tesoreria_entradas: 'Entrada', tesoreria_salidas: 'Salida', tesoreria_traslados: 'Depósito',
  tesoreria_cuadres: 'Cuadre', tesoreria_cuentas: 'Cuenta', tesoreria_metodos: 'Método de pago',
};
const ACCIONES = { alta: 'registró', edicion: 'cambió', borrado: 'borró' };
const CAMPOS = {
  fecha: 'fecha', monto: 'cantidad', tipo: 'tipo', persona_id: 'persona', donante: 'nombre', metodo_id: 'método', cuenta_id: 'cuenta',
  concepto: 'concepto', categoria: 'categoría', ministerio_id: 'ministerio', pagado_a: 'pagado a', referencia: 'referencia', notas: 'notas',
  nombre: 'nombre', saldo_inicial: 'saldo inicial', fecha_inicial: 'fecha inicial', activo: 'activo', contado: 'contado',
};
const IGNORAR = new Set(['editado_en', 'creado_en', 'creado_por', 'id', 'esperado', 'diferencia', 'orden']);

// Una línea que describe el registro afectado.
function resumen(d, h) {
  const x = h.despues || h.antes || {};
  const quien = x.persona_id ? html`<${NombrePersona} d=${d} id=${x.persona_id} />` : x.donante;
  switch (h.tabla) {
    case 'tesoreria_entradas': return html`${TIPOS[x.tipo] || ''} de ${dinero(x.monto)}${quien ? html` · ${quien}` : ''} · ${fecha(x.fecha)}`;
    case 'tesoreria_salidas': return `${x.concepto} · ${dinero(x.monto)} · ${CATEGORIAS[x.categoria] || ''} · ${fecha(x.fecha)}`;
    case 'tesoreria_traslados': return `${dinero(x.monto)} · ${fecha(x.fecha)}`;
    case 'tesoreria_cuadres': return `Contado ${dinero(x.contado)}, debía haber ${dinero(x.esperado)} · ${fecha(x.fecha)}`;
    default: return x.nombre || '';
  }
}

// Qué campos cambiaron en una edición.
function cambiosDe(h) {
  if (h.accion !== 'edicion' || !h.antes || !h.despues) return [];
  return Object.keys(h.despues).filter((k) => !IGNORAR.has(k) && JSON.stringify(h.antes[k]) !== JSON.stringify(h.despues[k]))
    .map((k) => {
      const v = (x) => x == null || x === '' ? '—' : ['monto', 'saldo_inicial', 'contado'].includes(k) ? dinero(x)
        : k === 'tipo' ? TIPOS[x] : k === 'categoria' ? CATEGORIAS[x] : k.endsWith('_id') ? 'otro' : String(x);
      return `${CAMPOS[k] || k}: ${v(h.antes[k])} → ${v(h.despues[k])}`;
    });
}

function Linea({ d, h, conTabla = true }) {
  const cambios = cambiosDe(h);
  return html`<li class="fila">
    <span class="fila__datos">
      <span class="fila__nombre">${h.persona_id ? html`<${PersonaFila} d=${d} id=${h.persona_id} />` : 'Sistema'} ${ACCIONES[h.accion]}${conTabla ? ` · ${TABLAS[h.tabla] || h.tabla}` : ''}</span>
      <span class="fila__detalle">${fmt.fechaHora.format(new Date(h.fecha))}${conTabla ? html` · ${resumen(d, h)}` : ''}</span>
      ${cambios.length > 0 && html`<span class="fila__detalle">${cambios.join(' · ')}</span>`}
    </span>
  </li>`;
}

// Cambios de un solo registro (se muestra dentro de su formulario).
export function Cambios({ d, filaId }) {
  const c = useConsulta(async () => datosDe(await sb.from('tesoreria_historial').select('*').eq('fila_id', filaId).order('fecha', { ascending: false })), [filaId]);
  if (!c.datos?.length) return null;
  return html`<details class="cambios"><summary>Historial de este registro (${c.datos.length})</summary>
    <ul class="filas">${c.datos.map((h) => html`<${Linea} key=${h.id} d=${d} h=${h} conTabla=${false} />`)}</ul></details>`;
}

export function Historial({ d }) {
  const [tabla, setTabla] = useState('');
  const [limite, setLimite] = useState(100);
  const c = useConsulta(async () => {
    let q = sb.from('tesoreria_historial').select('*').order('fecha', { ascending: false }).limit(limite);
    if (tabla) q = q.eq('tabla', tabla);
    return datosDe(await q);
  }, [tabla, limite]);
  if (c.error) return html`<${ErrorCarga} error=${c.error} reintentar=${c.recargar} />`;
  if (!c.datos) return html`<${Cargando} />`;
  return html`<div class="bloque">
    <h2>Historial de cambios</h2>
    <p class="ayuda">Todo lo que se registra, cambia o borra en Tesorería queda aquí para siempre, con quién lo hizo y cuándo.</p>
    <div class="barra-herramientas">
      <select aria-label="Qué mostrar" value=${tabla} onChange=${(e) => setTabla(e.target.value)}>
        <option value="">Todo</option>${Object.entries(TABLAS).map(([v, x]) => html`<option value=${v}>${x}</option>`)}</select>
    </div>
    ${c.datos.length === 0 ? html`<p class="vacio">Todavía no hay movimientos.</p>`
      : html`<ul class="filas">${c.datos.map((h) => html`<${Linea} key=${h.id} d=${d} h=${h} />`)}</ul>`}
    ${c.datos.length === limite && html`<button class="boton boton--borde-oscuro mini" onClick=${() => setLimite(limite + 100)}>Ver más</button>`}
  </div>`;
}
