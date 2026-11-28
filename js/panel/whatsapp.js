// Avisos por WhatsApp: enlaces para mandarlos a mano y textos iguales a los automáticos.
import { html, toast } from './ui.js';

const ZONA = 'America/Kentucky/Louisville';
const DIA = new Intl.DateTimeFormat('es-US', { timeZone: ZONA, weekday: 'long', day: 'numeric', month: 'long' });
const HORA = new Intl.DateTimeFormat('es-US', { timeZone: ZONA, hour: 'numeric', minute: '2-digit', hour12: true });

// «domingo 29 de noviembre a las 2:00 p. m.» (igual que fecha_es en la base de datos).
export function fechaAviso(t) {
  const d = new Date(t);
  const hora = HORA.format(d).replace(/\s?a\.?\s?m\.?/i, ' a. m.').replace(/\s?p\.?\s?m\.?/i, ' p. m.');
  return `${DIA.format(d).replace(',', '')} a las ${hora}`;
}

// Número en formato internacional sin signos. 10 dígitos = Estados Unidos.
export function telefonoWa(t) {
  const d = String(t || '').replace(/\D/g, '');
  if (d.length < 10) return null;
  return d.length === 10 ? `1${d}` : d;
}

const conPunto = (t) => (t.endsWith('.') ? t : `${t}.`);

export const textoAsignado = (puesto, a, ministerio) =>
  conPunto(`te asignaron como ${puesto} en «${a.titulo}» (${ministerio}), el ${fechaAviso(a.inicio)}${a.lugar ? ` en ${a.lugar}` : ''}`);

export const mensajeCompleto = (nombre, texto) =>
  `Hola ${String(nombre || '').split(' ')[0]}, ${texto}\n\nDios te bendiga. — Jesús Fuente de Vida`;

export function enlaceWa(telefono, texto) {
  const n = telefonoWa(telefono);
  return n ? `https://wa.me/${n}?text=${encodeURIComponent(texto)}` : null;
}

// Botón o estado del aviso de una persona en un puesto.
export function AvisoPersona({ persona, texto, aviso }) {
  if (aviso?.estado === 'enviado') return html`<span class="chip chip--lider" title="Se envió automáticamente por WhatsApp">WhatsApp enviado</span>`;
  const url = enlaceWa(persona?.telefono, mensajeCompleto(persona?.nombre, texto));
  if (!url) return html`<span class="chip" title="Pídele que agregue su teléfono en «Mi perfil»">sin teléfono</span>`;
  return html`<a class="boton-wa" href=${url} target="_blank" rel="noopener" title=${`Abrir WhatsApp con el aviso para ${persona.nombre}`}>WhatsApp</a>`;
}

// Mensaje con todo el equipo, para pegarlo en el grupo del ministerio.
export async function copiarParaGrupo(a, ministerio, porPuesto, nombreDe) {
  const lineas = Object.entries(porPuesto).map(([puesto, lista]) => `• ${puesto}: ${lista.map((x) => nombreDe(x.persona_id)).join(', ')}`);
  const texto = `*${a.titulo}* (${ministerio})\n${fechaAviso(a.inicio)}${a.lugar ? ` · ${a.lugar}` : ''}\n\n${lineas.join('\n')}\n\n«Servid a Jehová con alegría» — Salmo 100:2`;
  try { await navigator.clipboard.writeText(texto); toast('Mensaje copiado. Pégalo en el grupo de WhatsApp.'); }
  catch { window.prompt('Copia este mensaje:', texto); }
}
