// Piezas de interfaz compartidas por todas las herramientas del panel.
import { html, useState, useEffect, useCallback, useRef } from '../../vendor/preact-htm.js';
import { mensajeError } from '../conexion.js';

export { html, useState, useEffect, useCallback, useRef };

// ---------- Avisos breves (toast) ----------
let mostrar = () => {};
export function toast(texto, ok = true) { mostrar(texto, ok); }
export function Toast() {
  const [t, setT] = useState(null);
  const timer = useRef();
  mostrar = (texto, ok) => {
    clearTimeout(timer.current);
    setT({ texto, ok });
    timer.current = setTimeout(() => setT(null), 3800);
  };
  if (!t) return null;
  return html`<p class="toast mensaje ${t.ok ? 'mensaje--ok' : 'mensaje--error'}" role="status">${t.texto}</p>`;
}

// Ejecuta una operación de Supabase, avisa el resultado y llama a `despues`.
export async function ejecutar(fn, exito, despues) {
  try {
    const r = await fn();
    if (r?.error) throw r.error;
    if (exito) toast(exito);
    if (despues) await despues();
    return r?.data ?? true;
  } catch (e) {
    toast(mensajeError(e), false);
    return null;
  }
}

// Carga datos con una función asíncrona y permite recargarlos.
export function useConsulta(fn, deps = []) {
  const [estado, setEstado] = useState({ datos: null, error: null, cargando: true });
  const recargar = useCallback(async () => {
    try {
      const datos = await fn();
      setEstado({ datos, error: null, cargando: false });
    } catch (e) {
      setEstado({ datos: null, error: mensajeError(e), cargando: false });
    }
  }, deps);
  useEffect(() => { recargar(); }, [recargar]);
  return { ...estado, recargar };
}

// Lanza el error de una respuesta de Supabase o devuelve sus datos.
export function datosDe(r) {
  if (r.error) throw r.error;
  return r.data;
}

export function Cargando({ texto = 'Cargando…' }) {
  return html`<p class="vacio">${texto}</p>`;
}
export function ErrorCarga({ error, reintentar }) {
  return html`<div class="mensaje mensaje--error">${error}
    ${reintentar && html` <button class="boton boton--borde-oscuro mini" onClick=${reintentar}>Reintentar</button>`}</div>`;
}

// ---------- Fechas ----------
const zona = Intl.DateTimeFormat().resolvedOptions().timeZone;
export const fmt = {
  dia: new Intl.DateTimeFormat('es', { weekday: 'long', day: 'numeric', month: 'long', timeZone: zona }),
  diaCorto: new Intl.DateTimeFormat('es', { weekday: 'short', day: 'numeric', month: 'short', timeZone: zona }),
  hora: new Intl.DateTimeFormat('es', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: zona }),
  fechaHora: new Intl.DateTimeFormat('es', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true, timeZone: zona }),
};
export const cuando = (inicio, fin) => {
  const a = new Date(inicio), b = new Date(fin);
  return `${fmt.dia.format(a)}, ${fmt.hora.format(a)} – ${fmt.hora.format(b)}`;
};
// Valor para <input type="datetime-local"> a partir de una fecha.
export function aLocal(fecha) {
  const d = new Date(fecha);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}
export const deLocal = (valor) => new Date(valor).toISOString();
export const seCruzan = (a, b) => new Date(a.inicio) < new Date(b.fin) && new Date(b.inicio) < new Date(a.fin);

// ---------- Componentes de formulario ----------
export function Campo({ id, etiqueta, ayuda, children, ancho }) {
  return html`<div class="campo" style=${ancho ? `flex:${ancho}` : ''}>
    <label for=${id}>${etiqueta}</label>${children}${ayuda && html`<span class="ayuda">${ayuda}</span>`}
  </div>`;
}

export function Selector({ id, valor, cambiar, opciones, vacio = 'Elegir…', requerido }) {
  return html`<select id=${id} value=${valor} required=${requerido} onChange=${(e) => cambiar(e.target.value)}>
    ${vacio !== null && html`<option value="">${vacio}</option>`}
    ${opciones.map((o) => html`<option value=${o.valor}>${o.texto}</option>`)}
  </select>`;
}

// Subpestañas dentro de un ministerio.
export function Subpestanas({ actual, cambiar, pestanas }) {
  return html`<nav class="subpestanas" aria-label="Herramientas">
    ${pestanas.map((p) => html`<button key=${p.id} aria-current=${p.id === actual ? 'page' : null}
      onClick=${() => cambiar(p.id)}>${p.texto}${p.contador ? html` <span class="contador">${p.contador}</span>` : ''}</button>`)}
  </nav>`;
}

// Ventana modal sencilla.
export function Modal({ titulo, cerrar, children }) {
  const ref = useRef();
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
    // Escape cierra solo la ventana de arriba (el navegador manda «cancel» a esa).
    const cancelar = (e) => { e.preventDefault(); cerrar(); };
    d?.addEventListener('cancel', cancelar);
    return () => d?.removeEventListener('cancel', cancelar);
  }, []);
  return html`<dialog class="modal" ref=${ref} aria-label=${titulo}>
    <header class="modal__cabeza"><h2>${titulo}</h2>
      <button class="modal__cerrar" aria-label="Cerrar" onClick=${cerrar}>×</button></header>
    <div class="modal__cuerpo">${children}</div>
  </dialog>`;
}

export const confirmar = (texto) => window.confirm(texto);
