// Comunidad como red de hermanos (migración 062): directorio «Hermanos» y cumpleaños de hoy con «Felicitar».
// El perfil de cada hermano se abre tocando su nombre (PerfilPersona en retrato.js).
import { html, useState, useEffect, toast } from './ui.js';
import { sb, mensajeError } from '../conexion.js';
import { PersonaFila, Retrato, NombrePersona, enviarMensajeA } from './retrato.js';
// En el directorio solo se muestra si es pastor, pastora o líder (no anciano ni predicador).
const RANGOS_HERMANOS = ['pastor', 'pastora', 'lider'];
// Avioncito de «enviar» (cuadrícula 24×24, trazo 2).
const AVION = html`<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2"
  stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M10 14l11 -11" />
  <path d="M21 3l-6.5 18a.55 .55 0 0 1 -1 0l-3.5 -7l-7 -3.5a.55 .55 0 0 1 0 -1l18 -6.5" /></svg>`;

const hoyLouisville = () => {
  const f = new Date(new Date().toLocaleString('en-US', { timeZone: 'America/New_York' }));
  return { mes: f.getMonth() + 1, dia: f.getDate(), iso: `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, '0')}-${String(f.getDate()).padStart(2, '0')}` };
};
const sinAcentos = (t) => (t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export function Hermanos({ d }) {
  const [buscar, setBuscar] = useState('');
  const q = sinAcentos(buscar.trim());
  const ministeriosDe = (id) => d.integrantes.filter((i) => i.persona_id === id)
    .map((i) => d.ministerios.find((m) => m.id === i.ministerio_id)?.nombre).filter(Boolean);
  const lista = d.personas
    .filter((x) => (x.estado ?? 'aprobado') === 'aprobado' && !d.cargos.some((c) => c.persona_id === x.id && c.cargo === 'admin'))
    .filter((x) => !q || sinAcentos(x.nombre).includes(q) || ministeriosDe(x.id).some((m) => sinAcentos(m).includes(q)))
    .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  return html`<div class="hermanos">
    <input class="buscador" type="search" placeholder="Buscar un hermano o un ministerio" aria-label="Buscar hermano"
      value=${buscar} onInput=${(e) => setBuscar(e.target.value)} />
    <p class="hermanos__total">${lista.length === 1 ? '1 hermano' : `${lista.length} hermanos`}</p>
    ${lista.length === 0 ? html`<p class="vacio">Nadie coincide con la búsqueda.</p>`
      : html`<ul class="hermanos__lista">${lista.map((x) => html`<li class="hermanos__item" key=${x.id}>
        <${PersonaFila} d=${d} id=${x.id} tam="m" rangos=${RANGOS_HERMANOS} />
        <span class="hermanos__min">${ministeriosDe(x.id).join(' · ')}</span>
        ${x.id !== d.yo.id && html`<button class="hermanos__enviar" type="button" onClick=${() => enviarMensajeA(x.id)}
          aria-label=${`Enviar mensaje a ${x.nombre}`} title="Enviar mensaje">${AVION}</button>`}
      </li>`)}</ul>`}
  </div>`;
}

// Franja «Hoy cumple…» arriba del muro.
export function CumpleanosHoy({ d }) {
  const [hoy] = useState(hoyLouisville);
  const [estado, setEstado] = useState({ ids: [], fel: [] });
  const cargar = async () => {
    const [c, f] = await Promise.all([sb.rpc('cumpleanos'), sb.from('felicitaciones').select('para,de').eq('fecha', hoy.iso)]);
    const ids = (c.data || []).filter((x) => x.mes === hoy.mes && x.dia === hoy.dia).map((x) => x.id)
      .filter((id) => d.personas.some((p) => p.id === id));
    setEstado({ ids, fel: f.data || [] });
  };
  useEffect(() => { cargar(); }, []);
  if (!estado.ids.length) return null;
  const felicitar = async (para) => {
    const { error } = await sb.from('felicitaciones').insert({ para });
    if (error) { toast(mensajeError(error), false); return; }
    toast('¡Felicitación enviada! 🎂');
    cargar();
  };
  return html`<section class="cumple-hoy bloque" aria-label="Cumpleaños de hoy">
    ${estado.ids.map((id) => {
      const de = estado.fel.filter((x) => x.para === id).map((x) => x.de);
      const yaYo = de.includes(d.yo.id);
      return html`<div class="cumple-hoy__fila" key=${id}>
        <${Retrato} d=${d} id=${id} tam="m" ampliar />
        <div class="cumple-hoy__texto">
          <p><span aria-hidden="true">🎂</span> Hoy cumple años <${NombrePersona} d=${d} id=${id} /></p>
          ${de.length > 0 && html`<p class="cumple-hoy__quienes">
            <span class="cumple-hoy__caras">${de.slice(0, 6).map((x) => html`<${Retrato} key=${x} d=${d} id=${x} tam="c" />`)}</span>
            ${de.length === 1 ? 'Lo felicitó 1 hermano' : `Lo felicitaron ${de.length} hermanos`}</p>`}
        </div>
        ${id === d.yo.id ? html`<span class="chip chip--lider">¡Feliz cumpleaños!</span>`
          : yaYo ? html`<span class="chip">Ya lo felicitaste</span>`
          : html`<button class="boton boton--principal mini" type="button" onClick=${() => felicitar(id)}>Felicitar</button>`}
      </div>`;
    })}
  </section>`;
}
