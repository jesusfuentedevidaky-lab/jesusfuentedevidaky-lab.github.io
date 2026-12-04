// Avisos: generales (pastores y admin) o de un ministerio (sus líderes).
import { html, useState, ejecutar, useConsulta, datosDe, Cargando, ErrorCarga, Campo, fmt, confirmar } from './ui.js';
import { sb } from '../conexion.js';
import { PersonaFila } from './retrato.js';

export async function cargarAvisos({ ministerioId, limite = 30 } = {}) {
  let q = sb.from('avisos').select('*').order('creado_en', { ascending: false }).limit(limite);
  if (ministerioId === null) q = q.is('ministerio_id', null);
  else if (ministerioId) q = q.eq('ministerio_id', ministerioId);
  return datosDe(await q);
}

export function Avisos({ d, p, m = null, titulo }) {
  const c = useConsulta(() => cargarAvisos({ ministerioId: m ? m.id : null }), [m?.id]);
  const puedePublicar = m ? (p.veTodo || p.puede(m.id, 'avisos')) : p.veTodo;
  return html`<div class="bloque">
    <h2>${titulo || (m ? `Avisos de ${m.nombre}` : 'Avisos para toda la iglesia')}</h2>
    ${puedePublicar && html`<${FormAviso} d=${d} p=${p} m=${m} recargar=${c.recargar} />`}
    ${c.error ? html`<${ErrorCarga} error=${c.error} reintentar=${c.recargar} />` : !c.datos ? html`<${Cargando} />`
      : html`<${ListaAvisos} d=${d} p=${p} avisos=${c.datos} recargar=${c.recargar} vacio=${puedePublicar ? 'Todavía no hay avisos. Publica el primero arriba.' : 'No hay avisos por ahora.'} />`}
  </div>`;
}

function destinoAviso(d, a) {
  const alc = a.alcance || (a.ministerio_id ? 'ministerio' : 'iglesia');
  const min = d.ministerios.find((x) => x.id === a.ministerio_id)?.nombre || '';
  if (alc === 'publico') return ['Público en la web', 'chip chip--lider'];
  if (alc === 'ministerio') return [`Ministerio ${min}`, 'chip'];
  if (alc === 'area') return [`Área ${(d.areas || []).find((x) => x.id === a.area_id)?.nombre || ''} · ${min}`, 'chip'];
  return ['Toda la iglesia', 'chip'];
}

export function ListaAvisos({ d, p, avisos, recargar, vacio = 'No hay avisos por ahora.', conMinisterio = false }) {
  if (avisos.length === 0) return html`<p class="vacio">${vacio}</p>`;
  return html`<ul class="avisos">${avisos.map((a) => html`<li class="aviso" key=${a.id}>
    <h3>${a.titulo} <span class=${destinoAviso(d, a)[1]}>${destinoAviso(d, a)[0]}</span></h3>
    <p class="aviso__texto">${a.texto}</p>
    <p class="fila__detalle"><${PersonaFila} d=${d} id=${a.creado_por} /> · ${fmt.fechaHora.format(new Date(a.creado_en))}
      ${recargar && (a.creado_por === d.yo.id || p.admin) && html` <button class="enlace enlace--peligro"
        onClick=${async () => await confirmar('¿Borrar este aviso?') && ejecutar(() => sb.from('avisos').delete().eq('id', a.id), 'Aviso borrado.', recargar)}>Borrar</button>`}</p>
  </li>`)}</ul>`;
}

function FormAviso({ d, p, m, recargar }) {
  const [f, setF] = useState({ titulo: '', texto: '' });
  const [alcance, setAlcance] = useState('');
  const [areaId, setAreaId] = useState('');
  const [abierto, setAbierto] = useState(false);
  const id = m ? m.id : 'general';
  if (!abierto) return html`<button class="boton boton--principal mini" onClick=${() => setAbierto(true)}>Publicar aviso</button>`;
  const areas = m ? (d.areas || []).filter((a) => a.ministerio_id === m.id).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')) : [];
  const opciones = m
    ? [['ministerio', `Todo el ministerio ${m.nombre}`, 'Solo lo ve la gente de este ministerio.'],
      ...(areas.length ? [['area', 'Solo un área', 'Solo lo ve la gente del área que elijas (y los líderes del ministerio).']] : [])]
    : [['iglesia', 'Toda la iglesia', 'Lo ven todos los miembros en el panel.'],
      ['publico', 'Público en la página web', 'Sale en la página de la iglesia para cualquier persona, y también en el panel.']];
  const area = areas.find((a) => a.id === areaId);
  const resumen = { iglesia: 'toda la iglesia en el panel', publico: 'cualquier persona en la página web y toda la iglesia',
    ministerio: m && `la gente del ministerio ${m.nombre}`, area: area && m ? `la gente del área ${area.nombre} (ministerio ${m.nombre})` : 'la gente del área que elijas' }[alcance];
  const listo = alcance && (alcance !== 'area' || areaId);
  const enviar = async (e) => {
    e.preventDefault();
    if (!listo) return;
    if (alcance === 'publico' && !await confirmar('Este aviso saldrá en la página web pública, a la vista de cualquier persona. ¿Publicarlo?')) return;
    const ok = await ejecutar(() => sb.from('avisos').insert({ ministerio_id: m ? m.id : null, area_id: alcance === 'area' ? areaId : null, alcance,
      titulo: f.titulo.trim(), texto: f.texto.trim(), creado_por: d.yo.id }), 'Aviso publicado.', recargar);
    if (ok) { setF({ titulo: '', texto: '' }); setAlcance(''); setAreaId(''); setAbierto(false); }
  };
  return html`<form class="formulario formulario--plano tarjeta-form" onSubmit=${enviar}>
    <${Campo} id=${`av-t-${id}`} etiqueta="Título"><input id=${`av-t-${id}`} required maxlength="120" value=${f.titulo} onInput=${(e) => setF({ ...f, titulo: e.target.value })} /><//>
    <${Campo} id=${`av-x-${id}`} etiqueta="Mensaje"><textarea id=${`av-x-${id}`} required rows="4" maxlength="4000" value=${f.texto} onInput=${(e) => setF({ ...f, texto: e.target.value })}></textarea><//>
    <fieldset class="aviso-alcance">
      <legend>¿A quién va dirigido?</legend>
      ${opciones.map(([v, et, ayuda]) => html`<label key=${v}><input type="radio" name=${`av-a-${id}`} value=${v} required checked=${alcance === v} onChange=${() => setAlcance(v)} /> ${et}<small>${ayuda}</small></label>`)}
      ${alcance === 'area' && html`<select required aria-label="Área" value=${areaId} onChange=${(e) => setAreaId(e.target.value)}>
        <option value="">Elige el área…</option>${areas.map((a) => html`<option key=${a.id} value=${a.id}>${a.nombre}</option>`)}</select>`}
    </fieldset>
    <p class="aviso-destino">${alcance ? html`Lo verán: <b>${resumen}</b>` : 'Elige a quién va dirigido antes de publicar.'}</p>
    <div class="acciones-form">
      <button class="boton boton--principal mini" type="submit" disabled=${!listo}>Publicar</button>
      <button class="boton boton--borde-oscuro mini" type="button" onClick=${() => setAbierto(false)}>Cancelar</button>
    </div>
  </form>`;
}
