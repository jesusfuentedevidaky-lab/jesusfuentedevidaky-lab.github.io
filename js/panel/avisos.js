// Avisos: generales (pastores y admin) o de un ministerio (sus líderes).
import { html, useState, ejecutar, useConsulta, datosDe, Cargando, ErrorCarga, Campo, fmt, confirmar } from './ui.js';
import { sb } from '../conexion.js';
import { nombreDe } from './datos.js';

export async function cargarAvisos({ ministerioId, limite = 30 } = {}) {
  let q = sb.from('avisos').select('*').order('creado_en', { ascending: false }).limit(limite);
  if (ministerioId === null) q = q.is('ministerio_id', null);
  else if (ministerioId) q = q.eq('ministerio_id', ministerioId);
  return datosDe(await q);
}

export function Avisos({ d, p, m = null, titulo }) {
  const c = useConsulta(() => cargarAvisos({ ministerioId: m ? m.id : null }), [m?.id]);
  const puedePublicar = m ? p.puede(m.id, 'avisos') : p.veTodo;
  return html`<div class="bloque">
    <h2>${titulo || (m ? `Avisos de ${m.nombre}` : 'Avisos para toda la iglesia')}</h2>
    ${puedePublicar && html`<${FormAviso} d=${d} m=${m} recargar=${c.recargar} />`}
    ${c.error ? html`<${ErrorCarga} error=${c.error} reintentar=${c.recargar} />` : !c.datos ? html`<${Cargando} />`
      : html`<${ListaAvisos} d=${d} p=${p} avisos=${c.datos} recargar=${c.recargar} vacio=${puedePublicar ? 'Todavía no hay avisos. Publica el primero arriba.' : 'No hay avisos por ahora.'} />`}
  </div>`;
}

export function ListaAvisos({ d, p, avisos, recargar, vacio = 'No hay avisos por ahora.', conMinisterio = false }) {
  if (avisos.length === 0) return html`<p class="vacio">${vacio}</p>`;
  return html`<ul class="avisos">${avisos.map((a) => html`<li class="aviso" key=${a.id}>
    <h3>${a.titulo}</h3>
    <p class="aviso__texto">${a.texto}</p>
    <p class="fila__detalle">${conMinisterio ? `${a.ministerio_id ? d.ministerios.find((x) => x.id === a.ministerio_id)?.nombre : 'Toda la iglesia'} · ` : ''}${nombreDe(d, a.creado_por)} · ${fmt.fechaHora.format(new Date(a.creado_en))}
      ${recargar && (a.creado_por === d.yo.id || p.admin) && html` <button class="enlace enlace--peligro"
        onClick=${async () => await confirmar('¿Borrar este aviso?') && ejecutar(() => sb.from('avisos').delete().eq('id', a.id), 'Aviso borrado.', recargar)}>Borrar</button>`}</p>
  </li>`)}</ul>`;
}

function FormAviso({ d, m, recargar }) {
  const [f, setF] = useState({ titulo: '', texto: '' });
  const [abierto, setAbierto] = useState(false);
  const id = m ? m.id : 'general';
  if (!abierto) return html`<button class="boton boton--principal mini" onClick=${() => setAbierto(true)}>Publicar aviso</button>`;
  const enviar = async (e) => {
    e.preventDefault();
    const ok = await ejecutar(() => sb.from('avisos').insert({ ministerio_id: m ? m.id : null, titulo: f.titulo.trim(), texto: f.texto.trim(), creado_por: d.yo.id }),
      'Aviso publicado.', recargar);
    if (ok) { setF({ titulo: '', texto: '' }); setAbierto(false); }
  };
  return html`<form class="formulario formulario--plano tarjeta-form" onSubmit=${enviar}>
    <${Campo} id=${`av-t-${id}`} etiqueta="Título"><input id=${`av-t-${id}`} required maxlength="120" value=${f.titulo} onInput=${(e) => setF({ ...f, titulo: e.target.value })} /><//>
    <${Campo} id=${`av-x-${id}`} etiqueta="Mensaje"><textarea id=${`av-x-${id}`} required rows="4" maxlength="4000" value=${f.texto} onInput=${(e) => setF({ ...f, texto: e.target.value })}></textarea><//>
    <div class="acciones-form">
      <button class="boton boton--principal mini" type="submit">Publicar</button>
      <button class="boton boton--borde-oscuro mini" type="button" onClick=${() => setAbierto(false)}>Cancelar</button>
    </div>
  </form>`;
}
